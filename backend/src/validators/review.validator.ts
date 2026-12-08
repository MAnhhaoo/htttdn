import { z } from 'zod';
import { Pagination } from '../utils/pagination.util';

export const CreateReviewSchema = z
  .object({
    orderDetailId: z.uuid(),
    rating: z.number().int().min(1).max(5),
    content: z.string().trim().max(3000).optional(),
  })
  .strict();

export const UpdateReviewSchema = z
  .object({
    rating: z.number().int().min(1).max(5).optional(),
    content: z.string().trim().max(3000).nullable().optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    'Cần ít nhất một trường cập nhật',
  );

export class GetReviewsPaginationDto extends Pagination {}

export type CreateReviewDto = z.infer<typeof CreateReviewSchema>;
export type UpdateReviewDto = z.infer<typeof UpdateReviewSchema>;
