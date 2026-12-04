import { StockMovementType } from '@prisma/client';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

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

export class AdjustStockDto extends createZodDto(AdjustStockSchema) {}
