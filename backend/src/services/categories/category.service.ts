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
import { UpdateCategoryDto } from '../../validators/category.validator';

// Service xử lý nghiệp vụ quản lý danh mục sản phẩm (CRUD, khóa/mở khóa và đồng bộ realtime)
export class CategoryService extends PrismaBaseService<'category'> {
  constructor(
    prismaService: PrismaService,
    private readonly paginationUtilService: PaginationUtilService,
    private readonly queryUtil: QueryUtilService,
    private readonly stringUtilService: StringUtilService,
    private readonly realtime: RealtimeService,
  ) {
    super(prismaService, 'category');
  }

  // Lấy delegate Prisma gốc để có thể truy vấn cả các danh mục đã xóa mềm (inactive)
  private get rawCategoryDelegate() {
    // Trả về delegate category gốc của Prisma (fallback sang extended khi mock test)
    return this.prismaService.category ?? this.extended;
  }

  // Lấy danh sách danh mục có phân trang, hỗ trợ tìm kiếm và lọc trạng thái hoạt động/khóa
  async getCategories(dto: GetCategoriesPaginationDto) {
    const { page = 1, itemPerPage = 10, search, includeAll, status } = dto;
    // Tạo điều kiện tìm kiếm không phân biệt hoa thường theo tên hoặc slug
    const searchCondition = this.queryUtil.createStringSearchCondition(search, [
      'name',
      'slug',
    ]) as Prisma.CategoryWhereInput;

    // Nhánh quản trị: lấy cả danh mục bị khóa hoặc lọc rõ theo active/inactive/all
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

      // Gắn thêm trường status suy ra từ deletedAt cho từng danh mục
      const formattedList = list.map((cat) => ({
        ...cat,
        status: cat.deletedAt ? 'inactive' : 'active',
      }));

      // Trả về đối tượng phân trang gồm danh sách danh mục (kèm status) và metadata trang
      return formatPaginatedList(formattedList, totalItems, {
        page: normalized.page,
        itemPerPage: normalized.itemPerPage,
      });
    }

    // Nhánh mặc định (công khai): chỉ lấy các danh mục đang hoạt động (chưa xóa mềm)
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

    // Trả về đối tượng phân trang gồm các danh mục đang hoạt động và tổng số bản ghi
    return formatPaginatedList(formattedList, totalItems, {
      page: normalized.page,
      itemPerPage: normalized.itemPerPage,
    });
  }

  // Tạo danh mục mới (hoặc khôi phục lại nếu trước đó danh mục cùng slug đã bị xóa mềm)
  async createCategory(createCategoryDto: CreateCategoryDto) {
    // Tạo đường dẫn slug thân thiện từ tên danh mục
    const slug = this.stringUtilService.toSlug(createCategoryDto.name);

    const existingCategory = await this.extended.findUnique({
      where: { slug },
    });

    // Khôi phục danh mục nếu đã xóa mềm, hoặc báo lỗi trùng nếu đang hoạt động
    const restoredCategory = await this.restoreOrThrowIfActive({
      existing: existingCategory,
      conflictMessage: `Danh mục "${createCategoryDto.name}" đã tồn tại`,
      restoreData: { name: createCategoryDto.name },
    });

    if (restoredCategory) {
      this.realtime.emitCategoryUpdated(restoredCategory.id);
      // Trả về bản ghi danh mục vừa được khôi phục
      return restoredCategory;
    }

    const category = await this.extended.create({
      data: { name: createCategoryDto.name, slug },
    });
    // Phát sự kiện realtime để các màn hình cập nhật lại danh sách danh mục
    this.realtime.emitCategoryUpdated(category.id);
    // Trả về bản ghi danh mục vừa tạo mới
    return category;
  }

  // Cập nhật tên của một danh mục theo điều kiện định danh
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
    // Trả về bản ghi danh mục sau khi đã cập nhật
    return data;
  }

  // Bật/tắt trạng thái khóa danh mục (xóa mềm để khóa hoặc khôi phục để mở khóa)
  async toggleLock(where: Prisma.CategoryWhereUniqueInput) {
    const existing = await this.rawCategoryDelegate.findUnique({
      where: { id: where.id },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy danh mục');
    }

    // Nếu đang bị khóa (có deletedAt) thì mở khóa, ngược lại thì khóa mềm
    let isLockedNow = false;
    if (existing.deletedAt) {
      await this.extended.restore({ id: where.id });
      isLockedNow = false;
    } else {
      await this.extended.softDelete({ id: where.id });
      isLockedNow = true;
    }

    this.realtime.emitCategoryUpdated(where.id);
    // Trả về id danh mục cùng trạng thái khóa mới nhất (active/inactive và isLocked)
    return {
      id: where.id,
      status: isLockedNow ? 'inactive' : 'active',
      isLocked: isLockedNow,
    };
  }

  // Xóa mềm một danh mục sản phẩm và thông báo realtime nếu xóa thành công
  async deleteCategory(where: Prisma.CategoryWhereUniqueInput) {
    const data = await this.extended.softDelete(where);
    if (data.count) this.realtime.emitCategoryUpdated(where.id);
    // Trả về kết quả xóa mềm (chứa số lượng bản ghi bị ảnh hưởng count)
    return data;
  }
}
