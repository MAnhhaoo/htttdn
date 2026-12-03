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

export const VENDOR_DETAIL_INCLUDE = {
  _count: {
    select: {
      products: { where: { deletedAt: null } },
      vendorOrders: true,
      vouchers: { where: { deletedAt: null } },
    },
  },
  products: {
    where: { deletedAt: null },
    orderBy: { createdAt: 'desc' as const },
    take: 50,
    select: {
      id: true,
      name: true,
      status: true,
      createdAt: true,
      category: { select: { id: true, name: true } },
      colors: {
        where: { deletedAt: null },
        select: {
          color: true,
          imageUrls: true,
          variants: {
            where: { deletedAt: null },
            select: { id: true, size: true, price: true, stock: true },
          },
        },
      },
    },
  },
  vendorOrders: {
    orderBy: { createdAt: 'desc' as const },
    take: 50,
    select: {
      id: true,
      vendorOrderCode: true,
      subtotalAmount: true,
      shippingFee: true,
      totalAmount: true,
      status: true,
      createdAt: true,
      order: {
        select: {
          id: true,
          orderCode: true,
          receiverName: true,
          receiverPhone: true,
          shippingAddress: true,
          client: { select: { id: true, fullName: true, email: true } },
          payment: { select: { method: true, status: true } },
        },
      },
      details: {
        select: {
          id: true,
          productName: true,
          quantity: true,
          price: true,
          sizeName: true,
          colorName: true,
          imageUrl: true,
        },
      },
    },
  },
  vouchers: {
    where: { deletedAt: null },
    orderBy: { createdAt: 'desc' as const },
    take: 50,
    select: {
      id: true,
      code: true,
      name: true,
      discountType: true,
      discountValue: true,
      maxDiscountAmount: true,
      minOrderAmount: true,
      quantity: true,
      usedQuantity: true,
      startDate: true,
      endDate: true,
      status: true,
      scope: true,
    },
  },
} satisfies Prisma.VendorInclude;

export type VendorDetailPayload = Prisma.VendorGetPayload<{
  omit: { password: true };
  include: typeof VENDOR_DETAIL_INCLUDE;
}>;

