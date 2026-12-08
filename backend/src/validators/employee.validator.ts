import { z } from 'zod';
import { PaginationQuerySchema } from '../utils/pagination.util';

export const CreateEmployeeSchema = z.object({
  fullName: z.string().min(2, 'Họ tên phải từ 2 ký tự').max(255),
  email: z.string().email('Email không đúng định dạng'),
  password: z.string().min(6, 'Mật khẩu phải từ 6 ký tự'),
  phone: z.string().max(50).optional().nullable(),
  avatarUrl: z.string().max(2048).optional().nullable(),
  dateOfBirth: z.string().optional().nullable(),
  gender: z.enum(['male', 'female', 'other']).optional().nullable(),
  citizenId: z.string().max(50).optional().nullable(),
  address: z.string().max(500).optional().nullable(),
  department: z.string().min(1, 'Phòng ban không được để trống').max(100),
  position: z.string().min(1, 'Vị trí/chức vụ không được để trống').max(100),
  employmentType: z.enum(['full_time', 'part_time']).default('full_time'),
  hireDate: z.string().optional().nullable(),
  assignedOrderScope: z.string().default('assigned_orders'),
  permissions: z.record(z.string(), z.unknown()).optional().nullable(),
});

export const UpdateEmployeeSchema = z.object({
  fullName: z.string().min(2).max(255).optional(),
  password: z.string().min(6).optional(),
  phone: z.string().max(50).optional().nullable(),
  avatarUrl: z.string().max(2048).optional().nullable(),
  dateOfBirth: z.string().optional().nullable(),
  gender: z.enum(['male', 'female', 'other']).optional().nullable(),
  citizenId: z.string().max(50).optional().nullable(),
  address: z.string().max(500).optional().nullable(),
  department: z.string().max(100).optional(),
  position: z.string().max(100).optional(),
  employmentType: z.enum(['full_time', 'part_time']).optional(),
  hireDate: z.string().optional().nullable(),
  status: z.enum(['active', 'inactive']).optional(),
  assignedOrderScope: z.string().optional(),
  permissions: z.record(z.string(), z.unknown()).optional().nullable(),
});

export const UpdateEmployeeProfileSchema = z.object({
  phone: z.string().max(50).optional().nullable(),
  address: z.string().max(500).optional().nullable(),
  avatarUrl: z.string().max(2048).optional().nullable(),
});

export const UpdateEmployeeScheduleSchema = z.object({
  shiftName: z.string().max(100).optional(),
  shiftStart: z.string().max(20).optional(),
  shiftEnd: z.string().max(20).optional(),
  shiftHours: z.coerce.number().min(0).max(24).optional(),
  workDays: z.array(z.string()).optional(),
  note: z.string().max(500).optional(),
});

export const UpdateEmployeeStatusSchema = z.object({
  status: z.enum(['active', 'inactive']),
});

export const GetEmployeesPaginationSchema = PaginationQuerySchema.extend({
  q: z.string().optional(),
  department: z.string().optional(),
  employmentType: z.enum(['full_time', 'part_time']).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

export const SendEmployeeNotificationSchema = z.object({
  employeeId: z
    .union([z.literal('all'), z.guid()])
    .optional()
    .nullable(),
  type: z.enum(['info', 'warning', 'alert', 'urgent']).optional(),
  title: z.string().trim().min(1, 'Tiêu đề không được để trống').max(255),
  content: z.string().trim().min(1, 'Nội dung không được để trống').max(2000),
});

export type CreateEmployeeDto = z.infer<typeof CreateEmployeeSchema>;
export type UpdateEmployeeDto = z.infer<typeof UpdateEmployeeSchema>;
export type UpdateEmployeeProfileDto = z.infer<
  typeof UpdateEmployeeProfileSchema
>;
export type UpdateEmployeeScheduleDto = z.infer<
  typeof UpdateEmployeeScheduleSchema
>;
export type UpdateEmployeeStatusDto = z.infer<
  typeof UpdateEmployeeStatusSchema
>;
export type GetEmployeesPaginationDto = z.infer<
  typeof GetEmployeesPaginationSchema
>;
export type SendEmployeeNotificationDto = z.infer<
  typeof SendEmployeeNotificationSchema
>;
