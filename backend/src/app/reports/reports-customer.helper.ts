import { Gender, OrderStatus, Prisma } from '@prisma/client';
import type { UserInfo } from 'src/common/decorators/user.decorator';
import type { PrismaService } from 'src/common/prisma/prisma.service';
import { CustomerReportQueryDto } from './dto/customer-report.dto';
import { computeOrderNetRatio } from './reports-finance-config.helper';

type CountMap = Map<string, { name: string; count: number }>;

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
  let revenue = new Prisma.Decimal(0);
  for (const detail of details) {
    const product = detail.productVariant.productColor.product;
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
    revenue = revenue.plus(detail.price.mul(detail.quantity));
  }
  const orderCount = new Set(details.map((d) => d.orderId)).size;

  return {
    customerCount: customers.length,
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
