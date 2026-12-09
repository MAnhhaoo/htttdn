import { AppLogger as Logger } from '../../config/logger.config';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '../../errors/http.error';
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

// Điều kiện lọc phạm vi sản phẩm công khai: sản phẩm của sàn hoặc của vendor đang hoạt động và đã được duyệt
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
};

// Service xử lý toàn bộ nghiệp vụ sản phẩm (CRUD, tìm kiếm catalog, bán chạy, tồn kho và yêu thích)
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

  // Tạo sản phẩm mới kèm danh sách màu sắc, ảnh và các phân loại kích thước/giá/tồn kho
  async createProduct(createProductDto: CreateProductDto, vendorId?: string) {
    // Tạo slug duy nhất từ tên sản phẩm và kiểm tra trùng lặp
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

    // Lưu sản phẩm cùng cây quan hệ màu sắc -> biến thể vào DB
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
    // Phát sự kiện realtime cập nhật sản phẩm
    this.realtime.emitProductUpdated(created.id, created.vendorId);
    // Trả về bản ghi sản phẩm vừa tạo kèm đầy đủ màu sắc, biến thể và danh mục
    return created;
  }

  // Lấy danh sách sản phẩm cho Admin quản trị (bao gồm cả active, inactive, draft)
  async getAdminProducts(query: GetVendorProductsPaginationDto) {
    const { category, status, ...rest } = query;
    return this.searchProducts(rest, {
      ...(status && status !== 'all' ? { status } : {}),
      ...(category ? { category: buildCategoryCondition(category) } : {}),
    });
  }

  // Lấy chi tiết một sản phẩm cho Admin (kể cả khi sản phẩm đang bị khóa/nháp hoặc danh mục bị khóa)
  async getAdminProductById(id: string) {
    const [product, soldMap] = await Promise.all([
      this.extended.findFirst({
        where: { id, deletedAt: null },
        include: PRODUCT_RELATIONS,
      }),
      this.getSoldQuantityMap([id]),
    ]);

    if (!product) {
      throw new NotFoundException('Sản phẩm không tồn tại');
    }

    return toCatalogProduct(product, soldMap.get(product.id) ?? 0);
  }

  // Lấy danh sách sản phẩm công khai đang bán có phân trang, hỗ trợ lọc danh mục/vendor/giá/khuyến mãi
  async getProducts(query: GetProductsPaginationDto) {
    const { category, vendorId, ...rest } = query;

    // Trả về danh sách sản phẩm phân trang đã định dạng cho storefront
    return this.searchProducts(rest, {
      status: ProductStatus.active,
      ...ACTIVE_PUBLIC_VENDOR_SCOPE,
      ...(vendorId ? { vendorId } : {}),
      category: buildCategoryCondition(category),
    });
  }

  // Lấy danh sách sản phẩm bán chạy nhất dựa trên tổng số lượng bán ra từ các đơn không bị hủy
  async getBestSellingProducts(limit = 4) {
    // Giới hạn số lượng trả về trong khoảng 1..50 để tránh truy vấn quá lớn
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

    // Giữ nguyên thứ tự bán chạy giảm dần theo kết quả SQL ở trên
    const productMap = new Map(products.map((p) => [p.id, p]));
    const result: CatalogProduct[] = [];
    for (const id of sortedProductIds) {
      if (result.length >= safeLimit) break;
      const p = productMap.get(id);
      if (p) {
        result.push(toCatalogProduct(p, productQuantityMap.get(id) || 0));
      }
    }

    // Nếu số sản phẩm đã có đơn chưa đủ limit thì bù thêm bằng các sản phẩm mới nhất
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

    // Trả về mảng sản phẩm bán chạy đã gắn thêm số lượng đã bán (soldQuantity)
    return result;
  }

  // Lấy danh sách sản phẩm công khai thuộc một danh mục cụ thể theo slug
  async getProductsByCategory(
    categorySlug: string,
    query: GetProductsPaginationDto,
  ) {
    const { vendorId, ...rest } = query;
    // Trả về danh sách sản phẩm phân trang thuộc danh mục tương ứng
    return this.searchProducts(rest, {
      status: ProductStatus.active,
      ...ACTIVE_PUBLIC_VENDOR_SCOPE,
      ...(vendorId ? { vendorId } : {}),
      category: { slug: categorySlug, deletedAt: null },
    });
  }

  // Lấy danh sách sản phẩm thuộc quyền quản lý của một vendor (hỗ trợ lọc trạng thái và danh mục)
  async getVendorProducts(
    { status, category, ...query }: GetVendorProductsPaginationDto,
    vendorId: string,
  ) {
    // Trả về danh sách sản phẩm phân trang của riêng vendor đó
    return this.searchProducts(query, {
      vendorId,
      ...(status && status !== 'all' ? { status } : {}),
      ...(category ? { category: buildCategoryCondition(category) } : {}),
    });
  }

  // Điều chỉnh tồn kho (nhập/xuất/cài đặt lại) cho một biến thể sản phẩm và ghi lịch sử kho
  adjustVariantStock(variantId: string, dto: AdjustStockDto, user: UserInfo) {
    // Trả về kết quả cập nhật tồn kho mới của biến thể cùng bản ghi lịch sử kho
    return adjustVariantStock(
      this.prismaService,
      this.realtime,
      variantId,
      dto,
      user,
    );
  }

  // Lấy lịch sử biến động tồn kho (nhập/xuất/bán/hoàn) của một sản phẩm
  getProductStockHistory(productId: string, user: UserInfo) {
    // Trả về danh sách log thay đổi tồn kho của sản phẩm
    return getProductStockHistory(this.prismaService, productId, user);
  }

  // Lấy thông tin chi tiết một sản phẩm công khai theo id kèm số lượng đã bán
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

    // Ẩn sản phẩm nếu không tồn tại hoặc vendor chủ sở hữu đang bị khóa/chưa duyệt
    if (!product || isVendorBlockedOnProduct(product.vendor)) {
      throw new NotFoundException('Sản phẩm không tồn tại');
    }

    // Trả về dữ liệu chi tiết sản phẩm đã chuẩn hóa kèm tổng số lượng đã bán
    return toCatalogProduct(product, soldMap.get(product.id) ?? 0);
  }

  // Thêm một sản phẩm vào danh sách yêu thích của khách hàng
  addFavorite(productId: string, clientId: string) {
    // Trả về kết quả lưu yêu thích của khách hàng
    return addProductFavorite(this.prismaService, productId, clientId);
  }

  // Xóa một sản phẩm khỏi danh sách yêu thích của khách hàng
  removeFavorite(productId: string, clientId: string) {
    // Trả về kết quả hủy yêu thích sản phẩm
    return removeProductFavorite(this.prismaService, productId, clientId);
  }

  // Kiểm tra trạng thái khách hàng đã thích sản phẩm hay chưa và tổng lượt thích
  favoriteStatus(productId: string, clientId: string) {
    // Trả về object chứa trạng thái đã thích (isFavorited) và tổng lượt yêu thích
    return getProductFavoriteStatus(this.prismaService, productId, clientId);
  }

  // Lấy toàn bộ danh sách sản phẩm yêu thích của khách hàng kèm số lượng đã bán
  listFavorites(clientId: string) {
    // Trả về mảng các sản phẩm yêu thích đã định dạng cho trang storefront
    return listClientFavorites(this.prismaService, clientId, (ids) =>
      this.getSoldQuantityMap(ids),
    );
  }

  // Cập nhật thông tin sản phẩm và đồng bộ danh sách màu sắc/biến thể trong một transaction
  async updateProduct(
    id: string,
    data: UpdateProductDto,
    vendorId?: string,
    isAdmin = false,
  ) {
    // Kiểm tra sản phẩm tồn tại và đúng quyền quản lý (admin hoặc vendor sở hữu)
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

      // Nếu payload có danh sách màu mới thì đồng bộ thêm/sửa/xóa các màu và biến thể
      if (data.colors && Array.isArray(data.colors)) {
        await syncProductColors(tx, id, data.colors);
      }

      return product;
    });

    this.realtime.emitProductUpdated(updated.id, updated.vendorId);
    // Trả về bản ghi sản phẩm sau khi đã cập nhật
    return updated;
  }

  // Xóa mềm sản phẩm (đổi sang inactive, gắn deletedAt và đổi slug để tránh đụng slug khi tạo lại)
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
    // Trả về bản ghi sản phẩm vừa bị đánh dấu xóa mềm
    return deleted;
  }

  // Hàm nội bộ tìm kiếm & dựng bộ lọc tổng hợp (từ khóa, giá, tồn kho, khuyến mãi, sắp xếp) và phân trang sản phẩm
  private async searchProducts(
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
    // Tìm kiếm HOẶC bằng dấu phẩy "," (VD: "laptop, đồng hồ" -> khớp sản phẩm chứa "laptop" HOẶC "đồng hồ")
    const searchCondition =
      this.queryUtil.createOrSearchCondition<Prisma.ProductWhereInput>(
        keyword,
        (term) => ({
          OR: [
            { name: { contains: term, mode: 'insensitive' } },
            { slug: { contains: term, mode: 'insensitive' } },
            { description: { contains: term, mode: 'insensitive' } },
            {
              category: { is: { name: { contains: term, mode: 'insensitive' } } },
            },
            {
              vendor: {
                is: { storeName: { contains: term, mode: 'insensitive' } },
              },
            },
            {
              colors: {
                some: {
                  deletedAt: null,
                  color: { contains: term, mode: 'insensitive' },
                },
              },
            },
          ],
        }),
      );
    const variantCondition = buildVariantFilterCondition(
      minPrice,
      maxPrice,
      inStockOnly,
    );
    const now = new Date();
    // Nếu bật lọc đang giảm giá thì chỉ lấy sản phẩm thuộc chiến dịch khuyến mãi đang chạy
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

    // Tính gộp số lượng đã bán cho các sản phẩm trong trang hiện tại và sắp xếp theo sortBy
    const soldMap = await this.getSoldQuantityMap(list.map((p) => p.id));
    const mapped = sortCatalogProducts(
      list.map((product) =>
        toCatalogProduct(product, soldMap.get(product.id) ?? 0),
      ),
      sortBy,
    );

    // Trả về đối tượng phân trang gồm danh sách sản phẩm chuẩn hóa và metadata trang
    return formatPaginatedList(mapped, totalItems, {
      page: normalized.page,
      itemPerPage: normalized.itemPerPage,
    });
  }

  // Tính tổng số lượng đã bán cho một danh sách productId bằng một truy vấn SQL gộp duy nhất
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
      // Trả về Map rỗng nếu không có ID hợp lệ hoặc đang chạy với mock DB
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

      // Trả về Map ánh xạ từ productId sang tổng số lượng sản phẩm đã bán
      return new Map(
        rows.map((row) => [row.productId, Number(row.soldQuantity) || 0]),
      );
    } catch (error) {
      this.logger.warn(
        `Không thể tính soldQuantity qua truy vấn gộp: ${(error as Error).message}`,
      );
      // Trả về Map rỗng nếu truy vấn thống kê gặp lỗi để không làm hỏng trang sản phẩm
      return new Map();
    }
  }

  // Kiểm tra người dùng hiện tại (admin hoặc vendor sở hữu) có quyền chỉnh sửa/xóa sản phẩm hay không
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
    // Trả về thông tin tối thiểu (id, slug) của sản phẩm đã xác thực quyền quản lý
    return product;
  }
}
