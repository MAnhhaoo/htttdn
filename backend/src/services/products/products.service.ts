import { AppLogger as Logger } from '../../config/logger.config';
import { BadRequestException, ConflictException, NotFoundException } from '../../errors/http.error';
import { Prisma, ProductStatus, PromotionStatus } from '@prisma/client';
import type { UserInfo } from '../../types/auth.types';
import { PrismaService } from '../../config/database.config';
import { PrismaBaseService } from '../../models/base.model';
import {
  PaginationUtilService,
  formatPaginatedList,
  normalizePagination,
} from '../../utils/pagination.util';
import {
  MAX_IMAGES_PER_COLOR,
  normalizeProductColorImages,
} from '../../utils/product-image.util';
import { QueryUtilService } from '../../utils/query.util';
import { StringUtilService } from '../../utils/string.util';
import { RealtimeService } from '../../realtime/realtime.service';
import { AdjustStockDto } from '../../validators/product.validator';
import { CreateProductDto } from '../../validators/product.validator';
import {
  GetProductsPaginationDto,
  GetVendorProductsPaginationDto,
} from '../../validators/product.validator';
import { UpdateProductDto } from '../../validators/product.validator';
import {
  addProductFavorite,
  getProductFavoriteStatus,
  listClientFavorites,
  removeProductFavorite,
} from './products-favorites.helper';
import {
  adjustVariantStock,
  getProductStockHistory,
} from './products-stock.helper';
import {
  type CatalogProduct,
  PRODUCT_RELATIONS,
  type ProductQueryFilter,
  UUID_PATTERN,
  buildCategoryCondition,
  buildVariantFilterCondition,
  isVendorBlockedOnProduct,
  sortCatalogProducts,
  syncProductColors,
  toCatalogProduct,
} from './products-sync.helper';