export function formatVendorDetailPayload(
  vendor: VendorDetailPayload,
  totalRevenue: number,
  options?: { maskCustomerPii?: boolean },
) {
  const { isExpired, daysRemaining } = computeVendorSubscriptionStatus(
    vendor.subscriptionExpiresAt,
  );

  const formattedProducts = (vendor.products || []).map((p) => {
    const allVariants = (p.colors || []).flatMap((c) => c.variants || []);
    const prices = allVariants.map((v) => Number(v.price) || 0);
    const minPrice = prices.length ? Math.min(...prices) : 0;
    const maxPrice = prices.length ? Math.max(...prices) : 0;
    const totalStock = allVariants.reduce((sum, v) => sum + (v.stock || 0), 0);
    const thumbnail = p.colors?.[0]?.imageUrls?.[0] || null;
    return {
      id: p.id,
      name: p.name,
      status: p.status,
      createdAt: p.createdAt,
      categoryName: p.category?.name || 'Chưa phân loại',
      thumbnail,
      minPrice,
      maxPrice,
      totalStock,
      variantsCount: allVariants.length,
    };
  });

  const maskPii = Boolean(options?.maskCustomerPii);
  const sanitizedVendorOrders = maskPii
    ? (vendor.vendorOrders || []).map((vo) => ({
        ...vo,
        order: vo.order
          ? {
              id: vo.order.id,
              orderCode: vo.order.orderCode,
              receiverName: 'Khách hàng MIVA (Bảo mật)',
              receiverPhone: '09******** (Bảo mật sàn MIVA)',
              shippingAddress: 'Địa chỉ người nhận được bảo mật bởi sàn MIVA',
              client: vo.order.client
                ? { id: vo.order.client.id, fullName: 'Khách hàng MIVA' }
                : null,
              payment: vo.order.payment,
            }
          : null,
      }))
    : vendor.vendorOrders || [];

  const formattedOrders = sanitizedVendorOrders.map((vo) => ({
    id: vo.id,
    vendorOrderCode: vo.vendorOrderCode || vo.order?.orderCode || vo.id,
    orderCode: vo.order?.orderCode,
    createdAt: vo.createdAt,
    status: vo.status,
    subtotalAmount: Number(vo.subtotalAmount) || 0,
    totalAmount: Number(vo.totalAmount) || 0,
    customerName: maskPii
      ? 'Khách hàng MIVA (Bảo mật)'
      : vo.order?.receiverName || vo.order?.client?.fullName || 'Khách hàng',
    customerPhone: maskPii
      ? '09******** (Bảo mật sàn MIVA)'
      : vo.order?.receiverPhone || null,
    paymentMethod: vo.order?.payment?.method || 'cod',
    itemsCount: (vo.details || []).reduce(
      (sum, d) => sum + (d.quantity || 1),
      0,
    ),
    items: vo.details || [],
  }));

  return {
    ...vendor,
    vendorOrders: sanitizedVendorOrders,
    totalRevenue,
    isExpired,
    daysRemaining,
    stats: {
      productCount: vendor._count?.products || 0,
      orderCount: vendor._count?.vendorOrders || 0,
      voucherCount: vendor._count?.vouchers || 0,
    },
    products: formattedProducts,
    orders: formattedOrders,
    vouchers: vendor.vouchers || [],
  };
}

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
  const departmentAllowed =
    employee?.department.includes('Liên kết Vendor') &&
    permissions.restrictions?.canManageVendors !== true;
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
) {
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
  data?: { plan?: string; commissionRate?: number; note?: string },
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
  const commissionRate =
    data?.commissionRate !== undefined
      ? data.commissionRate
      : (vendor.commissionRate ?? 8.0);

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
      commissionRate,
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

export async function getPublicVendorProfile(
  prismaService: PrismaService,
  id: string,
) {
  const vendor = await prismaService.extended.vendor.findFirst({
    where: { id },
    select: {
      id: true,
      storeName: true,
      fullName: true,
      avatarUrl: true,
      status: true,
      createdAt: true,
    },
  });

  if (!vendor) {
    throw new NotFoundException('Người bán không tồn tại');
  }

  const [totalOrders, reviewsAgg, categories, categoryCounts] =
    await Promise.all([
      prismaService.extended.vendorOrder.count({ where: { vendorId: id } }),
      prismaService.extended.review.aggregate({
        where: { product: { vendorId: id, deletedAt: null } },
        _avg: { rating: true },
        _count: { id: true },
      }),
      prismaService.extended.category.findMany({
        where: {
          deletedAt: null,
          products: {
            some: { vendorId: id, deletedAt: null, status: 'active' },
          },
        },
        select: { id: true, name: true, slug: true },
      }),
      prismaService.extended.product.groupBy({
        by: ['categoryId'],
        where: { vendorId: id, deletedAt: null, status: 'active' },
        _count: { id: true },
      }),
    ]);

  const totalProducts = categoryCounts.reduce(
    (sum, item) => sum + item._count.id,
    0,
  );

  const joinDate = new Date(vendor.createdAt);
  const now = new Date();
  const diffMonths =
    (now.getFullYear() - joinDate.getFullYear()) * 12 +
    (now.getMonth() - joinDate.getMonth());
  const joinedText =
    diffMonths >= 12
      ? `${Math.floor(diffMonths / 12)} năm trước`
      : diffMonths > 0
        ? `${diffMonths} tháng trước`
        : 'Gần đây';

  const countMap = new Map(
    categoryCounts.map((item) => [item.categoryId, item._count.id]),
  );

  const categoriesWithCount = categories.map((cat) => ({
    ...cat,
    productCount: countMap.get(cat.id) || 0,
  }));

  return {
    ...vendor,
    stats: {
      rating: reviewsAgg._avg.rating
        ? Number(reviewsAgg._avg.rating.toFixed(1))
        : 5.0,
      reviewCount: reviewsAgg._count.id || 0,
      totalProducts,
      totalOrders,
      responseRate: '100%',
      responseTime: 'trong vài phút',
      joinedText,
      followersCount: Math.max(12, totalOrders * 3 + totalProducts * 2),
    },
    categories: categoriesWithCount,
  };
}
