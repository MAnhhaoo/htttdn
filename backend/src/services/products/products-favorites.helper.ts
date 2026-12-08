import { NotFoundException } from '../../errors/http.error';
import { ProductStatus } from '@prisma/client';
import type { PrismaService } from '../../config/database.config';
import { PRODUCT_RELATIONS, toCatalogProduct } from './products-sync.helper';

const ACTIVE_FAVORITE_PRODUCT_WHERE = {
  deletedAt: null,
  status: ProductStatus.active,
  category: { deletedAt: null },
  OR: [
    { vendorId: null },
    {
      vendor: {
        deletedAt: null,
        status: 'active' as const,
        approvalStatus: 'approved' as const,
      },
    },
  ],
};

export async function addProductFavorite(
  prisma: PrismaService,
  productId: string,
  clientId: string,
) {
  const exists = await prisma.extended.product.findFirst({
    where: { id: productId, ...ACTIVE_FAVORITE_PRODUCT_WHERE },
    select: { id: true },
  });
  if (!exists) {
    throw new NotFoundException('Sản phẩm không tồn tại');
  }
  const favorite = await prisma.extended.productFavorite.upsert({
    where: { clientId_productId: { clientId, productId } },
    create: { clientId, productId },
    update: { deletedAt: null },
    include: { product: { include: PRODUCT_RELATIONS } },
  });
  return { ...favorite, favorited: true };
}

export async function removeProductFavorite(
  prisma: PrismaService,
  productId: string,
  clientId: string,
) {
  await prisma.extended.productFavorite.updateMany({
    where: { clientId, productId, deletedAt: null },
    data: { deletedAt: new Date() },
  });
  return { productId, favorited: false };
}

export async function getProductFavoriteStatus(
  prisma: PrismaService,
  productId: string,
  clientId: string,
) {
  const favorite = await prisma.extended.productFavorite.findFirst({
    where: { clientId, productId, deletedAt: null },
    select: { id: true },
  });
  return { productId, favorited: Boolean(favorite) };
}

export async function listClientFavorites(
  prisma: PrismaService,
  clientId: string,
  getSoldMap: (productIds: string[]) => Promise<Map<string, number>>,
) {
  const favorites = await prisma.extended.productFavorite.findMany({
    where: {
      clientId,
      deletedAt: null,
      product: ACTIVE_FAVORITE_PRODUCT_WHERE,
    },
    include: { product: { include: PRODUCT_RELATIONS } },
    orderBy: { createdAt: 'desc' },
  });
  const soldMap = await getSoldMap(favorites.map((f) => f.product.id));
  return favorites.map((favorite) => ({
    id: favorite.id,
    createdAt: favorite.createdAt,
    product: toCatalogProduct(
      favorite.product,
      soldMap.get(favorite.product.id) ?? 0,
    ),
  }));
}
