import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  formatPaginatedList,
  normalizePagination,
} from '../../common/utils/paginaton-util/pagintion-util.service';
import {
  SUBSCRIPTION_PLAN_FEES,
  computeVendorSubscriptionStatus,
  normalizeSubscriptionPlan,
} from '../../common/utils/vendor-approval/vendor-approval.util';

export async function assertCanReviewVendorRegistration(
  prismaService: PrismaService,
  user: { role: string; userID: string },
) {
  if (user.role !== 'employee') return;
  const employee = await prismaService.extended.employee.findUnique({
    where: { id: user.userID },
    select: { department: true, permissions: true },
  });
  const permissions = (employee?.permissions || {}) as {
    restrictions?: { canManageVendors?: boolean };
    vendors?: { canApproveVendor?: boolean };
  };
  const explicitlyAllowed = permissions.vendors?.canApproveVendor === true;
  const explicitlyRestricted =
    permissions.restrictions?.canManageVendors === false;
  const departmentAllowed =
    Boolean(employee?.department?.includes('Liên kết Vendor')) &&
    !explicitlyRestricted;
  if (!explicitlyAllowed && !departmentAllowed) {
    throw new ForbiddenException(
      'Nhân viên không có quyền phê duyệt hồ sơ đối tác',
    );
  }
}

