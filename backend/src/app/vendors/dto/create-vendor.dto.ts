import { Gender, Prisma, UserStatus } from '@prisma/client';

export class CreateVendorDto implements Prisma.VendorCreateInput {
  id?: string;

  fullName: string;
  email: string;
  password: string;

  phone?: string | null;
  address?: string | null;
  storeName?: string | null;
  taxId?: string | null;
  commissionRate?: number;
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
