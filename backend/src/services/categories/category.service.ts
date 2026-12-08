import { NotFoundException } from '../../errors/http.error';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../config/database.config';
import { PrismaBaseService } from '../../models/base.model';
import {
  PaginationUtilService,
  formatPaginatedList,
  normalizePagination,
} from '../../utils/pagination.util';
import { QueryUtilService } from '../../utils/query.util';
import { StringUtilService } from '../../utils/string.util';
import { RealtimeService } from '../../realtime/realtime.service';

import { CreateCategoryDto } from '../../validators/category.validator';
import { GetCategoriesPaginationDto } from '../../validators/category.validator';
import { UpdateCategoryDto } from '../../validators/category.validator';export class CategoryService extends PrismaBaseService<'category'> {
  constructor(
    prismaService: PrismaService,
    private readonly paginationUtilService: PaginationUtilService,
    private readonly queryUtil: QueryUtilService,
    private readonly stringUtilService: StringUtilService,
    private readonly realtime: RealtimeService,
  ) {
    super(prismaService, 'category');
  }

  private get rawCategoryDelegate() {
    return this.prismaService.category ?? this.extended;
  }

  async getCategories(dto: GetCategoriesPaginationDto) {
    const { page = 1, itemPerPage = 10, search, includeAll, status } = dto;
    const searchCondition = this.queryUtil.createStringSearchCondition(search, [
      'name',
      'slug',
    ]) as Prisma.CategoryWhereInput;

    if (
      includeAll ||
      status === 'all' ||
      status === 'inactive' ||
      status === 'active'
    ) {
      const where: Prisma.CategoryWhereInput = { ...searchCondition };
      if (status === 'active') {
        where.deletedAt = null;
      } else if (status === 'inactive') {
        where.deletedAt = { not: null };
      }

      const rawCategory = this.rawCategoryDelegate;
      const normalized = normalizePagination({ page, itemPerPage });
      const [totalItems, list] = await Promise.all([
        rawCategory.count({ where }),
        rawCategory.findMany({
          where,
          skip: normalized.skip,
          take: normalized.itemPerPage,
          orderBy: { createdAt: 'desc' },
        }),
      ]);

      const formattedList = list.map((cat) => ({
        ...cat,
        status: cat.deletedAt ? 'inactive' : 'active',
      }));

      return formatPaginatedList(formattedList, totalItems, {
        page: normalized.page,
        itemPerPage: normalized.itemPerPage,
      });
    }

    const where: Prisma.CategoryWhereInput = {
      deletedAt: null,
      ...searchCondition,
    };

    const normalized = normalizePagination({ page, itemPerPage });
    const [totalItems, list] = await Promise.all([
      this.extended.count({ where }),
      this.extended.findMany({
        where,
        skip: normalized.skip,
        take: normalized.itemPerPage,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const formattedList = list.map((cat) => ({
      ...cat,
      status: 'active',
    }));

    return formatPaginatedList(formattedList, totalItems, {
      page: normalized.page,
      itemPerPage: normalized.itemPerPage,
    });
  }

  async createCategory(createCategoryDto: CreateCategoryDto) {
    const slug = this.stringUtilService.toSlug(createCategoryDto.name);

    const existingCategory = await this.extended.findUnique({
      where: { slug },
    });

    const restoredCategory = await this.restoreOrThrowIfActive({
      existing: existingCategory,
      conflictMessage: `Danh mục "${createCategoryDto.name}" đã tồn tại`,
      restoreData: { name: createCategoryDto.name },
    });

    if (restoredCategory) {
      this.realtime.emitCategoryUpdated(restoredCategory.id);
      return restoredCategory;
    }

    const category = await this.extended.create({
      data: { name: createCategoryDto.name, slug },
    });
    this.realtime.emitCategoryUpdated(category.id);
    return category;
  }

  async updateCategory(params: {
    where: Prisma.CategoryWhereUniqueInput;
    data: UpdateCategoryDto;
  }) {
    const { where, data: dataUpdate } = params;
    const data = await this.extended.update({
      data: { name: dataUpdate.name },
      where,
    });
    this.realtime.emitCategoryUpdated(data.id);
    return data;
  }

  async toggleLock(where: Prisma.CategoryWhereUniqueInput) {
    const existing = await this.rawCategoryDelegate.findUnique({
      where: { id: where.id },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy danh mục');
    }

    let isLockedNow = false;
    if (existing.deletedAt) {
      await this.extended.restore({ id: where.id });
      isLockedNow = false;
    } else {
      await this.extended.softDelete({ id: where.id });
      isLockedNow = true;
    }

    this.realtime.emitCategoryUpdated(where.id);
    return {
      id: where.id,
      status: isLockedNow ? 'inactive' : 'active',
      isLocked: isLockedNow,
    };
  }

  async deleteCategory(where: Prisma.CategoryWhereUniqueInput) {
    const data = await this.extended.softDelete(where);
    if (data.count) this.realtime.emitCategoryUpdated(where.id);
    return data;
  }
}
