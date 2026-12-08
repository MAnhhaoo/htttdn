import { UserStatus } from '@prisma/client';
import { z } from 'zod';
import { PaginationQuerySchema } from '../utils/pagination.util';

const UserStatusSchema = z.enum(['active', 'inactive']);

export const GetAdminsPaginationSchema = PaginationQuerySchema.extend({
  status: UserStatusSchema.optional(),
}).strict();

const AdminProfileSchema = z.object({
  fullName: z.string().trim().min(1).max(255),
  email: z.email().max(255),
  phone: z.string().max(255).nullable(),
  avatarUrl: z.string().max(2048).nullable(),
  department: z.string().trim().max(255).nullable(),
});

export const UpdateAdminProfileSchema = AdminProfileSchema.partial().strict();

export const UpdateAdminSchema = AdminProfileSchema.extend({
  status: z.enum(UserStatus),
})
  .partial()
  .strict();

export type GetAdminsPaginationDto = z.infer<typeof GetAdminsPaginationSchema>;
export type UpdateAdminProfileDto = z.infer<typeof UpdateAdminProfileSchema>;
export type UpdateAdminDto = z.infer<typeof UpdateAdminSchema>;
