import { ProductStatus } from '@prisma/client';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { PaginationQuerySchema } from '../../../common/utils/paginaton-util/pagination-util.interface';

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

const GetProductsPaginationSchema = PaginationQuerySchema.extend({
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

const GetAdminProductsPaginationSchema = GetProductsPaginationSchema.extend({
  status: z.union([z.enum(ProductStatus), z.literal('all')]).optional(),
}).strict();

const GetVendorProductsPaginationSchema = PaginationQuerySchema.extend({
  status: z.union([z.enum(ProductStatus), z.literal('all')]).optional(),
  createdAfter: CreatedAfterSchema,
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  category: z.string().optional(),
  inStockOnly: BoolParamSchema,
  onSaleOnly: BoolParamSchema,
  sortBy: SortBySchema,
}).strict();

class GetProductsPaginationDto extends createZodDto(
  GetProductsPaginationSchema,
) {}

class GetAdminProductsPaginationDto extends createZodDto(
  GetAdminProductsPaginationSchema,
) {}

class GetVendorProductsPaginationDto extends createZodDto(
  GetVendorProductsPaginationSchema,
) {}

export {
  GetProductsPaginationDto,
  GetAdminProductsPaginationDto,
  GetVendorProductsPaginationDto,
};
