import { DiscountType, PromotionStatus } from '@prisma/client';
import { z } from 'zod';

const INVOICE_TYPES = ['standard', 'silver', 'gold', 'vip'] as const;

export const PromotionProductDiscountInputSchema = z
  .object({
    productId: z.uuid(),
    discountType: z.enum(DiscountType),
    discountValue: z.coerce.number().finite().positive().max(9_999_999_999.99),
    maxDiscountAmount: z.coerce
      .number()
      .finite()
      .positive()
      .max(9_999_999_999.99)
      .nullable()
      .optional(),
  })
  .strict()
  .superRefine((item, ctx) => {
    if (
      item.discountType === DiscountType.percentage &&
      item.discountValue > 100
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['discountValue'],
        message: 'Phần trăm giảm giá sản phẩm không được vượt quá 100%',
      });
    }
  });

export const PromotionInvoiceTierInputSchema = z
  .object({
    tierName: z.string().trim().min(1).max(100),
    invoiceType: z.enum(INVOICE_TYPES).default('standard'),
    minOrderAmount: z.coerce
      .number()
      .finite()
      .nonnegative()
      .max(9_999_999_999.99),
    maxOrderAmount: z.coerce
      .number()
      .finite()
      .positive()
      .max(9_999_999_999.99)
      .nullable()
      .optional(),
    discountType: z.enum(DiscountType),
    discountValue: z.coerce.number().finite().positive().max(9_999_999_999.99),
    maxDiscountAmount: z.coerce
      .number()
      .finite()
      .positive()
      .max(9_999_999_999.99)
      .nullable()
      .optional(),
  })
  .strict()
  .superRefine((tier, ctx) => {
    if (
      tier.discountType === DiscountType.percentage &&
      tier.discountValue > 100
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['discountValue'],
        message: 'Phần trăm giảm theo mức hóa đơn không được vượt quá 100%',
      });
    }
    if (
      tier.maxOrderAmount !== null &&
      tier.maxOrderAmount !== undefined &&
      tier.maxOrderAmount <= tier.minOrderAmount
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxOrderAmount'],
        message: 'Mức tiền tối đa phải lớn hơn mức tiền tối thiểu',
      });
    }
  });

const PromotionCampaignCoreFields = {
  code: z
    .string()
    .trim()
    .min(3)
    .max(50)
    .transform((value) => value.toUpperCase()),
  name: z.string().trim().min(2).max(255),
  description: z.string().trim().max(2000).nullable().optional(),
  year: z.coerce.number().int().min(2020).max(2100),
  season: z.string().trim().max(100).nullable().optional(),
  startDate: z.iso.datetime({ offset: true }),
  endDate: z.iso.datetime({ offset: true }),
};

const CreatePromotionCampaignObjectSchema = z
  .object({
    ...PromotionCampaignCoreFields,
    status: z.enum(PromotionStatus).default(PromotionStatus.active),
    isActive: z.boolean().default(true),
    productDiscounts: z
      .array(PromotionProductDiscountInputSchema)
      .max(200)
      .default([]),
    invoiceTiers: z.array(PromotionInvoiceTierInputSchema).max(20).default([]),
  })
  .strict();

const UpdatePromotionCampaignObjectSchema = z
  .object({
    ...PromotionCampaignCoreFields,
    status: z.enum(PromotionStatus),
    isActive: z.boolean(),
    productDiscounts: z.array(PromotionProductDiscountInputSchema).max(200),
    invoiceTiers: z.array(PromotionInvoiceTierInputSchema).max(20),
  })
  .partial()
  .strict();

export const CreatePromotionCampaignSchema =
  CreatePromotionCampaignObjectSchema.superRefine((data, ctx) => {
    if (new Date(data.endDate) <= new Date(data.startDate)) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'Ngày kết thúc phải sau ngày bắt đầu',
      });
    }
    const seenProducts = new Set<string>();
    for (const item of data.productDiscounts) {
      if (seenProducts.has(item.productId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['productDiscounts'],
          message:
            'Không được chọn trùng lặp cùng một sản phẩm trong một đợt KM',
        });
        break;
      }
      seenProducts.add(item.productId);
    }
  });

export const UpdatePromotionCampaignSchema =
  UpdatePromotionCampaignObjectSchema.superRefine((data, ctx) => {
    if (
      data.startDate &&
      data.endDate &&
      new Date(data.endDate) <= new Date(data.startDate)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'Ngày kết thúc phải sau ngày bắt đầu',
      });
    }
    if (data.productDiscounts) {
      const seenProducts = new Set<string>();
      for (const item of data.productDiscounts) {
        if (seenProducts.has(item.productId)) {
          ctx.addIssue({
            code: 'custom',
            path: ['productDiscounts'],
            message:
              'Không được chọn trùng lặp cùng một sản phẩm trong một đợt KM',
          });
          break;
        }
        seenProducts.add(item.productId);
      }
    }
  });

export const TogglePromotionCampaignSchema = z
  .object({ isActive: z.boolean() })
  .strict();

export const GetPromotionsQuerySchema = z
  .object({
    year: z.coerce.number().int().min(2020).max(2100).optional(),
    status: z.enum(PromotionStatus).optional(),
    isActive: z
      .union([z.boolean(), z.enum(['true', 'false'])])
      .transform((v) => (typeof v === 'boolean' ? v : v === 'true'))
      .optional(),
    promotionKind: z
      .enum(['all', 'product_discount', 'invoice_tier', 'voucher'])
      .optional(),
    search: z.string().trim().max(200).optional(),
    fromDate: z.string().trim().optional(),
    toDate: z.string().trim().optional(),
  })
  .strict();

export const GetActivePromotionsQuerySchema = z
  .object({
    productIds: z
      .string()
      .transform((value) =>
        value
          .split(',')
          .map((v) => v.trim())
          .filter(Boolean),
      )
      .pipe(z.array(z.uuid()).max(200))
      .optional(),
  })
  .strict();

export type CreatePromotionCampaignDto = z.infer<
  typeof CreatePromotionCampaignSchema
>;
export type UpdatePromotionCampaignDto = z.infer<
  typeof UpdatePromotionCampaignSchema
>;
export type TogglePromotionCampaignDto = z.infer<
  typeof TogglePromotionCampaignSchema
>;
export type GetPromotionsQueryDto = z.infer<typeof GetPromotionsQuerySchema>;
export type GetActivePromotionsQueryDto = z.infer<
  typeof GetActivePromotionsQuerySchema
>;