const ACTIVE_PUBLIC_VENDOR_SCOPE: Prisma.ProductWhereInput = {
  OR: [
    { vendorId: null },
    {
      vendor: {
        deletedAt: null,
        status: 'active',
        approvalStatus: 'approved',
      },
    },
  ],
};export class ProductService extends PrismaBaseService<'product'> {
  private readonly logger = new Logger(ProductService.name);

  constructor(
    prismaService: PrismaService,
    private readonly paginationUtilService: PaginationUtilService,
    private readonly queryUtil: QueryUtilService,
    private readonly stringUtilService: StringUtilService,
    private readonly realtime: RealtimeService,
  ) {
    super(prismaService, 'product');
  }

  async createProduct(createProductDto: CreateProductDto, vendorId?: string) {
    const slug = this.stringUtilService.toSlug(createProductDto.name);

    const existingProduct = await this.extended.findUnique({ where: { slug } });
    if (existingProduct) {
      throw new ConflictException(
        `Sản phẩm "${createProductDto.name}" đã tồn tại`,
      );
    }

    const categoryConnect =
      createProductDto.category ??
      (createProductDto.categoryId
        ? { connect: { id: createProductDto.categoryId } }
        : undefined);

    if (!categoryConnect) {
      throw new BadRequestException('Vui lòng chọn danh mục sản phẩm');
    }

    const hasColors =
      createProductDto.colors && createProductDto.colors.length > 0;

    const created = await this.extended.create({
      data: {
        name: createProductDto.name,
        description: createProductDto.description,
        status: createProductDto.status,
        category: categoryConnect,
        ...(vendorId && { vendor: { connect: { id: vendorId } } }),
        slug,
        ...(hasColors && {
          colors: {
            create: createProductDto.colors!.map((c) => ({
              color: c.color,
              imageUrls: normalizeProductColorImages(
                c.imageUrls,
                MAX_IMAGES_PER_COLOR,
              ),
              variants: {
                create: (c.variants || []).map((v) => ({
                  size: v.size,
                  price: v.price,
                  stock: v.stock ?? 0,
                })),
              },
            })),
          },
        }),
      },
      include: PRODUCT_RELATIONS,
    });
    this.realtime.emitProductUpdated(created.id, created.vendorId);
    return created;
  }

  async getProducts(query: GetProductsPaginationDto) {
    const { category, vendorId, ...rest } = query;

    return this.findProducts(rest, {
      status: ProductStatus.active,
      ...ACTIVE_PUBLIC_VENDOR_SCOPE,
      ...(vendorId ? { vendorId } : {}),
      category: buildCategoryCondition(category),
    });
  }

  async getBestSellingProducts(limit = 4) {
    const safeLimit = Math.max(1, Math.min(Number(limit) || 4, 50));
    const topProducts = await this.prismaService.extended.$queryRaw<
      Array<{ productId: string; soldQty: number }>
    >(Prisma.sql`
      SELECT
        color."productId" AS "productId",
        COALESCE(SUM(od.quantity), 0)::int AS "soldQty"
      FROM "OrderDetail" od
      JOIN "Order" o ON o.id = od."orderId"
      JOIN "ProductVariant" variant ON variant.id = od."productVariantId"
      JOIN "ProductColor" color ON color.id = variant."productColorId"
      JOIN "Product" p ON p.id = color."productId"
      JOIN "Category" c ON c.id = p."categoryId"
      LEFT JOIN "Vendor" v ON v.id = p."vendorId"
      WHERE o.status <> 'cancelled'
        AND p."deletedAt" IS NULL
        AND p.status = 'active'
        AND c."deletedAt" IS NULL
        AND (p."vendorId" IS NULL OR (v."deletedAt" IS NULL AND v.status = 'active' AND v."approvalStatus" = 'approved'))
      GROUP BY color."productId"
      ORDER BY "soldQty" DESC
      LIMIT ${safeLimit}
    `);

    const productQuantityMap = new Map<string, number>(
      topProducts.map((row) => [row.productId, Number(row.soldQty) || 0]),
    );
    const sortedProductIds = topProducts.map((row) => row.productId);

    const products = sortedProductIds.length
      ? await this.extended.findMany({
          where: {
            id: { in: sortedProductIds },
            deletedAt: null,
            status: ProductStatus.active,
            category: { deletedAt: null },
          },
          include: PRODUCT_RELATIONS,
        })
      : [];

    const productMap = new Map(products.map((p) => [p.id, p]));
    const result: CatalogProduct[] = [];
    for (const id of sortedProductIds) {
      if (result.length >= safeLimit) break;
      const p = productMap.get(id);
      if (p) {
        result.push(toCatalogProduct(p, productQuantityMap.get(id) || 0));
      }
    }

    if (result.length < safeLimit) {
      const remainingCount = safeLimit - result.length;
      const existingIds = result.map((r) => r.id);
      const fillerProducts = await this.extended.findMany({
        where: {
          id: { notIn: existingIds },
          deletedAt: null,
          status: ProductStatus.active,
          category: { deletedAt: null },
          ...ACTIVE_PUBLIC_VENDOR_SCOPE,
        },
        take: remainingCount,
        orderBy: { createdAt: 'desc' },
        include: PRODUCT_RELATIONS,
      });
      for (const p of fillerProducts) {
        result.push(toCatalogProduct(p, 0));
      }
    }

    return result;
  }

  async getProductsByCategory(
    categorySlug: string,
    query: GetProductsPaginationDto,
  ) {
    const { vendorId, ...rest } = query;
    return this.findProducts(rest, {
      status: ProductStatus.active,
      ...ACTIVE_PUBLIC_VENDOR_SCOPE,
      ...(vendorId ? { vendorId } : {}),
      category: { slug: categorySlug, deletedAt: null },
    });
  }

  async getVendorProducts(
    { status, category, ...query }: GetVendorProductsPaginationDto,
    vendorId: string,
  ) {
    return this.findProducts(query, {
      vendorId,
      ...(status && status !== 'all' ? { status } : {}),
      ...(category ? { category: buildCategoryCondition(category) } : {}),
    });
  }

  adjustVariantStock(variantId: string, dto: AdjustStockDto, user: UserInfo) {
    return adjustVariantStock(
      this.prismaService,
      this.realtime,
      variantId,
      dto,
      user,
    );
  }

  getProductStockHistory(productId: string, user: UserInfo) {
    return getProductStockHistory(this.prismaService, productId, user);
  }

  async getProductById(id: string) {
    const [product, soldMap] = await Promise.all([
      this.extended.findFirst({
        where: {
          id,
          deletedAt: null,
          status: ProductStatus.active,
          category: { deletedAt: null },
        },
        include: PRODUCT_RELATIONS,
      }),
      this.getSoldQuantityMap([id]),
    ]);

    if (!product || isVendorBlockedOnProduct(product.vendor)) {
      throw new NotFoundException('Sản phẩm không tồn tại');
    }

    return toCatalogProduct(product, soldMap.get(product.id) ?? 0);
  }

  addFavorite(productId: string, clientId: string) {
    return addProductFavorite(this.prismaService, productId, clientId);
  }

  removeFavorite(productId: string, clientId: string) {
    return removeProductFavorite(this.prismaService, productId, clientId);
  }

  favoriteStatus(productId: string, clientId: string) {
    return getProductFavoriteStatus(this.prismaService, productId, clientId);
  }

  listFavorites(clientId: string) {
    return listClientFavorites(this.prismaService, clientId, (ids) =>
      this.getSoldQuantityMap(ids),
    );
  }

  async updateProduct(
    id: string,
    data: UpdateProductDto,
    vendorId?: string,
    isAdmin = false,
  ) {
    await this.assertCanManage(id, vendorId, isAdmin);

    const categoryConnect =
      data.category ??
      (data.categoryId ? { connect: { id: data.categoryId } } : undefined);

    const updated = await this.prismaService.extendedTransaction(async (tx) => {
      const product = await tx.product.update({
        where: { id },
        data: {
          ...(data.name !== undefined && { name: data.name }),
          ...(data.description !== undefined && {
            description: data.description,
          }),
          ...(data.status !== undefined && { status: data.status }),
          ...(categoryConnect !== undefined && { category: categoryConnect }),
        },
      });

      if (data.colors && Array.isArray(data.colors)) {
        await syncProductColors(tx, id, data.colors);
      }

      return product;
    });

    this.realtime.emitProductUpdated(updated.id, updated.vendorId);
    return updated;
  }

  async deleteProduct(id: string, vendorId?: string, isAdmin = false) {
    const target = await this.assertCanManage(id, vendorId, isAdmin);
    const archivedSlug = target?.slug
      ? `${target.slug.replace(/-deleted-\d+$/, '').slice(0, 210)}-deleted-${Date.now()}`
      : undefined;

    const deleted = await this.prismaService.extended.product.update({
      where: { id },
      data: {
        status: ProductStatus.inactive,
        deletedAt: new Date(),
        ...(archivedSlug ? { slug: archivedSlug } : {}),
      },
    });
    this.realtime.emitProductUpdated(deleted.id, deleted.vendorId);
    return deleted;
  }

  private async findProducts(
    {
      page = 1,
      itemPerPage = 10,
      search,
      q,
      createdAfter,
      minPrice,
      maxPrice,
      inStockOnly,
      onSaleOnly,
      sortBy,
    }: ProductQueryFilter,
    scope: Prisma.ProductWhereInput,
  ) {
    const keyword = search || q;
    const searchCondition = this.queryUtil.createStringSearchCondition(
      keyword,
      ['name', 'slug', 'description'],
    ) as Prisma.ProductWhereInput;
    const variantCondition = buildVariantFilterCondition(
      minPrice,
      maxPrice,
      inStockOnly,
    );
    const now = new Date();
    const saleCondition: Prisma.ProductWhereInput = onSaleOnly
      ? {
          promotionDiscounts: {
            some: {
              deletedAt: null,
              campaign: {
                deletedAt: null,
                isActive: true,
                status: PromotionStatus.active,
                startDate: { lte: now },
                endDate: { gte: now },
              },
            },
          },
        }
      : {};

    const where: Prisma.ProductWhereInput = {
      deletedAt: null,
      ...scope,
      ...(Object.keys(searchCondition).length > 0
        ? { AND: [searchCondition] }
        : {}),
      ...saleCondition,
      ...(createdAfter ? { createdAt: { gte: new Date(createdAfter) } } : {}),
      ...(variantCondition ? { colors: variantCondition } : {}),
    };

    const normalized = normalizePagination({ page, itemPerPage });
    const [totalItems, list] = await Promise.all([
      this.extended.count({ where }),
      this.extended.findMany({
        where,
        skip: normalized.skip,
        take: normalized.itemPerPage,
        orderBy: { createdAt: 'desc' },
        include: PRODUCT_RELATIONS,
      }),
    ]);

    const soldMap = await this.getSoldQuantityMap(list.map((p) => p.id));
    const mapped = sortCatalogProducts(
      list.map((product) =>
        toCatalogProduct(product, soldMap.get(product.id) ?? 0),
      ),
      sortBy,
    );

    return formatPaginatedList(mapped, totalItems, {
      page: normalized.page,
      itemPerPage: normalized.itemPerPage,
    });
  }

  private async getSoldQuantityMap(
    productIds: string[],
  ): Promise<Map<string, number>> {
    const validIds = [
      ...new Set(productIds.filter((id) => UUID_PATTERN.test(id))),
    ];
    if (
      !validIds.length ||
      typeof this.prismaService?.extended?.$queryRaw !== 'function'
    ) {
      return new Map();
    }

    try {
      const rows = await this.prismaService.extended.$queryRaw<
        Array<{ productId: string; soldQuantity: bigint | number | string }>
      >(Prisma.sql`
        SELECT color."productId" AS "productId", COALESCE(SUM(od.quantity), 0) AS "soldQuantity"
        FROM "OrderDetail" AS od
        JOIN "Order" AS o ON o.id = od."orderId"
        JOIN "ProductVariant" AS variant ON variant.id = od."productVariantId"
        JOIN "ProductColor" AS color ON color.id = variant."productColorId"
        WHERE color."productId" IN (${Prisma.join(validIds.map((id) => Prisma.sql`${id}::uuid`))})
          AND o.status <> 'cancelled'::"OrderStatus"
        GROUP BY color."productId"
      `);

      return new Map(
        rows.map((row) => [row.productId, Number(row.soldQuantity) || 0]),
      );
    } catch (error) {
      this.logger.warn(
        `Không thể tính soldQuantity qua truy vấn gộp: ${(error as Error).message}`,
      );
      return new Map();
    }
  }

  private async assertCanManage(
    id: string,
    vendorId: string | undefined,
    isAdmin: boolean,
  ): Promise<{ id: string; slug?: string }> {
    const product = await this.extended.findFirst({
      where: {
        id,
        deletedAt: null,
        ...(isAdmin ? {} : { vendorId: vendorId! }),
      },
      select: { id: true, slug: true },
    });
    if (!product) {
      throw new NotFoundException('Sản phẩm không tồn tại');
    }
    return product;
  }
}
