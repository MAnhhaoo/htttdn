import { DiscountType, VoucherStatus } from '@prisma/client';
import { z } from 'zod';

export const VoucherFieldsSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(3)
      .max(50)
      .transform((value) => value.toUpperCase()),
    name: z.string().trim().min(1).max(255),
    discountType: z.enum(DiscountType),
    discountValue: z.number().finite().positive().max(9_999_999_999.99),
    minOrderAmount: z.number().finite().nonnegative().optional(),
    maxDiscountAmount: z.number().finite().positive().optional(),
    quantity: z.number().int().positive(),
    perUserLimit: z.number().int().positive().default(1),
    startDate: z.iso.datetime({ offset: true }),
    endDate: z.iso.datetime({ offset: true }),
    status: z.enum(VoucherStatus).default(VoucherStatus.draft),
    campaignId: z.uuid().nullable().optional(),
    productIds: z.array(z.uuid()).max(200).optional(),
    categoryIds: z.array(z.uuid()).max(100).optional(),
  })
  .strict();

const validateVoucher = (
  data: z.infer<typeof VoucherFieldsSchema>,
  context: z.RefinementCtx,
) => {
  if (new Date(data.endDate) <= new Date(data.startDate)) {
    context.addIssue({
      code: 'custom',
      path: ['endDate'],
      message: 'Ngày kết thúc phải sau ngày bắt đầu',
    });
  }
  if (
    data.discountType === DiscountType.percentage &&
    data.discountValue > 100
  ) {
    context.addIssue({
      code: 'custom',
      path: ['discountValue'],
      message: 'Phần trăm giảm không được vượt quá 100',
    });
  }
  if (data.perUserLimit > data.quantity) {
    context.addIssue({
      code: 'custom',
      path: ['perUserLimit'],
      message: 'Giới hạn mỗi người không được vượt quá số lượng voucher',
    });
  }
};

export const CreateVoucherSchema =
  VoucherFieldsSchema.superRefine(validateVoucher);

export const UpdateVoucherSchema = VoucherFieldsSchema.partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Cần gửi ít nhất một trường để cập nhật',
  })
  .superRefine((data, context) => {
    if (
      data.startDate &&
      data.endDate &&
      new Date(data.endDate) <= new Date(data.startDate)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'Ngày kết thúc phải sau ngày bắt đầu',
      });
    }
    if (
      data.discountType === DiscountType.percentage &&
      data.discountValue !== undefined &&
      data.discountValue > 100
    ) {
      context.addIssue({
        code: 'custom',
        path: ['discountValue'],
        message: 'Phần trăm giảm không được vượt quá 100',
      });
    }
  });

export const PreviewVoucherSchema = z
  .object({
    codes: z.array(z.string().trim().min(3).max(50)).min(1).max(2),
    items: z
      .array(
        z
          .object({
            productVariantId: z.uuid(),
            quantity: z.number().int().positive(),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();

export const VoucherStatusSchema = z
  .object({ status: z.enum(VoucherStatus) })
  .strict();

export const ExtendVoucherSchema = z
  .object({
    endDate: z.string().min(1),
  })
  .strict();

export const CatalogOffersQuerySchema = z
  .object({
    productIds: z
      .string()
      .transform((value) => value.split(','))
      .pipe(z.array(z.uuid()).min(1).max(100)),
  })
  .strict();

export type CreateVoucherDto = z.infer<typeof CreateVoucherSchema>;
export type UpdateVoucherDto = z.infer<typeof UpdateVoucherSchema>;
export type PreviewVoucherDto = z.infer<typeof PreviewVoucherSchema>;
export type VoucherStatusDto = z.infer<typeof VoucherStatusSchema>;
export type ExtendVoucherDto = z.infer<typeof ExtendVoucherSchema>;
export type CatalogOffersDto = z.infer<typeof CatalogOffersQuerySchema>;
