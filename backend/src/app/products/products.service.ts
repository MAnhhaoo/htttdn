import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ProductStatus } from '@prisma/client';
import { PrismaService } from 'src/common/prisma/prisma.service';
import { PrismaBaseService } from 'src/common/service/prisma-base.service';
import {
  PaginationUtilService,
  formatPaginatedList,
  normalizePagination,
} from 'src/common/utils/paginaton-util/pagintion-util.service';
import {
  MAX_IMAGES_PER_COLOR,
  normalizeProductColorImages,
} from 'src/common/utils/product-image/product-image.util';
import { QueryUtilService } from 'src/common/utils/query-util/query-util.service';
import { StringUtilService } from 'src/common/utils/string-util/string-util.service';
import { RealtimeService } from '../realtime/realtime.service';
import { CreateProductDto } from './dto/create-product.dto';
import {
  GetProductsPaginationDto,
  GetVendorProductsPaginationDto,
} from './dto/get-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import {
  type CatalogProduct,
  PRODUCT_RELATIONS,
  type ProductQueryFilter,
  UUID_PATTERN,
  buildCategoryCondition,
  isVendorBlockedOnProduct,
  syncProductColors,
  toCatalogProduct,
} from './products-sync.helper';

@Injectable()
export class ProductService extends PrismaBaseService<'product'> {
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
      WHERE o.status <> 'cancelled'
        AND p."deletedAt" IS NULL
        AND p.status = 'active'
        AND c."deletedAt" IS NULL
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

    if (result.length < limit) {
      const remainingCount = limit - result.length;
      const existingIds = result.map((r) => r.id);
      const fillerProducts = await this.extended.findMany({
        where: {
          id: { notIn: existingIds },
          deletedAt: null,
          status: ProductStatus.active,
          category: { deletedAt: null },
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
      ...(vendorId ? { vendorId } : {}),
      category: { slug: categorySlug, deletedAt: null },
    });
  }

  async getVendorProducts(
    { status, ...query }: GetVendorProductsPaginationDto,
    vendorId: string,
  ) {
    return this.findProducts(query, {
      vendorId,
      ...(status && status !== 'all' ? { status } : {}),
    });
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

  async addFavorite(productId: string, clientId: string) {
    const exists = await this.extended.findFirst({
      where: {
        id: productId,
        deletedAt: null,
        status: ProductStatus.active,
        category: { deletedAt: null },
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
      },
      select: { id: true },
    });
    if (!exists) {
      throw new NotFoundException('Sản phẩm không tồn tại');
    }
    const favorite = await this.prismaService.extended.productFavorite.upsert({
      where: { clientId_productId: { clientId, productId } },
      create: { clientId, productId },
      update: { deletedAt: null },
      include: { product: { include: PRODUCT_RELATIONS } },
    });
    return { ...favorite, favorited: true };
  }

  async removeFavorite(productId: string, clientId: string) {
    await this.prismaService.extended.productFavorite.updateMany({
      where: { clientId, productId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    return { productId, favorited: false };
  }

  async favoriteStatus(productId: string, clientId: string) {
    const favorite =
      await this.prismaService.extended.productFavorite.findFirst({
        where: { clientId, productId, deletedAt: null },
        select: { id: true },
      });
    return { productId, favorited: Boolean(favorite) };
  }

  async listFavorites(clientId: string) {
    const favorites =
      await this.prismaService.extended.productFavorite.findMany({
        where: {
          clientId,
          deletedAt: null,
          product: {
            deletedAt: null,
            status: ProductStatus.active,
            category: { deletedAt: null },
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
          },
        },
        include: { product: { include: PRODUCT_RELATIONS } },
        orderBy: { createdAt: 'desc' },
      });
    const soldMap = await this.getSoldQuantityMap(
      favorites.map((favorite) => favorite.product.id),
    );
    return favorites.map((favorite) => ({
      id: favorite.id,
      createdAt: favorite.createdAt,
      product: toCatalogProduct(
        favorite.product,
        soldMap.get(favorite.product.id) ?? 0,
      ),
    }));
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
    }: ProductQueryFilter,
    scope: Prisma.ProductWhereInput,
  ) {
    const keyword = search || q;
    const searchCondition = this.queryUtil.createStringSearchCondition(
      keyword,
      ['name', 'slug', 'description'],
    ) as Prisma.ProductWhereInput;

    const hasMinPrice =
      minPrice !== undefined && minPrice !== null && !isNaN(Number(minPrice));
    const hasMaxPrice =
      maxPrice !== undefined && maxPrice !== null && !isNaN(Number(maxPrice));

    const priceCondition: Prisma.ProductColorListRelationFilter = {
      some: {
        deletedAt: null,
        variants: {
          some: {
            deletedAt: null,
            ...(hasMinPrice ? { price: { gte: Number(minPrice) } } : {}),
            ...(hasMaxPrice ? { price: { lte: Number(maxPrice) } } : {}),
          },
        },
      },
    };

    const where: Prisma.ProductWhereInput = {
      deletedAt: null,
      ...scope,
      ...searchCondition,
      ...(createdAfter ? { createdAt: { gte: new Date(createdAfter) } } : {}),
      ...(hasMinPrice || hasMaxPrice ? { colors: priceCondition } : {}),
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

    return formatPaginatedList(
      list.map((product) =>
        toCatalogProduct(product, soldMap.get(product.id) ?? 0),
      ),
      totalItems,
      { page: normalized.page, itemPerPage: normalized.itemPerPage },
    );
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
    if (!isAdmin) {
      const owned = await this.extended.findFirst({
        where: { id, vendorId: vendorId!, deletedAt: null },
        select: { id: true, slug: true },
      });
      if (!owned) {
        throw new NotFoundException('Sản phẩm không tồn tại');
      }
      return owned;
    }

    const product = await this.extended.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, slug: true },
    });
    if (!product) {
      throw new NotFoundException('Sản phẩm không tồn tại');
    }
    return product;
  }
}
