import { OrderStatus } from '@prisma/client';
import { PrismaService } from 'src/common/prisma/prisma.service';
import { normalizePagination } from 'src/common/utils/paginaton-util/pagintion-util.service';
import { computeOrderNetRatio } from './reports-finance-config.helper';

interface VendorFavAgg {
  vendorId: string;
  storeName: string;
  avatarUrl: string | null;
  favoriteCount: number;
  clients: Set<string>;
  topProducts: Map<string, number>;
}

interface VendorPurchaseAgg {
  vendorId: string;
  storeName: string;
  avatarUrl: string | null;
  ordersSet: Set<string>;
  totalUnits: number;
  totalRevenue: number;
  buyers: Set<string>;
}

interface ClientPurchaseAgg {
  ordersSet: Set<string>;
  totalSpent: number;
  totalUnits: number;
  vendorCounts: Map<string, number>;
}

interface VendorCartAgg {
  vendorId: string;
  storeName: string;
  avatarUrl: string | null;
  cartCount: number;
  totalItems: number;
  clients: Set<string>;
}

function calculateAge(birthDate: Date, today: Date): number {
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && today.getDate() < birthDate.getDate())
  ) {
    age--;
  }
  return age;
}

export async function buildCustomerDemographicsAndPreferences(
  prisma: PrismaService,
  query: {
    page?: number;
    itemPerPage?: number;
    search?: string;
    ageGroup?: string;
  },
) {
  const { page, itemPerPage, skip } = normalizePagination(query);
  const search = query.search?.trim().toLowerCase();
  const filterAgeGroup = query.ageGroup;
  const now = new Date();

  const groupsConfig = [
    { key: 'under_18', label: 'Dưới 18 tuổi', min: 0, max: 17 },
    { key: '18_24', label: '18 - 24 tuổi', min: 18, max: 24 },
    { key: '25_34', label: '25 - 34 tuổi', min: 25, max: 34 },
    { key: '35_44', label: '35 - 44 tuổi', min: 35, max: 44 },
    { key: '45_54', label: '45 - 54 tuổi', min: 45, max: 54 },
    { key: '55_plus', label: 'Từ 55 tuổi trở lên', min: 55, max: 150 },
  ];

  const vendorSelect = {
    id: true,
    storeName: true,
    fullName: true,
    avatarUrl: true,
  } as const;

  const [clients, favorites, orderDetails, cartItems] = await Promise.all([
    prisma.extended.client.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        gender: true,
        dateOfBirth: true,
        createdAt: true,
        status: true,
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.extended.productFavorite.findMany({
      where: { deletedAt: null },
      select: {
        clientId: true,
        productId: true,
        product: {
          select: {
            id: true,
            name: true,
            vendorId: true,
            vendor: { select: vendorSelect },
          },
        },
      },
    }),
    prisma.extended.orderDetail.findMany({
      where: { order: { status: OrderStatus.completed } },
      select: {
        quantity: true,
        price: true,
        order: {
          select: {
            id: true,
            clientId: true,
            subtotalAmount: true,
            discountAmount: true,
          },
        },
        productVariant: {
          select: {
            productColor: {
              select: {
                product: {
                  select: { vendorId: true, vendor: { select: vendorSelect } },
                },
              },
            },
          },
        },
      },
    }),
    prisma.extended.cartItem.findMany({
      where: { deletedAt: null },
      select: {
        quantity: true,
        cart: { select: { clientId: true } },
        productVariant: {
          select: {
            productColor: {
              select: {
                product: {
                  select: { vendorId: true, vendor: { select: vendorSelect } },
                },
              },
            },
          },
        },
      },
    }),
  ]);

  const ageGroups = groupsConfig.map((g) => ({
    ...g,
    count: 0,
    percentage: 0,
    vendorFavInGroup: new Map<string, number>(),
    vendorBuyInGroup: new Map<string, number>(),
    totalSpentInGroup: 0,
  }));
  const ageGroupByKey = new Map(ageGroups.map((g) => [g.key, g]));

  let totalAgeSum = 0;
  let ageCount = 0;
  const clientAgeMap = new Map<
    string,
    { age: number; groupKey: string; groupLabel: string }
  >();

  for (const c of clients) {
    if (!c.dateOfBirth) continue;
    const age = calculateAge(new Date(c.dateOfBirth), now);
    totalAgeSum += age;
    ageCount++;
    const grp = ageGroups.find((g) => age >= g.min && age <= g.max);
    if (grp) {
      grp.count++;
      clientAgeMap.set(c.id, { age, groupKey: grp.key, groupLabel: grp.label });
    }
  }

  const averageAge = ageCount > 0 ? (totalAgeSum / ageCount).toFixed(1) : '0';
  ageGroups.forEach((g) => {
    g.percentage =
      ageCount > 0 ? Number(((g.count / ageCount) * 100).toFixed(1)) : 0;
  });
  const dominantGroup = [...ageGroups].sort((a, b) => b.count - a.count)[0];

  const genderLabels: Record<string, string> = {
    male: 'Nam',
    female: 'Nữ',
    other: 'Khác',
    prefer_not_to_say: 'Không tiết lộ',
    unknown: 'Chưa cập nhật',
  };
  const genderMap: Record<string, number> = {};
  for (const c of clients) {
    const g = c.gender || 'unknown';
    genderMap[g] = (genderMap[g] || 0) + 1;
  }
  const genderStats = Object.entries(genderMap).map(([gender, count]) => ({
    gender,
    label: genderLabels[gender] || 'Khác',
    count,
    percentage: Number(((count / (clients.length || 1)) * 100).toFixed(1)),
  }));

  const vendorFavMap = new Map<string, VendorFavAgg>();
  const clientFavCountMap = new Map<string, number>();
  for (const f of favorites) {
    clientFavCountMap.set(
      f.clientId,
      (clientFavCountMap.get(f.clientId) || 0) + 1,
    );
    const v = f.product?.vendor;
    if (!v) continue;
    const storeName = v.storeName || v.fullName;
    let item = vendorFavMap.get(v.id);
    if (!item) {
      item = {
        vendorId: v.id,
        storeName,
        avatarUrl: v.avatarUrl,
        favoriteCount: 0,
        clients: new Set<string>(),
        topProducts: new Map<string, number>(),
      };
      vendorFavMap.set(v.id, item);
    }
    item.favoriteCount++;
    item.clients.add(f.clientId);
    item.topProducts.set(
      f.product.name,
      (item.topProducts.get(f.product.name) || 0) + 1,
    );

    const ageInfo = clientAgeMap.get(f.clientId);
    const grp = ageInfo ? ageGroupByKey.get(ageInfo.groupKey) : undefined;
    if (grp) {
      grp.vendorFavInGroup.set(
        storeName,
        (grp.vendorFavInGroup.get(storeName) || 0) + 1,
      );
    }
  }

  const vendorPurchaseMap = new Map<string, VendorPurchaseAgg>();
  const clientPurchaseMap = new Map<string, ClientPurchaseAgg>();
  for (const d of orderDetails) {
    const v = d.productVariant?.productColor?.product?.vendor;
    if (!v) continue;
    const clientId = d.order.clientId;
    const netRatio = computeOrderNetRatio(
      d.order.subtotalAmount,
      d.order.discountAmount,
    );
    const lineTotal = Math.round(Number(d.price) * d.quantity * netRatio);
    const storeName = v.storeName || v.fullName;

    let vItem = vendorPurchaseMap.get(v.id);
    if (!vItem) {
      vItem = {
        vendorId: v.id,
        storeName,
        avatarUrl: v.avatarUrl,
        ordersSet: new Set<string>(),
        totalUnits: 0,
        totalRevenue: 0,
        buyers: new Set<string>(),
      };
      vendorPurchaseMap.set(v.id, vItem);
    }
    vItem.ordersSet.add(d.order.id);
    vItem.totalUnits += d.quantity;
    vItem.totalRevenue += lineTotal;
    vItem.buyers.add(clientId);

    let cItem = clientPurchaseMap.get(clientId);
    if (!cItem) {
      cItem = {
        ordersSet: new Set<string>(),
        totalSpent: 0,
        totalUnits: 0,
        vendorCounts: new Map<string, number>(),
      };
      clientPurchaseMap.set(clientId, cItem);
    }
    cItem.ordersSet.add(d.order.id);
    cItem.totalSpent += lineTotal;
    cItem.totalUnits += d.quantity;
    cItem.vendorCounts.set(
      storeName,
      (cItem.vendorCounts.get(storeName) || 0) + d.quantity,
    );

    const ageInfo = clientAgeMap.get(clientId);
    const grp = ageInfo ? ageGroupByKey.get(ageInfo.groupKey) : undefined;
    if (grp) {
      grp.vendorBuyInGroup.set(
        storeName,
        (grp.vendorBuyInGroup.get(storeName) || 0) + d.quantity,
      );
      grp.totalSpentInGroup += lineTotal;
    }
  }

  const vendorCartMap = new Map<string, VendorCartAgg>();
  for (const ci of cartItems) {
    const v = ci.productVariant?.productColor?.product?.vendor;
    if (!v) continue;
    let item = vendorCartMap.get(v.id);
    if (!item) {
      item = {
        vendorId: v.id,
        storeName: v.storeName || v.fullName,
        avatarUrl: v.avatarUrl,
        cartCount: 0,
        totalItems: 0,
        clients: new Set<string>(),
      };
      vendorCartMap.set(v.id, item);
    }
    item.cartCount++;
    item.totalItems += ci.quantity;
    if (ci.cart?.clientId) item.clients.add(ci.cart.clientId);
  }

  let enrichedClients = clients.map((c) => {
    const ageInfo = clientAgeMap.get(c.id);
    const purchaseInfo = clientPurchaseMap.get(c.id);
    const topStorePurchased = purchaseInfo?.vendorCounts
      ? Array.from(purchaseInfo.vendorCounts.entries()).sort(
          (a, b) => b[1] - a[1],
        )[0]?.[0] || 'Chưa mua'
      : 'Chưa mua';

    return {
      id: c.id,
      fullName: c.fullName,
      email: c.email,
      phone: c.phone,
      gender: c.gender,
      dateOfBirth: c.dateOfBirth,
      age: ageInfo?.age ?? null,
      ageGroupKey: ageInfo?.groupKey ?? 'unknown',
      ageGroupLabel: ageInfo?.groupLabel ?? 'Không xác định',
      totalOrders: purchaseInfo ? purchaseInfo.ordersSet.size : 0,
      totalItemsPurchased: purchaseInfo ? purchaseInfo.totalUnits : 0,
      totalSpent: purchaseInfo ? Math.round(purchaseInfo.totalSpent) : 0,
      topStorePurchased,
      favoritesCount: clientFavCountMap.get(c.id) || 0,
      createdAt: c.createdAt,
    };
  });

  if (filterAgeGroup && filterAgeGroup !== 'all') {
    enrichedClients = enrichedClients.filter(
      (c) => c.ageGroupKey === filterAgeGroup,
    );
  }
  if (search) {
    enrichedClients = enrichedClients.filter(
      (c) =>
        c.fullName.toLowerCase().includes(search) ||
        c.email.toLowerCase().includes(search) ||
        (c.phone && c.phone.includes(search)) ||
        c.topStorePurchased.toLowerCase().includes(search),
    );
  }

  const totalCustomerSpend = enrichedClients.reduce(
    (sum, c) => sum + c.totalSpent,
    0,
  );
  const totalItemsPurchased = enrichedClients.reduce(
    (sum, c) => sum + c.totalItemsPurchased,
    0,
  );
  const totalCompletedOrders = enrichedClients.reduce(
    (sum, c) => sum + c.totalOrders,
    0,
  );

  return {
    overview: {
      totalClients: clients.length,
      totalCustomerSpend,
      totalItemsPurchased,
      totalCompletedOrders,
      clientsWithAgeCount: ageCount,
      unknownAgeCount: clients.length - ageCount,
      averageAge,
      dominantGroup: {
        key: dominantGroup && dominantGroup.count > 0 ? dominantGroup.key : '',
        label:
          dominantGroup && dominantGroup.count > 0
            ? dominantGroup.label
            : 'Chưa xác định',
        count: dominantGroup?.count || 0,
        percentage: dominantGroup?.percentage || 0,
      },
      genderStats,
    },
    ageGroups: ageGroups.map(({ key, label, count, percentage }) => ({
      key,
      label,
      count,
      percentage,
    })),
    ageGroupAnalysis: ageGroups.map((grp) => {
      const topFav = Array.from(grp.vendorFavInGroup.entries()).sort(
        (a, b) => b[1] - a[1],
      )[0];
      const topBuy = Array.from(grp.vendorBuyInGroup.entries()).sort(
        (a, b) => b[1] - a[1],
      )[0];
      return {
        key: grp.key,
        label: grp.label,
        clientCount: grp.count,
        percentage: grp.percentage,
        topFavoriteVendor: topFav
          ? { name: topFav[0], count: topFav[1] }
          : null,
        topPurchasedVendor: topBuy
          ? { name: topBuy[0], count: topBuy[1] }
          : null,
        totalSpent: Math.round(grp.totalSpentInGroup),
      };
    }),
    topFavoriteVendors: Array.from(vendorFavMap.values())
      .map((v) => ({
        vendorId: v.vendorId,
        storeName: v.storeName,
        avatarUrl: v.avatarUrl,
        favoriteCount: v.favoriteCount,
        uniqueClientsCount: v.clients.size,
        topProduct:
          Array.from(v.topProducts.entries()).sort(
            (a, b) => b[1] - a[1],
          )[0]?.[0] || '',
      }))
      .sort((a, b) => b.favoriteCount - a.favoriteCount)
      .slice(0, 10),
    topPurchasedVendors: Array.from(vendorPurchaseMap.values())
      .map((v) => ({
        vendorId: v.vendorId,
        storeName: v.storeName,
        avatarUrl: v.avatarUrl,
        purchaseCount: v.ordersSet.size,
        totalUnits: v.totalUnits,
        totalRevenue: Math.round(v.totalRevenue),
        uniqueBuyersCount: v.buyers.size,
      }))
      .sort((a, b) => b.totalRevenue - a.totalRevenue)
      .slice(0, 10),
    topCartedVendors: Array.from(vendorCartMap.values())
      .map((v) => ({
        vendorId: v.vendorId,
        storeName: v.storeName,
        avatarUrl: v.avatarUrl,
        cartCount: v.cartCount,
        totalItems: v.totalItems,
        uniqueClientsCount: v.clients.size,
      }))
      .sort((a, b) => b.cartCount - a.cartCount)
      .slice(0, 10),
    clients: {
      list: enrichedClients.slice(skip, skip + itemPerPage),
      page,
      itemPerPage,
      totalItems: enrichedClients.length,
      totalPages: Math.ceil(enrichedClients.length / itemPerPage) || 1,
    },
  };
}
