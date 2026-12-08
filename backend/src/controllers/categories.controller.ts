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

  getCategories = async (req: AppRequest, res: Response) => {
    const query = req.validatedQuery as GetCategoriesPaginationDto;
    const wantsInactive =
      Boolean(query?.includeAll) ||
      query?.status === 'all' ||
      query?.status === 'inactive';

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

      if (!isAdmin) {
        const sanitized: GetCategoriesPaginationDto = { ...query };
        delete sanitized.includeAll;
        delete sanitized.status;
        const result = await this.categoryService.getCategories(sanitized);
        res.status(200).json(result);
        return;
      }
    }

    const result = await this.categoryService.getCategories(query);
    res.status(200).json(result);
  };

  createCategory = async (req: AppRequest, res: Response) => {
    const result = await this.categoryService.createCategory(
      req.body as CreateCategoryDto,
    );
    res.status(201).json(result);
  };

  updateCategory = async (req: AppRequest, res: Response) => {
    const result = await this.categoryService.updateCategory({
      where: { id: String(req.params.id) },
      data: req.body as UpdateCategoryDto,
    });
    res.status(200).json(result);
  };

  toggleLock = async (req: AppRequest, res: Response) => {
    const result = await this.categoryService.toggleLock({
      id: String(req.params.id),
    });
    res.status(200).json(result);
  };

  deleteCategory = async (req: AppRequest, res: Response) => {
    const result = await this.categoryService.deleteCategory({
      id: String(req.params.id),
    });
    res.status(200).json(result);
  };
}
