import { OrderStatus, PaymentMethod, VendorOrderStatus } from '@prisma/client';
import { z } from 'zod';
import { Pagination } from '../utils/pagination.util';

export const AssignOrderSchema = z
  .object({
    employeeId: z.string().uuid('Mã nhân viên không hợp lệ'),
    note: z.string().trim().max(1000).optional(),
  })
  .strict();

export const CheckoutSelectionSchema = z
  .object({
    voucherCodes: z
      .array(z.string().trim().min(3).max(50).toUpperCase())
      .max(5)
      .default([]),
    voucherSelections: z
      .array(
        z
          .object({
            vendorId: z.union([z.uuid(), z.literal('platform')]),
            codes: z
              .array(z.string().trim().min(3).max(50).toUpperCase())
              .max(2),
          })
          .strict(),
      )
      .max(50)
      .optional(),
    vendorId: z.string().uuid().optional(),
    cartItemIds: z.array(z.string().uuid()).min(1).max(200).optional(),
  })
  .strict();

export const CheckoutSchema = CheckoutSelectionSchema.extend({
  receiverName: z.string().trim().min(2).max(255),
  receiverPhone: z.string().trim().min(8).max(50),
  shippingAddress: z.string().trim().min(5).max(500),
  notes: z.string().trim().max(1000).optional(),
  paymentMethod: z.enum(PaymentMethod).default(PaymentMethod.cod),
  expectedTotalAmount: z.number().finite().nonnegative().optional(),
});

export const ReorderSchema = z
  .object({
    orderIds: z.array(z.string().uuid()).min(1).max(20),
  })
  .strict();

export const UpdateOrderStatusSchema = z
  .object({
    status: z.enum(OrderStatus),
    note: z.string().trim().max(1000).optional(),
    notifyTarget: z.enum(['vendor', 'admin', 'both', 'none']).optional(),
    title: z.string().trim().max(255).optional(),
  })
  .strict();

export const UpdateVendorOrderStatusSchema = z
  .object({
    status: z.enum(VendorOrderStatus),
    note: z.string().trim().max(1000).optional(),
  })
  .strict();

export const RefundRequestSchema = z
  .object({
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export const DecideRefundSchema = z
  .object({
    action: z.enum(['approve', 'reject']),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export class GetOrdersPaginationDto extends Pagination {
  status?: string;
  sortOrder?: 'asc' | 'desc';
  groupByBatch?: boolean | string;
  employeeId?: string;
  paymentMethod?: string;
  fromDate?: string;
  toDate?: string;
  minTotal?: number | string;
  maxTotal?: number | string;
  hasDiscount?: boolean | string;
}

export type AssignOrderDto = z.infer<typeof AssignOrderSchema>;
export type PreviewCheckoutDto = z.infer<typeof CheckoutSelectionSchema>;
export type CheckoutDto = z.infer<typeof CheckoutSchema>;
export type ReorderDto = z.infer<typeof ReorderSchema>;
export type UpdateOrderStatusDto = z.infer<typeof UpdateOrderStatusSchema>;
export type UpdateVendorOrderStatusDto = z.infer<
  typeof UpdateVendorOrderStatusSchema
>;
export type RefundRequestDto = z.infer<typeof RefundRequestSchema>;
export type DecideRefundDto = z.infer<typeof DecideRefundSchema>;
