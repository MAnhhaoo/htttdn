import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export class TopProductsPeriodQueryDto extends createZodDto(
  z.object({
    granularity: z.enum(['month', 'quarter', 'year']).default('quarter'),
    year: z.coerce.number().int().min(2020).max(2035).optional(),
    limit: z.coerce.number().int().min(1).max(10).default(5),
    productId: z.string().trim().min(1).optional(),
  }),
) {}
