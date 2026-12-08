import { ConflictException, NotFoundException } from '../../errors/http.error';
import { Prisma } from '@prisma/client';
import {
  MAX_IMAGES_PER_COLOR,
  normalizeProductColorImages,
} from '../../utils/product-image.util';
import type { UpdateProductDto } from '../../validators/product.validator';

export const PRODUCT_RELATIONS = {
  category: {
    select: { id: true, name: true, slug: true },
  },
  vendor: {
    select: {
      id: true,
      storeName: true,
      fullName: true,
      avatarUrl: true,
      address: true,
      status: true,
      approvalStatus: true,
      deletedAt: true,
      createdAt: true,
    },
  },
  colors: {
    where: { deletedAt: null },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: {
      variants: {
        where: { deletedAt: null },
        orderBy: [{ price: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      },
    },
  },
} satisfies Prisma.ProductInclude;

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ProductWithRelations = Prisma.ProductGetPayload<{
  include: typeof PRODUCT_RELATIONS;
}>;

export interface ProductQueryFilter {
  page?: number;
  itemPerPage?: number;
  search?: string;
  q?: string;
  createdAfter?: string;
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
  onSaleOnly?: boolean;
  sortBy?: 'newest' | 'price_asc' | 'price_desc' | 'best_selling';
}

export function buildVariantFilterCondition(
  minPrice?: number,
  maxPrice?: number,
  inStockOnly?: boolean,
): Prisma.ProductColorListRelationFilter | undefined {
  const hasMinPrice =
    minPrice !== undefined && minPrice !== null && !isNaN(Number(minPrice));
  const hasMaxPrice =
    maxPrice !== undefined && maxPrice !== null && !isNaN(Number(maxPrice));
  if (!hasMinPrice && !hasMaxPrice && !inStockOnly) return undefined;

  return {
    some: {
      deletedAt: null,
      variants: {
        some: {
          deletedAt: null,
          ...(hasMinPrice ? { price: { gte: Number(minPrice) } } : {}),
          ...(hasMaxPrice ? { price: { lte: Number(maxPrice) } } : {}),
          ...(inStockOnly ? { stock: { gt: 0 } } : {}),
        },
      },
    },
  };
}

export function sortCatalogProducts<
  T extends { minPrice: string | null; soldQuantity: number },
>(items: T[], sortBy?: ProductQueryFilter['sortBy']): T[] {
  if (!sortBy || sortBy === 'newest') return items;
  return [...items].sort((a, b) => {
    if (sortBy === 'price_asc') {
      return Number(a.minPrice ?? 0) - Number(b.minPrice ?? 0);
    }
    if (sortBy === 'price_desc') {
      return Number(b.minPrice ?? 0) - Number(a.minPrice ?? 0);
    }
    if (sortBy === 'best_selling') {
      return (b.soldQuantity ?? 0) - (a.soldQuantity ?? 0);
    }
    return 0;
  });
}

export function buildCategoryCondition(
  category?: string,
): Prisma.CategoryWhereInput {
  if (!category || category === 'all') {
    return { deletedAt: null };
  }

  return {
    OR: [
      { slug: category },
      ...(UUID_PATTERN.test(category) ? [{ id: category }] : []),
    ],
    deletedAt: null,
  };
}

export function toCatalogProduct(
  product: ProductWithRelations,
  soldQuantity = 0,
) {
  const variants = product.colors.flatMap((color) => color.variants);
  let minPrice: Prisma.Decimal | null = null;
  let maxPrice: Prisma.Decimal | null = null;

  for (const variant of variants) {
    if (minPrice === null || variant.price.lessThan(minPrice)) {
      minPrice = variant.price;
    }
    if (maxPrice === null || variant.price.greaterThan(maxPrice)) {
      maxPrice = variant.price;
    }
  }

  return {
    ...product,
    thumbnail:
      product.colors.find((color) => color.imageUrls.length > 0)
        ?.imageUrls[0] ?? null,
    minPrice: minPrice?.toString() ?? null,
    maxPrice: maxPrice?.toString() ?? null,
    totalStock: variants.reduce((total, variant) => total + variant.stock, 0),
    soldQuantity,
  };
}

export type CatalogProduct = ReturnType<typeof toCatalogProduct>;

export function isVendorBlockedOnProduct(
  vendor: ProductWithRelations['vendor'] | null | undefined,
): boolean {
  if (!vendor) return false;
  const record = vendor as {
    status?: string;
    approvalStatus?: string;
    deletedAt?: Date | null;
  };
  return Boolean(
    (record.status && record.status !== 'active') ||
    (record.approvalStatus && record.approvalStatus !== 'approved') ||
    record.deletedAt,
  );
}

type CachedVariant = {
  id: string;
  size: string;
  deletedAt: Date | null;
};

type CachedColor = {
  id: string;
  color: string;
  deletedAt: Date | null;
  variantsById: Map<string, CachedVariant>;
  variantsBySize: Map<string, CachedVariant>;
};

async function syncProductVariant(
  tx: Prisma.TransactionClient,
  colorCache: CachedColor,
  variant: { id?: string; size: string; price: number; stock?: number },
  keptVariantIds: Set<string>,
  incomingVariantIds: Set<string>,
) {
  const productColorId = colorCache.id;
  const stock = variant.stock ?? 0;

  if (variant.id && !variant.id.startsWith('temp-')) {
    const owned = colorCache.variantsById.get(variant.id);
    if (!owned) {
      throw new NotFoundException(
        'Biến thể sản phẩm không tồn tại trong màu này',
      );
    }

    await tx.productVariant.update({
      where: { id: owned.id },
      data: {
        size: variant.size,
        price: variant.price,
        stock,
        ...(owned.deletedAt ? { deletedAt: null } : {}),
      },
    });
    owned.deletedAt = null;
    if (owned.size !== variant.size) {
      colorCache.variantsBySize.delete(owned.size);
      owned.size = variant.size;
      colorCache.variantsBySize.set(owned.size, owned);
    }
    keptVariantIds.add(owned.id);
    return;
  }

  let existing = colorCache.variantsBySize.get(variant.size);
  if (!existing && typeof tx.productVariant.findUnique === 'function') {
    const foundDeleted = await tx.productVariant.findUnique({
      where: {
        productColorId_size: { productColorId, size: variant.size },
      },
    });
    if (foundDeleted) {
      const cached: CachedVariant = {
        id: foundDeleted.id,
        size: foundDeleted.size,
        deletedAt: foundDeleted.deletedAt ?? null,
      };
      colorCache.variantsById.set(cached.id, cached);
      colorCache.variantsBySize.set(cached.size, cached);
      existing = cached;
    }
  }

  if (
    existing &&
    !existing.deletedAt &&
    (keptVariantIds.has(existing.id) || incomingVariantIds.has(existing.id))
  ) {
    throw new ConflictException(
      `Size "${variant.size}" đã tồn tại trong màu này`,
    );
  }

  if (existing) {
    await tx.productVariant.update({
      where: { id: existing.id },
      data: { deletedAt: null, price: variant.price, stock },
    });
    existing.deletedAt = null;
    keptVariantIds.add(existing.id);
    return;
  }

  const created = await tx.productVariant.create({
    data: { productColorId, size: variant.size, price: variant.price, stock },
  });
  if (created?.id) {
    const cached: CachedVariant = {
      id: created.id,
      size: variant.size,
      deletedAt: null,
    };
    colorCache.variantsById.set(created.id, cached);
    colorCache.variantsBySize.set(variant.size, cached);
    keptVariantIds.add(created.id);
  }
}

export async function syncProductColors(
  tx: Prisma.TransactionClient,
  productId: string,
  colors: NonNullable<UpdateProductDto['colors']>,
) {
  const preparedColors = colors.map((color) => ({
    ...color,
    normalizedImages: normalizeProductColorImages(
      color.imageUrls,
      MAX_IMAGES_PER_COLOR,
    ),
  }));

  const existingColors = await tx.productColor.findMany({
    where: { productId },
    include: { variants: true },
  });

  const colorById = new Map<string, CachedColor>();
  const colorByName = new Map<string, CachedColor>();

  const registerRawColor = (rawColor: {
    id: string;
    color: string;
    deletedAt?: Date | null;
    variants?: Array<{ id: string; size: string; deletedAt?: Date | null }>;
  }): CachedColor => {
    const variantsById = new Map<string, CachedVariant>();
    const variantsBySize = new Map<string, CachedVariant>();
    for (const v of rawColor.variants ?? []) {
      const cachedV: CachedVariant = {
        id: v.id,
        size: v.size,
        deletedAt: v.deletedAt ?? null,
      };
      variantsById.set(v.id, cachedV);
      variantsBySize.set(v.size, cachedV);
    }
    const cachedColor: CachedColor = {
      id: rawColor.id,
      color: rawColor.color,
      deletedAt: rawColor.deletedAt ?? null,
      variantsById,
      variantsBySize,
    };
    colorById.set(rawColor.id, cachedColor);
    colorByName.set(rawColor.color, cachedColor);
    return cachedColor;
  };

  for (const rawColor of existingColors) {
    registerRawColor(rawColor);
  }

  const keptColorIds = new Set<string>();
  const incomingColorIds = new Set(
    preparedColors
      .filter((c) => c.id && !c.id.startsWith('temp-'))
      .map((c) => c.id!),
  );

  for (const color of preparedColors) {
    const imageUrls = color.normalizedImages;
    let targetColor: CachedColor;

    if (color.id && !color.id.startsWith('temp-')) {
      const owned = colorById.get(color.id);
      if (!owned) {
        throw new NotFoundException(
          'Màu sản phẩm không tồn tại trong sản phẩm này',
        );
      }

      await tx.productColor.update({
        where: { id: owned.id },
        data: {
          color: color.color,
          imageUrls,
          ...(owned.deletedAt ? { deletedAt: null } : {}),
        },
      });
      owned.deletedAt = null;
      if (owned.color !== color.color) {
        colorByName.delete(owned.color);
        owned.color = color.color;
        colorByName.set(owned.color, owned);
      }
      keptColorIds.add(owned.id);
      targetColor = owned;
    } else {
      let existing = colorByName.get(color.color);
      if (!existing && typeof tx.productColor.findUnique === 'function') {
        const foundDeleted = await tx.productColor.findUnique({
          where: { productId_color: { productId, color: color.color } },
          include: { variants: true },
        });
        if (foundDeleted) {
          existing = registerRawColor(foundDeleted);
        }
      }

      if (
        existing &&
        !existing.deletedAt &&
        (keptColorIds.has(existing.id) || incomingColorIds.has(existing.id))
      ) {
        throw new ConflictException(
          `Màu "${color.color}" đã tồn tại trong sản phẩm`,
        );
      }

      if (existing) {
        await tx.productColor.update({
          where: { id: existing.id },
          data: { deletedAt: null, imageUrls },
        });
        existing.deletedAt = null;
        keptColorIds.add(existing.id);
        targetColor = existing;
      } else {
        const saved = await tx.productColor.create({
          data: { productId, color: color.color, imageUrls },
        });
        const createdCached: CachedColor = {
          id: saved.id,
          color: color.color,
          deletedAt: null,
          variantsById: new Map(),
          variantsBySize: new Map(),
        };
        colorById.set(saved.id, createdCached);
        colorByName.set(color.color, createdCached);
        if (saved.id) {
          keptColorIds.add(saved.id);
        }
        targetColor = createdCached;
      }
    }

    const keptVariantIds = new Set<string>();
    const incomingVariantIds = new Set(
      (color.variants ?? [])
        .filter((v) => v.id && !v.id.startsWith('temp-'))
        .map((v) => v.id!),
    );

    for (const variant of color.variants ?? []) {
      await syncProductVariant(
        tx,
        targetColor,
        variant,
        keptVariantIds,
        incomingVariantIds,
      );
    }

    const removedVariantIds = Array.from(targetColor.variantsById.values())
      .filter((v) => !v.deletedAt && !keptVariantIds.has(v.id))
      .map((v) => v.id);
    if (removedVariantIds.length > 0) {
      const now = new Date();
      await tx.productVariant.updateMany({
        where: { id: { in: removedVariantIds } },
        data: { deletedAt: now },
      });
      for (const vid of removedVariantIds) {
        const cached = targetColor.variantsById.get(vid);
        if (cached) cached.deletedAt = now;
      }
    }
  }

  const removedColorIds = existingColors
    .filter((c) => !c.deletedAt && !keptColorIds.has(c.id))
    .map((c) => c.id);
  if (removedColorIds.length > 0) {
    const now = new Date();
    await tx.productVariant.updateMany({
      where: { productColorId: { in: removedColorIds }, deletedAt: null },
      data: { deletedAt: now },
    });
    await tx.productColor.updateMany({
      where: { id: { in: removedColorIds } },
      data: { deletedAt: now },
    });
  }
}
