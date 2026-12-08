import { Gender, OrderStatus, Prisma } from '@prisma/client';
import type { UserInfo } from 'src/common/decorators/user.decorator';
import type { PrismaService } from 'src/common/prisma/prisma.service';
import { CustomerReportQueryDto } from './dto/customer-report.dto';
import { computeOrderNetRatio } from './reports-finance-config.helper';

type CountMap = Map<string, { name: string; count: number }>;

function maskEmail(email?: string | null): string {
  if (!email) return '';
  const [local, domain] = email.split('@');
  if (!domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

function incrementCount(map: CountMap, id: string, name: string, amount = 1) {
  const item = map.get(id) ?? { name, count: 0 };
  item.count += amount;
  map.set(id, item);
}

function topEntries(map: CountMap, limit: number) {
  return [...map.entries()]
    .map(([id, item]) => ({ id, ...item }))
    .sort((left, right) => right.count - left.count)
    .slice(0, limit);
}

function calculateAge(birthDate: Date, today: Date): number {
  let age = today.getFullYear() - birthDate.getFullYear();
  if (
    today.getMonth() < birthDate.getMonth() ||
    (today.getMonth() === birthDate.getMonth() &&
      today.getDate() < birthDate.getDate())
  ) {
    age -= 1;
  }
  return age;
}

function computeAgeGroupCounts(values: Array<Date | null>) {
  const groups = [
    { label: 'under_18', min: 0, max: 17, count: 0 },
    { label: '18_24', min: 18, max: 24, count: 0 },
    { label: '25_34', min: 25, max: 34, count: 0 },
    { label: '35_44', min: 35, max: 44, count: 0 },
    { label: '45_54', min: 45, max: 54, count: 0 },
    { label: '55_plus', min: 55, max: Number.MAX_SAFE_INTEGER, count: 0 },
  ];
  let unknown = 0;
  const today = new Date();
  for (const birthDate of values) {
    if (!birthDate) {
      unknown += 1;
      continue;
    }
    const age = calculateAge(birthDate, today);
    const group = groups.find((item) => age >= item.min && age <= item.max);
    if (group) group.count += 1;
  }
  return [
    ...groups.map(({ label, count }) => ({ label, count })),
    { label: 'unknown', count: unknown },
  ];
}

export async function buildCustomerReport(
  prisma: PrismaService,
  user: UserInfo,
  query: CustomerReportQueryDto,
) {
  const vendorId = user.role === 'vendor' ? user.userID : undefined;
  const dateWhere = {
    ...(query.from ? { gte: new Date(query.from) } : {}),
    ...(query.to ? { lte: new Date(query.to) } : {}),
  };
  const hasDateWhere = Object.keys(dateWhere).length > 0;
  const orderScope: Prisma.OrderWhereInput = {
    status: OrderStatus.completed,
    ...(hasDateWhere ? { createdAt: dateWhere } : {}),
    ...(vendorId
      ? {
          details: {
            some: {
              productVariant: { productColor: { product: { vendorId } } },
            },
          },
        }
      : {}),
  };

  const favoriteSelect = {
    product: {
      select: {
        id: true,
        name: true,
        category: { select: { id: true, name: true } },
      },
    },
  } satisfies Prisma.ProductFavoriteSelect;

  const detailSelect = {
    quantity: true,
    price: true,
    orderId: true,
    order: {
      select: {
        id: true,
        clientId: true,
        createdAt: true,
        subtotalAmount: true,
        discountAmount: true,
        payment: { select: { status: true } },
        client: { select: { id: true, fullName: true, email: true } },
      },
    },
    productVariant: {
      select: {
        productColor: {
          select: {
            product: {
              select: {
                id: true,
                name: true,
                category: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
    },
  } satisfies Prisma.OrderDetailSelect;

  let customers: Array<{
    id: string;
    dateOfBirth: Date | null;
    gender: Gender | null;
  }>;
  let favorites: Array<{
    product: {
      id: string;
      name: string;
      category: { id: string; name: string };
    };
  }>;
  let details: Array<{
    quantity: number;
    price: Prisma.Decimal;
    orderId: string;
    order: {
      id: string;
      clientId: string;
      createdAt: Date;
      subtotalAmount: Prisma.Decimal;
      discountAmount: Prisma.Decimal;
      payment: { status: string } | null;
      client: { id: string; fullName: string; email: string } | null;
    };
    productVariant: {
      productColor: {
        product: {
          id: string;
          name: string;
          category: { id: string; name: string };
        };
      };
    };
  }>;

  if (vendorId) {
    const [buyers, fetchedDetails] = await Promise.all([
      prisma.extended.order.findMany({
        where: orderScope,
        select: { clientId: true },
        distinct: ['clientId'],
      }),
      prisma.extended.orderDetail.findMany({
        where: {
          order: orderScope,
          productVariant: { productColor: { product: { vendorId } } },
        },
        select: detailSelect,
      }),
    ]);
    details = fetchedDetails;
    const customerIds = buyers.map((b) => b.clientId);
    if (!customerIds.length) {
      customers = [];
      favorites = [];
    } else {
      [customers, favorites] = await Promise.all([
        prisma.extended.client.findMany({
          where: { deletedAt: null, id: { in: customerIds } },
          select: { id: true, dateOfBirth: true, gender: true },
        }),
        prisma.extended.productFavorite.findMany({
          where: {
            deletedAt: null,
            clientId: { in: customerIds },
            client: { deletedAt: null },
            ...(hasDateWhere ? { createdAt: dateWhere } : {}),
            product: { vendorId },
          },
          select: favoriteSelect,
        }),
      ]);
    }
  } else {
    [customers, favorites, details] = await Promise.all([
      prisma.extended.client.findMany({
        where: { deletedAt: null },
        select: { id: true, dateOfBirth: true, gender: true },
      }),
      prisma.extended.productFavorite.findMany({
        where: {
          deletedAt: null,
          client: { deletedAt: null },
          ...(hasDateWhere ? { createdAt: dateWhere } : {}),
        },
        select: favoriteSelect,
      }),
      prisma.extended.orderDetail.findMany({
        where: { order: orderScope },
        select: detailSelect,
      }),
    ]);
  }

  const favoriteProducts: CountMap = new Map();
  const favoriteCategories: CountMap = new Map();
  for (const fav of favorites) {
    incrementCount(favoriteProducts, fav.product.id, fav.product.name);
    incrementCount(
      favoriteCategories,
      fav.product.category.id,
      fav.product.category.name,
    );
  }

  const purchasedProducts: CountMap = new Map();
  const purchasedCategories: CountMap = new Map();
  const buyerMap = new Map<
    string,
    {
      clientId: string;
      fullName: string;
      maskedEmail: string;
      orderIds: Set<string>;
      totalItemsPurchased: number;
      totalSpend: number;
      lastOrderAt: Date | null;
      productQty: Map<string, { name: string; qty: number }>;
    }
  >();

  let revenue = new Prisma.Decimal(0);
  const completedOrderIds = new Set<string>();

  for (const detail of details) {
    if (detail.order?.payment?.status === 'refunded') continue;

    const product = detail.productVariant.productColor.product;
    const netRatio = detail.order
      ? computeOrderNetRatio(
          detail.order.subtotalAmount,
          detail.order.discountAmount,
        )
      : 1;
    const itemNetSpend = Math.round(
      Number(detail.price) * detail.quantity * netRatio,
    );

    incrementCount(
      purchasedProducts,
      product.id,
      product.name,
      detail.quantity,
    );
    incrementCount(
      purchasedCategories,
      product.category.id,
      product.category.name,
      detail.quantity,
    );
    revenue = revenue.plus(itemNetSpend);
    completedOrderIds.add(detail.orderId);

    const clientId = detail.order?.clientId;
    if (clientId) {
      let buyer = buyerMap.get(clientId);
      if (!buyer) {
        buyer = {
          clientId,
          fullName: detail.order.client?.fullName || 'Khách hàng MIVA',
          maskedEmail: maskEmail(detail.order.client?.email),
          orderIds: new Set<string>(),
          totalItemsPurchased: 0,
          totalSpend: 0,
          lastOrderAt: null,
          productQty: new Map(),
        };
        buyerMap.set(clientId, buyer);
      }
      buyer.orderIds.add(detail.orderId);
      buyer.totalItemsPurchased += detail.quantity;
      buyer.totalSpend += itemNetSpend;
      const orderDate = detail.order.createdAt
        ? new Date(detail.order.createdAt)
        : null;
      if (orderDate && (!buyer.lastOrderAt || orderDate > buyer.lastOrderAt)) {
        buyer.lastOrderAt = orderDate;
      }
      const prevProd = buyer.productQty.get(product.id) ?? {
        name: product.name,
        qty: 0,
      };
      prevProd.qty += detail.quantity;
      buyer.productQty.set(product.id, prevProd);
    }
  }
  const orderCount = completedOrderIds.size;

  const topBuyers = [...buyerMap.values()]
    .map((b) => {
      let favoritePurchasedProduct = '';
      let maxQty = -1;
      for (const item of b.productQty.values()) {
        if (item.qty > maxQty) {
          maxQty = item.qty;
          favoritePurchasedProduct = item.name;
        }
      }
      return {
        clientId: b.clientId,
        fullName: b.fullName,
        maskedEmail: b.maskedEmail,
        orderCount: b.orderIds.size,
        totalItemsPurchased: b.totalItemsPurchased,
        totalSpend: Math.round(b.totalSpend),
        lastOrderAt: b.lastOrderAt ? b.lastOrderAt.toISOString() : null,
        topProductName: favoritePurchasedProduct,
      };
    })
    .sort(
      (a, b) =>
        b.totalSpend - a.totalSpend ||
        b.totalItemsPurchased - a.totalItemsPurchased,
    )
    .slice(0, query.limit);

  return {
    customerCount: buyerMap.size > 0 ? buyerMap.size : customers.length,
    demographics: {
      ageGroups: computeAgeGroupCounts(customers.map((i) => i.dateOfBirth)),
      genders: Object.entries(
        customers.reduce<Record<string, number>>((acc, c) => {
          const key = c.gender ?? 'unknown';
          acc[key] = (acc[key] ?? 0) + 1;
          return acc;
        }, {}),
      ).map(([gender, count]) => ({ gender, count })),
    },
    interests: {
      favoriteProducts: topEntries(favoriteProducts, query.limit),
      favoriteCategories: topEntries(favoriteCategories, query.limit),
      purchasedProducts: topEntries(purchasedProducts, query.limit),
      purchasedCategories: topEntries(purchasedCategories, query.limit),
    },
    topBuyers,
    commerce: {
      completedOrderCount: orderCount,
      revenue: revenue.toString(),
      averageOrderValue: orderCount
        ? revenue.div(orderCount).toDecimalPlaces(2).toString()
        : '0',
    },
  };
}

export { buildCustomerDemographicsAndPreferences } from './reports-demographics.helper';
