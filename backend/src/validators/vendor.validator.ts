import { Gender, Prisma, UserStatus } from '@prisma/client';
import { z } from 'zod';
import { PaginationQuerySchema } from '../utils/pagination.util';

export class CreateClientDto implements Prisma.ClientCreateInput {
  id?: string;
  fullName!: string;
  email!: string;
  password!: string;
  phone?: string | null;
  address?: string | null;
  dateOfBirth?: string | Date | null;
  gender?: Gender | null;
  status?: UserStatus;
  role?: string;
  createdBy?: string | null;
  createdAt?: string | Date;
  updatedAt?: string | Date;
  deletedAt?: string | Date | null;
}

export class CreateVendorDto implements Prisma.VendorCreateInput {
  id?: string;
  fullName!: string;
  email!: string;
  password!: string;
  phone?: string | null;
  address?: string | null;
  storeName?: string | null;
  taxId?: string | null;
  subscriptionPlan?: string;
  subscriptionFee?: number;
  approvalStatus?: string;
  dateOfBirth?: string | Date | null;
  gender?: Gender | null;
  status?: UserStatus;
  role?: string;
  createdBy?: string | null;
  createdAt?: string | Date;
  updatedAt?: string | Date;
  deletedAt?: string | Date | null;
}

const UserStatusSchema = z.enum(['active', 'inactive']);

export const GetVendorsPaginationSchema = PaginationQuerySchema.extend({
  status: UserStatusSchema.optional(),
}).strict();

const SubscriptionPlanSchema = z.enum(['1_year', '2_years'], {
  message: 'Gói đăng ký chỉ được là 1_year hoặc 2_years',
});

export const RenewSubscriptionSchema = z.object({
  plan: SubscriptionPlanSchema.default('1_year'),
});

export const ApproveRegistrationSchema = z.object({
  plan: SubscriptionPlanSchema.optional(),
  note: z.string().max(1000).optional().nullable(),
});

export const RejectRegistrationSchema = z.object({
  reason: z.string().trim().max(1000).optional().nullable(),
});

const VendorProfileSchema = z.object({
  fullName: z.string().trim().min(1).max(255),
  email: z.email().max(255),
  phone: z.string().max(255).nullable(),
  avatarUrl: z.string().max(2048).nullable(),
  storeName: z.string().trim().max(255).nullable(),
  taxId: z.string().trim().max(100).nullable(),
  address: z.string().max(500).nullable(),
});

export const UpdateVendorProfileSchema = VendorProfileSchema.partial().strict();

export const UpdateVendorSchema = VendorProfileSchema.extend({
  status: z.enum(UserStatus),
})
  .partial()
  .strict();

export type GetVendorsPaginationDto = z.infer<
  typeof GetVendorsPaginationSchema
>;
export type RenewSubscriptionDto = z.infer<typeof RenewSubscriptionSchema>;
export type ApproveRegistrationDto = z.infer<typeof ApproveRegistrationSchema>;
export type RejectRegistrationDto = z.infer<typeof RejectRegistrationSchema>;
export type UpdateVendorProfileDto = z.infer<typeof UpdateVendorProfileSchema>;
export type UpdateVendorDto = z.infer<typeof UpdateVendorSchema>;
