import { z } from 'zod';

export const AnalyticsReportQuerySchema = z.object({
  period: z
    .enum(['week', 'month', 'quarter', 'year', 'custom', 'all'])
    .default('all'),
  year: z.coerce.number().int().min(2020).max(2035).optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
  quarter: z.coerce.number().int().min(1).max(4).optional(),
  week: z.coerce.number().int().min(1).max(53).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  vendorRegistrationFee: z.coerce.number().min(0).optional(),
  commissionTaxRate: z.coerce.number().min(0).max(100).optional(),
});

export const CustomerReportQuerySchema = z
  .object({
    from: z.iso.datetime({ offset: true }).optional(),
    to: z.iso.datetime({ offset: true }).optional(),
    limit: z.coerce.number().int().positive().max(50).default(10),
  })
  .strict()
  .refine(
    (data) => !data.from || !data.to || new Date(data.to) > new Date(data.from),
    { path: ['to'], message: 'to phải sau from' },
  );

export const UpdateFinanceConfigSchema = z.object({
  commissionTaxRate: z.coerce
    .number()
    .min(0, 'Thuế sàn không được âm')
    .max(100, 'Thuế sàn tối đa 100%'),
  vendorRegistrationFee: z.coerce
    .number()
    .min(0, 'Phí đăng ký không được âm')
    .max(1_000_000_000_000),
  note: z.string().max(1000).optional().nullable(),
});

export const TopProductsPeriodQuerySchema = z.object({
  granularity: z.enum(['month', 'quarter', 'year']).default('quarter'),
  year: z.coerce.number().int().min(2020).max(2035).optional(),
  limit: z.coerce.number().int().min(1).max(10).default(5),
  productId: z.string().trim().min(1).optional(),
});

export type AnalyticsReportQueryDto = z.infer<
  typeof AnalyticsReportQuerySchema
>;
export type CustomerReportQueryDto = z.infer<typeof CustomerReportQuerySchema>;
export type UpdateFinanceConfigDto = z.infer<typeof UpdateFinanceConfigSchema>;
export type TopProductsPeriodQueryDto = z.infer<
  typeof TopProductsPeriodQuerySchema
>;
