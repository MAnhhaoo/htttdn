import { z } from 'zod';

export const GetNotificationsQuerySchema = z
  .object({
    page: z.coerce.number().int().positive().default(1),
    itemPerPage: z.coerce.number().int().positive().max(100).default(20),
    unreadOnly: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
  })
  .strict();

export type GetNotificationsQueryDto = z.infer<
  typeof GetNotificationsQuerySchema
>;
