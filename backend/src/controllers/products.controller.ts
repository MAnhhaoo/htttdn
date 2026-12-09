import * as fs from 'node:fs';
import type { Response } from 'express';
import { BadRequestException } from '../errors/http.error';
import { ProductService } from '../services/products/products.service';
import type { AppRequest } from '../types/auth.types';
import { assertValidImageMagicBytes } from '../utils/upload-image.util';
import type {
  AdjustStockDto,
  CreateProductDto,
  GetProductsPaginationDto,
  GetVendorProductsPaginationDto,
  UpdateProductDto,
} from '../validators/product.validator';

export class ProductsController {
  constructor(private readonly productService: ProductService) {}

  // Tải ảnh sản phẩm lên máy chủ, kiểm tra magic-bytes để chặn file giả mạo và dọn file rác nếu lỗi
  uploadProductImage = (req: AppRequest, res: Response) => {
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (files.length === 0) {
      throw new BadRequestException('Vui lòng chọn ít nhất một file ảnh');
    }
    try {
      // Kiểm tra chữ ký byte đầu file của từng ảnh để đảm bảo đúng định dạng JPEG/PNG/WEBP/GIF
      for (const file of files) {
        assertValidImageMagicBytes(file.path);
      }
    } catch (error) {
      // Nếu có bất kỳ file nào không hợp lệ thì xóa toàn bộ file vừa ghi xuống ổ đĩa
      for (const file of files) {
        try {
          if (file.path && fs.existsSync(file.path)) fs.unlinkSync(file.path);
        } catch {
          // ignore cleanup failure
        }
      }
      throw error;
    }
    const urls = files.map((file) => `/uploads/products/${file.filename}`);
    // Trả về mã 201 kèm danh sách đường dẫn ảnh vừa tải lên (urls và ảnh đại diện url)
    res.status(201).json({
      urls,
      url: urls[0],
    });
  };

  // Vendor tạo sản phẩm mới kèm các màu sắc và biến thể kích cỡ/giá/tồn kho
  createProduct = async (req: AppRequest, res: Response) => {
    const result = await this.productService.createProduct(
      req.body as CreateProductDto,
      req.user!.userID,
    );
    // Trả về mã 201 kèm thông tin sản phẩm vừa tạo
    res.status(201).json(result);
  };

  // Lấy danh sách toàn bộ sản phẩm cho Admin quản trị (kể cả đang khóa/nháp)
  getAdminProducts = async (req: AppRequest, res: Response) => {
    const result = await this.productService.getAdminProducts(
      req.validatedQuery as GetVendorProductsPaginationDto,
    );
    res.status(200).json(result);
  };

  // Lấy chi tiết sản phẩm cho Admin quản trị (kể cả đang khóa/nháp)
  getAdminProductById = async (req: AppRequest, res: Response) => {
    const result = await this.productService.getAdminProductById(
      String(req.params.id),
    );
    res.status(200).json(result);
  };

  // Lấy danh sách sản phẩm thuộc gian hàng của Vendor đang đăng nhập
  getVendorProducts = async (req: AppRequest, res: Response) => {
    const result = await this.productService.getVendorProducts(
      req.validatedQuery as GetVendorProductsPaginationDto,
      req.user!.userID,
    );
    // Trả về mã 200 kèm danh sách sản phẩm phân trang của gian hàng
    res.status(200).json(result);
  };

  // Lấy danh sách sản phẩm công khai trên sàn (hỗ trợ tìm kiếm, lọc giá, lọc tồn kho, sắp xếp)
  getProducts = async (req: AppRequest, res: Response) => {
    const result = await this.productService.getProducts(
      req.validatedQuery as GetProductsPaginationDto,
    );
    // Trả về mã 200 kèm danh sách sản phẩm phân trang cho giao diện mua sắm
    res.status(200).json(result);
  };

  // Lấy danh sách sản phẩm công khai theo đường dẫn slug của danh mục
  getProductsByCategory = async (req: AppRequest, res: Response) => {
    const result = await this.productService.getProductsByCategory(
      String(req.params.categorySlug),
      req.validatedQuery as GetProductsPaginationDto,
    );
    // Trả về mã 200 kèm danh sách sản phẩm thuộc danh mục tương ứng
    res.status(200).json(result);
  };

