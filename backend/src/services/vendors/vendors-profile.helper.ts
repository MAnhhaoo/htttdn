import { AppLogger as Logger } from '../../config/logger.config';
import { NotFoundException } from '../../errors/http.error';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../config/database.config';
import { computeVendorSubscriptionStatus } from '../../utils/vendor-approval.util';
import { loadFinanceConfigHistory } from '../reports/reports-finance-config.helper';

const commissionLogger = new Logger('VendorCommissionConfig');

export function getPlatformCommissionRate(): number {
  const history = loadFinanceConfigHistory(commissionLogger);
  const latest = history[history.length - 1];
  const rate = Number(latest?.commissionTaxRate);
  return Number.isFinite(rate) ? rate : 8;
}

export const VENDOR_DETAIL_INCLUDE = {
  _count: {
    select: {
      products: { where: { deletedAt: null } },
      orders: true,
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
  orders: {
    orderBy: { createdAt: 'desc' as const },
    take: 50,
    select: {
      id: true,
      orderCode: true,
      subtotalAmount: true,
      shippingFee: true,
      totalAmount: true,
      status: true,
      fulfillmentStatus: true,
      createdAt: true,
      receiverName: true,
      receiverPhone: true,
      shippingAddress: true,
      client: { select: { id: true, fullName: true, email: true } },
      payment: { select: { method: true, status: true } },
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
  const sanitizedOrders = maskPii
    ? (vendor.orders || []).map((ord) => ({
        ...ord,
        receiverName: 'Khách hàng MIVA (Bảo mật)',
        receiverPhone: '09******** (Bảo mật sàn MIVA)',
        shippingAddress: 'Địa chỉ người nhận được bảo mật bởi sàn MIVA',
        client: ord.client
          ? { id: ord.client.id, fullName: 'Khách hàng MIVA' }
          : null,
      }))
    : vendor.orders || [];

  const formattedOrders = sanitizedOrders.map((ord) => ({
    id: ord.id,
    orderCode: ord.orderCode,
    createdAt: ord.createdAt,
    status: ord.fulfillmentStatus || ord.status,
    orderStatus: ord.status,
    subtotalAmount: Number(ord.subtotalAmount) || 0,
    totalAmount: Number(ord.totalAmount) || 0,
    customerName: maskPii
      ? 'Khách hàng MIVA (Bảo mật)'
      : ord.receiverName || ord.client?.fullName || 'Khách hàng',
    customerPhone: maskPii
      ? '09******** (Bảo mật sàn MIVA)'
      : ord.receiverPhone || null,
    paymentMethod: ord.payment?.method || 'cod',
    itemsCount: (ord.details || []).reduce(
      (sum, d) => sum + (d.quantity || 1),
      0,
    ),
    items: ord.details || [],
  }));

  return {
    ...vendor,
    commissionRate: getPlatformCommissionRate(),
    totalRevenue,
    isExpired,
    daysRemaining,
    stats: {
      productCount: vendor._count?.products || 0,
      orderCount: vendor._count?.orders || 0,
      voucherCount: vendor._count?.vouchers || 0,
    },
    products: formattedProducts,
    orders: formattedOrders,
    vouchers: vendor.vouchers || [],
  };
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
      prismaService.extended.order.count({ where: { vendorId: id } }),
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
