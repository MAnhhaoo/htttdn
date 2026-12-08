import { ProductStatus, StockMovementType } from '@prisma/client';
import { z } from 'zod';
import { PaginationQuerySchema } from '../utils/pagination.util';

export const AdjustStockSchema = z
  .object({
    type: z
      .enum([StockMovementType.import, StockMovementType.adjustment])
      .default(StockMovementType.import),
    quantityChange: z
      .number()
      .int()
      .refine((v) => v !== 0, { message: 'Số lượng thay đổi phải khác 0' })
      .refine((v) => Math.abs(v) <= 100_000, {
        message: 'Số lượng thay đổi không hợp lệ',
      }),
    note: z.string().trim().max(500).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.type === StockMovementType.import && data.quantityChange <= 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['quantityChange'],
        message: 'Số lượng nhập kho phải lớn hơn 0',
      });
    }
  });

const CategoryConnectSchema = z
  .object({ connect: z.object({ id: z.string().uuid() }).strict() })
  .strict();

export const CreateProductVariantItemSchema = z
  .object({
    id: z.string().optional(),
    size: z.string().trim().min(1, 'Kích cỡ không được để trống').max(50),
    price: z.coerce.number().positive('Giá phải lớn hơn 0'),
    stock: z.coerce
      .number()
      .int()
      .min(0, 'Số lượng tồn không được nhỏ hơn 0')
      .default(0),
  })
  .strict();

export const CreateProductColorItemSchema = z
  .object({
    id: z.string().optional(),
    color: z.string().trim().min(1, 'Tên màu không được để trống').max(100),
    imageUrls: z
      .array(z.string())
      .max(20, 'Mỗi màu chỉ được có tối đa 20 ảnh')
      .optional()
      .default([]),
    variants: z.array(CreateProductVariantItemSchema).optional().default([]),
  })
  .strict()
  .refine(
    (color) =>
      new Set(color.variants.map((variant) => variant.size)).size ===
      color.variants.length,
    {
      message: 'Các size trong cùng một màu không được trùng nhau',
      path: ['variants'],
    },
  );

export const CreateProductObjectSchema = z
  .object({
    name: z.string().trim().min(1, 'Tên sản phẩm không được để trống').max(255),
    description: z.string().nullable().optional(),
    status: z.enum(ProductStatus).optional(),
    category: CategoryConnectSchema.optional(),
    categoryId: z.string().uuid().optional(),
    colors: z
      .array(CreateProductColorItemSchema)
      .refine(
        (colors) =>
          new Set(colors.map((color) => color.color)).size === colors.length,
        { message: 'Tên màu không được trùng nhau trong cùng một sản phẩm' },
      )
      .optional(),
  })
  .strict();

export const CreateProductSchema = CreateProductObjectSchema.refine(
  (data) => data.category !== undefined || data.categoryId !== undefined,
  {
    message: 'Cần cung cấp category hoặc categoryId',
    path: ['category'],
  },
);

export const UpdateProductSchema = CreateProductObjectSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  {
    message: 'Cần gửi ít nhất một trường để cập nhật',
  },
);

const CreatedAfterSchema = z
  .string()
  .trim()
  .transform((val, ctx) => {
    if (!val) return undefined;
    if (val.toLowerCase() === 'lastmonth') {
      const d = new Date();
      d.setDate(d.getDate() - 30);
      d.setHours(0, 0, 0, 0);
      return d.toISOString();
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
      const parsed = new Date(`${val}T00:00:00.000Z`);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toISOString();
      }
    }
    const iso = new Date(val);
    if (Number.isNaN(iso.getTime())) {
      ctx.addIssue({
        code: 'custom',
        message: 'createdAfter không đúng định dạng ngày hợp lệ',
      });
      return z.NEVER;
    }
    return iso.toISOString();
  })
  .optional();

const BoolParamSchema = z
  .union([z.boolean(), z.enum(['true', 'false'])])
  .transform((val) => val === true || val === 'true')
  .optional();

const SortBySchema = z
  .enum(['newest', 'price_asc', 'price_desc', 'best_selling'])
  .optional();

export const GetProductsPaginationSchema = PaginationQuerySchema.extend({
  createdAfter: CreatedAfterSchema,
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  category: z.string().optional(),
  q: z.string().optional(),
  search: z.string().optional(),
  vendorId: z.string().optional(),
  inStockOnly: BoolParamSchema,
  onSaleOnly: BoolParamSchema,
  sortBy: SortBySchema,
}).strict();

export const GetAdminProductsPaginationSchema =
  GetProductsPaginationSchema.extend({
    status: z.union([z.enum(ProductStatus), z.literal('all')]).optional(),
  }).strict();

export const GetVendorProductsPaginationSchema = PaginationQuerySchema.extend({
  status: z.union([z.enum(ProductStatus), z.literal('all')]).optional(),
  createdAfter: CreatedAfterSchema,
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  category: z.string().optional(),
  inStockOnly: BoolParamSchema,
  onSaleOnly: BoolParamSchema,
  sortBy: SortBySchema,
}).strict();

export type AdjustStockDto = z.infer<typeof AdjustStockSchema>;
export type CreateProductDto = z.infer<typeof CreateProductSchema>;
export type UpdateProductDto = z.infer<typeof UpdateProductSchema>;
export type GetProductsPaginationDto = z.infer<
  typeof GetProductsPaginationSchema
>;
export type GetAdminProductsPaginationDto = z.infer<
  typeof GetAdminProductsPaginationSchema
>;
export type GetVendorProductsPaginationDto = z.infer<
  typeof GetVendorProductsPaginationSchema
>;