export async function getVendorRegistrations(
  prismaService: PrismaService,
  query: {
    page?: number;
    itemPerPage?: number;
    tab?: string;
    search?: string;
  },
  user?: { role: string; userID: string },
) {
  if (user) {
    await assertCanReviewVendorRegistration(prismaService, user);
  }
  const { page, itemPerPage, skip } = normalizePagination(query);
  const tab = query.tab || 'pending';
  const search = query.search?.trim();
  const now = new Date();
  const vendorModel = prismaService.extended.vendor;

  const searchCondition: Prisma.VendorWhereInput = search
    ? {
        OR: [
          { storeName: { contains: search, mode: 'insensitive' } },
          { fullName: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
          { phone: { contains: search, mode: 'insensitive' } },
          { taxId: { contains: search, mode: 'insensitive' } },
        ],
      }
    : {};

  let tabCondition: Prisma.VendorWhereInput = {};
  if (tab === 'pending') {
    tabCondition = { approvalStatus: 'pending_approval' };
  } else if (tab === 'renewals') {
    tabCondition = { renewalRequested: true };
  } else if (tab === 'active') {
    tabCondition = {
      approvalStatus: 'approved',
      status: 'active',
      OR: [
        { subscriptionExpiresAt: null },
        { subscriptionExpiresAt: { gte: now } },
      ],
    };
  } else if (tab === 'expired') {
    tabCondition = {
      OR: [{ subscriptionExpiresAt: { lt: now } }, { status: 'inactive' }],
    };
  } else if (tab === 'rejected') {
    tabCondition = { approvalStatus: 'rejected' };
  }

  const where: Prisma.VendorWhereInput = {
    ...tabCondition,
    ...searchCondition,
  };

  const loadTabCounts = async () => {
    const ext = prismaService.extended as unknown as {
      $queryRaw?: typeof prismaService.extended.$queryRaw;
    };
    if (typeof ext.$queryRaw === 'function') {
      const rows = await prismaService.extended.$queryRaw<
        Array<{
          pending: number;
          renewals: number;
          active: number;
          expired: number;
          rejected: number;
        }>
      >`
        SELECT
          COUNT(*) FILTER (WHERE "approvalStatus" = 'pending_approval')::int AS pending,
          COUNT(*) FILTER (WHERE "renewalRequested" = true)::int AS renewals,
          COUNT(*) FILTER (
            WHERE "approvalStatus" = 'approved'
              AND status = 'active'
              AND ("subscriptionExpiresAt" IS NULL OR "subscriptionExpiresAt" >= ${now})
          )::int AS active,
          COUNT(*) FILTER (
            WHERE "subscriptionExpiresAt" < ${now}
              OR status = 'inactive'
          )::int AS expired,
          COUNT(*) FILTER (WHERE "approvalStatus" = 'rejected')::int AS rejected
        FROM "Vendor"
      `;
      const row = rows[0];
      return {
        pending: Number(row?.pending ?? 0),
        renewals: Number(row?.renewals ?? 0),
        active: Number(row?.active ?? 0),
        expired: Number(row?.expired ?? 0),
        rejected: Number(row?.rejected ?? 0),
      };
    }

    const [pending, renewals, active, expired, rejected] = await Promise.all([
      vendorModel.count({ where: { approvalStatus: 'pending_approval' } }),
      vendorModel.count({ where: { renewalRequested: true } }),
      vendorModel.count({
        where: {
          approvalStatus: 'approved',
          status: 'active',
          OR: [
            { subscriptionExpiresAt: null },
            { subscriptionExpiresAt: { gte: now } },
          ],
        },
      }),
      vendorModel.count({
        where: {
          OR: [{ subscriptionExpiresAt: { lt: now } }, { status: 'inactive' }],
        },
      }),
      vendorModel.count({ where: { approvalStatus: 'rejected' } }),
    ]);
    return { pending, renewals, active, expired, rejected };
  };

  const [totalItems, list, counts] = await Promise.all([
    vendorModel.count({ where }),
    vendorModel.findMany({
      where,
      omit: { password: true },
      skip,
      take: itemPerPage,
      orderBy: { createdAt: 'desc' },
    }),
    loadTabCounts(),
  ]);

  const formattedList = list.map((v) => {
    const { isExpired, daysRemaining } = computeVendorSubscriptionStatus(
      v.subscriptionExpiresAt,
      now,
    );
    return { ...v, isExpired, daysRemaining };
  });

  return {
    ...formatPaginatedList(formattedList, totalItems, { page, itemPerPage }),
    counts,
  };
}

export async function approveVendorRegistration(
  prismaService: PrismaService,
  id: string,
  user: {
    role: string;
    userID: string;
    fullName?: string;
    userEmail?: string;
  },
  data?: { plan?: string; note?: string },
) {
  await assertCanReviewVendorRegistration(prismaService, user);

  const vendorModel = prismaService.extended.vendor;
  const vendor = await vendorModel.findUnique({ where: { id } });
  if (!vendor) {
    throw new NotFoundException('Không tìm thấy đối tác');
  }
  const isNewRegistration = vendor.approvalStatus === 'pending_approval';
  const isRenewal =
    vendor.approvalStatus === 'approved' && vendor.renewalRequested;
  if (!isNewRegistration && !isRenewal) {
    throw new ConflictException('Hồ sơ không còn chờ phê duyệt');
  }

  const now = new Date();
  const plan = normalizeSubscriptionPlan(
    data?.plan || vendor.renewalPlan || vendor.subscriptionPlan,
  );
  const years = plan === '2_years' ? 2 : 1;
  const fee = SUBSCRIPTION_PLAN_FEES[plan];

  const baseDate =
    vendor.renewalRequested &&
    vendor.subscriptionExpiresAt &&
    vendor.subscriptionExpiresAt > now
      ? vendor.subscriptionExpiresAt
      : now;
  const newExpiresAt = new Date(
    baseDate.getTime() + years * 365 * 24 * 3600 * 1000,
  );

  const approverName =
    user.fullName ||
    user.userEmail ||
    (user.role === 'admin' ? 'Quản trị viên' : 'Nhân viên kiểm duyệt');

  const changed = await vendorModel.updateMany({
    where: {
      id,
      approvalStatus: isNewRegistration ? 'pending_approval' : 'approved',
      ...(isRenewal ? { renewalRequested: true } : {}),
    },
    data: {
      approvalStatus: 'approved',
      status: 'active',
      deletedAt: null,
      subscriptionPlan: plan,
      subscriptionFee: fee,
      subscriptionExpiresAt: newExpiresAt,
      approvedAt: now,
      approvedBy: approverName,
      rejectedReason: null,
      renewalRequested: false,
      renewalPlan: null,
      renewalRequestedAt: null,
    },
  });
  if (!changed.count) throw new ConflictException('Hồ sơ vừa được xử lý');
  return vendorModel.findUnique({
    where: { id },
    omit: { password: true },
  });
}

export async function rejectVendorRegistration(
  prismaService: PrismaService,
  id: string,
  user: { role: string; userID: string },
  reason: string,
) {
  await assertCanReviewVendorRegistration(prismaService, user);

  const vendorModel = prismaService.extended.vendor;
  const vendor = await vendorModel.findUnique({ where: { id } });
  if (!vendor) {
    throw new NotFoundException('Không tìm thấy đối tác');
  }
  const isNewRegistration = vendor.approvalStatus === 'pending_approval';
  const isRenewal =
    vendor.approvalStatus === 'approved' && vendor.renewalRequested;
  if (!isNewRegistration && !isRenewal) {
    throw new ConflictException('Hồ sơ không còn chờ phê duyệt');
  }

  const changed = await vendorModel.updateMany({
    where: {
      id,
      approvalStatus: isNewRegistration ? 'pending_approval' : 'approved',
      ...(isRenewal ? { renewalRequested: true } : {}),
    },
    data: {
      ...(isNewRegistration
        ? { approvalStatus: 'rejected', status: 'inactive' }
        : {
            subscriptionFee:
              SUBSCRIPTION_PLAN_FEES[
                normalizeSubscriptionPlan(vendor.subscriptionPlan)
              ],
          }),
      rejectedReason:
        reason || 'Hồ sơ đăng ký hoặc yêu cầu gia hạn chưa đạt yêu cầu.',
      renewalRequested: false,
      renewalPlan: null,
      renewalRequestedAt: null,
    },
  });
  if (!changed.count) throw new ConflictException('Hồ sơ vừa được xử lý');
  return vendorModel.findUnique({
    where: { id },
    omit: { password: true },
  });
}
