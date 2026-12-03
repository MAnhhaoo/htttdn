import {
  Body,
  Controller,
  Delete,
  Get,
  Optional,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';

import { Roles } from 'src/common/guards/access-control/roles.decorator';

import { CategoryService } from './category.service';

import { CreateCategoryDto } from './dto/create-category.dto';

import { GetCategoriesPaginationDto } from './dto/get-category.dto';

import { UpdateCategoryDto } from './dto/update-category.dto';
import { SkipAuth } from 'src/app/auth/auth.decorator';
import { AuthService } from 'src/app/auth/auth.service';
import { TokenKeys } from 'src/app/auth/consts/jwt.const';
import { resolveAppRoleSuffix } from 'src/common/decorators/cookie/cookie.const';

@Controller('categories')
export class CategoryController {
  constructor(
    private readonly categoryService: CategoryService,
    @Optional() private readonly authService?: AuthService,
  ) {}

  /**
   * Lấy danh sách category:
   * - phân trang
   * - tìm kiếm
   */
  @Get()
  @SkipAuth()
  async getCategories(
    @Query() query: GetCategoriesPaginationDto,
    @Req() request?: Request & { cookies?: Record<string, string> },
  ) {
    const rawQuery = query as any;
    const wantsInactive =
      Boolean(rawQuery?.includeAll) ||
      rawQuery?.status === 'all' ||
      rawQuery?.status === 'inactive';

    if (wantsInactive && this.authService) {
      let isAdmin = false;
      try {
        const [type, bearer] =
          request?.headers?.authorization?.split(' ') ?? [];
        const suffix = resolveAppRoleSuffix(request?.headers?.['x-app-role']);
        const token =
          type === 'Bearer' && bearer
            ? bearer
            : (request?.cookies?.[`${TokenKeys.ACCESS_TOKEN_KEY}${suffix}`] ??
              request?.cookies?.[`${TokenKeys.ACCESS_TOKEN_KEY}_admin`]);
        if (token) {
          const payload = await this.authService.verifyToken(token);
          isAdmin = payload?.role === 'admin';
        }
      } catch {
        isAdmin = false;
      }

      if (!isAdmin) {
        const sanitized = { ...rawQuery };
        delete sanitized.includeAll;
        delete sanitized.status;
        return this.categoryService.getCategories(sanitized);
      }
    }

    return this.categoryService.getCategories(query);
  }

  /**
   * Tạo category mới.
   */
  @Post()
  @Roles('admin')
  createCategory(
    @Body()
    createCategoryDto: CreateCategoryDto,
  ) {
    return this.categoryService.createCategory(createCategoryDto);
  }

  @Patch(':id')
  @Roles('admin')
  updateCategory(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateCategoryDto: UpdateCategoryDto,
  ) {
    return this.categoryService.updateCategory({
      where: {
        id,
      },
      data: updateCategoryDto,
    });
  }

  @Patch(':id/toggle-lock')
  @Roles('admin')
  toggleLock(@Param('id', ParseUUIDPipe) id: string) {
    return this.categoryService.toggleLock({ id });
  }

  @Delete(':id')
  @Roles('admin')
  deleteCategory(@Param('id', ParseUUIDPipe) id: string) {
    return this.categoryService.deleteCategory({ id });
  }
}
