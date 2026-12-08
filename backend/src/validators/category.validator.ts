import { z } from 'zod';
import { PaginationQuerySchema } from '../utils/pagination.util';

export const CreateCategorySchema = z
  .object({
    name: z
      .string({ error: 'Tên danh mục phải là chuỗi' })
      .trim()
      .min(1, 'Tên danh mục là bắt buộc')
      .max(255, 'Tên danh mục không được vượt quá 255 ký tự'),
  })
  .strict();

export const UpdateCategorySchema = CreateCategorySchema;

export const GetCategoriesSchema = PaginationQuerySchema.extend({
  includeAll: z.coerce.boolean().optional(),
  status: z.enum(['all', 'active', 'inactive']).optional(),
});

export type CreateCategoryDto = z.infer<typeof CreateCategorySchema>;
export type UpdateCategoryDto = z.infer<typeof UpdateCategorySchema>;
export type GetCategoriesPaginationDto = z.infer<typeof GetCategoriesSchema>;