  // Lấy danh sách sản phẩm yêu thích của khách hàng đang đăng nhập
  listFavorites = async (req: AppRequest, res: Response) => {
    const result = await this.productService.listFavorites(req.user!.userID);
    // Trả về mã 200 kèm danh sách sản phẩm đã thả tim
    res.status(200).json(result);
  };

  // Kiểm tra khách hàng hiện tại đã yêu thích sản phẩm :id hay chưa
  favoriteStatus = async (req: AppRequest, res: Response) => {
    const result = await this.productService.favoriteStatus(
      String(req.params.id),
      req.user!.userID,
    );
    // Trả về mã 200 kèm trạng thái { favorited: true/false }
    res.status(200).json(result);
  };

  // Thêm sản phẩm vào danh sách yêu thích của khách hàng
  addFavorite = async (req: AppRequest, res: Response) => {
    const result = await this.productService.addFavorite(
      String(req.params.id),
      req.user!.userID,
    );
    // Trả về mã 201 kèm trạng thái yêu thích mới
    res.status(201).json(result);
  };

  // Bỏ sản phẩm khỏi danh sách yêu thích của khách hàng
  removeFavorite = async (req: AppRequest, res: Response) => {
    const result = await this.productService.removeFavorite(
      String(req.params.id),
      req.user!.userID,
    );
    // Trả về mã 200 kèm kết quả bỏ yêu thích
    res.status(200).json(result);
  };

  // Lấy top sản phẩm bán chạy nhất trên sàn theo số lượng giới hạn (mặc định 4)
  getBestSellers = async (req: AppRequest, res: Response) => {
    const rawLimit =
      typeof req.query.limit === 'string' ? req.query.limit : undefined;
    const limitNum = rawLimit ? parseInt(rawLimit, 10) : 4;
    const result = await this.productService.getBestSellingProducts(
      Number.isNaN(limitNum) ? 4 : limitNum,
    );
    // Trả về mã 200 kèm danh sách sản phẩm bán chạy
    res.status(200).json(result);
  };

  // Nhập kho hoặc điều chỉnh số lượng tồn kho của một biến thể và ghi lịch sử StockMovement
  adjustVariantStock = async (req: AppRequest, res: Response) => {
    const result = await this.productService.adjustVariantStock(
      String(req.params.variantId),
      req.body as AdjustStockDto,
      req.user!,
    );
    // Trả về mã 201 kèm tồn kho mới và bản ghi biến động kho
    res.status(201).json(result);
  };

  // Xem lịch sử nhập/xuất/hoàn kho của toàn bộ biến thể thuộc một sản phẩm
  getProductStockHistory = async (req: AppRequest, res: Response) => {
    const result = await this.productService.getProductStockHistory(
      String(req.params.id),
      req.user!,
    );
    // Trả về mã 200 kèm danh sách lịch sử biến động tồn kho
    res.status(200).json(result);
  };

  // Lấy chi tiết một sản phẩm công khai (gồm màu sắc, biến thể còn hoạt động, giá min/max, tổng tồn)
  getProductById = async (req: AppRequest, res: Response) => {
    const result = await this.productService.getProductById(
      String(req.params.id),
    );
    // Trả về mã 200 kèm đầy đủ thông tin chi tiết sản phẩm
    res.status(200).json(result);
  };

  // Vendor hoặc Admin cập nhật thông tin, trạng thái khóa/mở bán, màu sắc hoặc biến thể sản phẩm
  updateProduct = async (req: AppRequest, res: Response) => {
    const isAdmin = req.user!.role === 'admin';
    const result = await this.productService.updateProduct(
      String(req.params.id),
      req.body as UpdateProductDto,
      isAdmin ? undefined : req.user!.userID,
      isAdmin,
    );
    // Trả về mã 200 kèm sản phẩm sau khi cập nhật
    res.status(200).json(result);
  };

  // Vendor xóa mềm sản phẩm của gian hàng mình
  deleteProduct = async (req: AppRequest, res: Response) => {
    const result = await this.productService.deleteProduct(
      String(req.params.id),
      req.user!.userID,
      false,
    );
    // Trả về mã 200 kèm kết quả xác nhận đã xóa mềm sản phẩm
    res.status(200).json(result);
  };
}
