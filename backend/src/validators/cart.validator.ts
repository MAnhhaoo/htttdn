import { z } from 'zod';

export const AddCartItemSchema = z
  .object({
    productVariantId: z.uuid(),
    quantity: z.number().int().positive().max(999).default(1),
  })
  .strict();

export const UpdateCartItemSchema = z
  .object({ quantity: z.number().int().positive().max(999) })
  .strict();

export type AddCartItemDto = z.infer<typeof AddCartItemSchema>;
export type UpdateCartItemDto = z.infer<typeof UpdateCartItemSchema>;
