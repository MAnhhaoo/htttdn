import type { Response } from 'express';
import { TokenKeys, resolveAppRoleSuffix } from '../config/jwt.config';
import { AuthService } from '../services/auth/auth.service';
import { CategoryService } from '../services/categories/category.service';
import type { AppRequest } from '../types/auth.types';
import type {
  CreateCategoryDto,
  GetCategoriesPaginationDto,
  UpdateCategoryDto,
} from '../validators/category.validator';

export class CategoriesController {
  constructor(
    private readonly categoryService: CategoryService,
    private readonly authService?: AuthService,
  ) {}

  // Lấy danh sách danh mục có phân trang; nếu muốn xem danh mục đã khóa/ẩn thì phải là Admin
  getCategories = async (req: AppRequest, res: Response) => {
    const query = req.validatedQuery as GetCategoriesPaginationDto;
    const wantsInactive =
      Boolean(query?.includeAll) ||
      query?.status === 'all' ||
      query?.status === 'inactive';

    // Kiểm tra quyền Admin khi client yêu cầu xem cả danh mục đã ẩn/khóa
    if (wantsInactive && this.authService) {
      let isAdmin = false;
      try {
        const [type, bearer] = req.headers.authorization?.split(' ') ?? [];
        const suffix = resolveAppRoleSuffix(req.headers['x-app-role']);
        const token =
          type === 'Bearer' && bearer
            ? bearer
            : (req.cookies?.[`${TokenKeys.ACCESS_TOKEN_KEY}${suffix}`] ??
              req.cookies?.[`${TokenKeys.ACCESS_TOKEN_KEY}_admin`]);
        if (token) {
          const payload = await this.authService.verifyToken(token);
          isAdmin = payload?.role === 'admin';
        }
      } catch {
        isAdmin = false;
      }

      // Nếu không phải Admin thì loại bỏ cờ includeAll/status để chỉ trả danh mục đang hoạt động
      if (!isAdmin) {
        const sanitized: GetCategoriesPaginationDto = { ...query };
        delete sanitized.includeAll;
        delete sanitized.status;
        const result = await this.categoryService.getCategories(sanitized);
        // Trả về mã 200 kèm danh sách danh mục công khai có phân trang
        res.status(200).json(result);
        return;
      }
    }

    const result = await this.categoryService.getCategories(query);
    // Trả về mã 200 kèm danh sách danh mục (list, page, totalItems, totalPages)
    res.status(200).json(result);
  };

  // Tạo danh mục sản phẩm mới (hoặc khôi phục nếu trùng tên với danh mục đã xóa mềm)
  createCategory = async (req: AppRequest, res: Response) => {
    const result = await this.categoryService.createCategory(
      req.body as CreateCategoryDto,
    );
    // Trả về mã 201 kèm thông tin danh mục vừa tạo
    res.status(201).json(result);
  };

  // Cập nhật tên danh mục theo ID
  updateCategory = async (req: AppRequest, res: Response) => {
    const result = await this.categoryService.updateCategory({
      where: { id: String(req.params.id) },
      data: req.body as UpdateCategoryDto,
    });
    // Trả về mã 200 kèm bản ghi danh mục đã cập nhật
    res.status(200).json(result);
  };

  // Bật/tắt trạng thái khóa mềm (ẩn/hiện) của danh mục
  toggleLock = async (req: AppRequest, res: Response) => {
    const result = await this.categoryService.toggleLock({
      id: String(req.params.id),
    });
    // Trả về mã 200 kèm trạng thái danh mục sau khi khóa hoặc mở khóa
    res.status(200).json(result);
  };

  // Xóa mềm danh mục theo ID và phát sự kiện realtime cập nhật tới các cổng
  deleteCategory = async (req: AppRequest, res: Response) => {
    const result = await this.categoryService.deleteCategory({
      id: String(req.params.id),
    });
    // Trả về mã 200 kèm kết quả xóa mềm danh mục
    res.status(200).json(result);
  };
}
