import { PaymentStatus } from '@prisma/client';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const UpdatePaymentStatusSchema = z
  .object({
    status: z.enum(PaymentStatus),
  })
  .strict();

export class UpdatePaymentStatusDto extends createZodDto(
  UpdatePaymentStatusSchema,
) {}
