import { PaymentStatus } from '@prisma/client';
import { z } from 'zod';

export const UpdatePaymentStatusSchema = z
  .object({
    status: z.enum(PaymentStatus),
  })
  .strict();

export const DemoPaymentSchema = z
  .object({
    success: z.boolean(),
  })
  .strict();

export type UpdatePaymentStatusDto = z.infer<typeof UpdatePaymentStatusSchema>;
export type DemoPaymentDto = z.infer<typeof DemoPaymentSchema>;
