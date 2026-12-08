import { Gender, UserStatus } from '@prisma/client';
import { z } from 'zod';
import { PaginationQuerySchema } from '../utils/pagination.util';

export const GetUsersPaginationSchema = PaginationQuerySchema.extend({
  role: z.string().trim().optional(),
  status: z.enum(UserStatus).optional(),
});

export const CreateUserSchema = z.object({
  fullName: z.string().trim().min(1, 'Họ tên không được để trống').max(255),
  email: z.email('Email không hợp lệ').max(255),
  password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự').max(255).optional(),
  phone: z.string().max(255).optional().nullable(),
  avatarUrl: z.string().max(2048).optional().nullable(),
  address: z.string().max(500).optional().nullable(),
  dateOfBirth: z.string().optional().nullable(),
  gender: z.enum(Gender).optional().nullable(),
  status: z.enum(UserStatus).optional(),
  role: z.string().trim().optional(),
  storeName: z.string().trim().max(255).optional().nullable(),
  taxId: z.string().trim().max(100).optional().nullable(),
  department: z.string().trim().max(255).optional().nullable(),
});

const BaseAccountUpdateSchema = z.object({
  fullName: z.string().trim().min(1).max(255),
  email: z.email().max(255),
  phone: z.string().max(255).nullable(),
  avatarUrl: z.string().max(2048).nullable(),
  address: z.string().max(500).nullable(),
  dateOfBirth: z.iso.date().nullable(),
  gender: z.enum(Gender).nullable(),
  storeName: z.string().trim().max(255).nullable(),
  taxId: z.string().trim().max(100).nullable(),
});

export const UpdateUserProfileSchema =
  BaseAccountUpdateSchema.partial().strict();

export const UpdateUserSchema = BaseAccountUpdateSchema.extend({
  department: z.string().trim().max(255).nullable(),
  status: z.enum(UserStatus),
  role: z.string().trim(),
})
  .partial()
  .strict();

export const UpdateUserStatusSchema = z
  .object({
    status: z.enum(UserStatus),
  })
  .strict();

export type GetUsersPaginationDto = z.infer<typeof GetUsersPaginationSchema>;
export type CreateUserDto = z.infer<typeof CreateUserSchema>;
export type UpdateUserProfileDto = z.infer<typeof UpdateUserProfileSchema>;
export type UpdateUserDto = z.infer<typeof UpdateUserSchema>;
export type UpdateUserStatusDto = z.infer<typeof UpdateUserStatusSchema>;
