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

  uploadProductImage = (req: AppRequest, res: Response) => {
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (files.length === 0) {
      throw new BadRequestException('Vui lòng chọn ít nhất một file ảnh');
    }
    try {
      for (const file of files) {
        assertValidImageMagicBytes(file.path);
      }
    } catch (error) {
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
    res.status(201).json({
      urls,
      url: urls[0],
    });
  };

  createProduct = async (req: AppRequest, res: Response) => {
    const result = await this.productService.createProduct(
      req.body as CreateProductDto,
      req.user!.userID,
    );
    res.status(201).json(result);
  };

  getVendorProducts = async (req: AppRequest, res: Response) => {
    const result = await this.productService.getVendorProducts(
      req.validatedQuery as GetVendorProductsPaginationDto,
      req.user!.userID,
    );
    res.status(200).json(result);
  };

  getProducts = async (req: AppRequest, res: Response) => {
    const result = await this.productService.getProducts(
      req.validatedQuery as GetProductsPaginationDto,
    );
    res.status(200).json(result);
  };

  getProductsByCategory = async (req: AppRequest, res: Response) => {
    const result = await this.productService.getProductsByCategory(
      String(req.params.categorySlug),
      req.validatedQuery as GetProductsPaginationDto,
    );
    res.status(200).json(result);
  };

  listFavorites = async (req: AppRequest, res: Response) => {
    const result = await this.productService.listFavorites(req.user!.userID);
    res.status(200).json(result);
  };

  favoriteStatus = async (req: AppRequest, res: Response) => {
    const result = await this.productService.favoriteStatus(
      String(req.params.id),
      req.user!.userID,
    );
    res.status(200).json(result);
  };

  addFavorite = async (req: AppRequest, res: Response) => {
    const result = await this.productService.addFavorite(
      String(req.params.id),
      req.user!.userID,
    );
    res.status(201).json(result);
  };

  removeFavorite = async (req: AppRequest, res: Response) => {
    const result = await this.productService.removeFavorite(
      String(req.params.id),
      req.user!.userID,
    );
    res.status(200).json(result);
  };

  getBestSellers = async (req: AppRequest, res: Response) => {
    const rawLimit =
      typeof req.query.limit === 'string' ? req.query.limit : undefined;
    const limitNum = rawLimit ? parseInt(rawLimit, 10) : 4;
    const result = await this.productService.getBestSellingProducts(
      Number.isNaN(limitNum) ? 4 : limitNum,
    );
    res.status(200).json(result);
  };

  adjustVariantStock = async (req: AppRequest, res: Response) => {
    const result = await this.productService.adjustVariantStock(
      String(req.params.variantId),
      req.body as AdjustStockDto,
      req.user!,
    );
    res.status(201).json(result);
  };

  getProductStockHistory = async (req: AppRequest, res: Response) => {
    const result = await this.productService.getProductStockHistory(
      String(req.params.id),
      req.user!,
    );
    res.status(200).json(result);
  };

  getProductById = async (req: AppRequest, res: Response) => {
    const result = await this.productService.getProductById(
      String(req.params.id),
    );
    res.status(200).json(result);
  };

  updateProduct = async (req: AppRequest, res: Response) => {
    const result = await this.productService.updateProduct(
      String(req.params.id),
      req.body as UpdateProductDto,
      req.user!.userID,
      false,
    );
    res.status(200).json(result);
  };

  deleteProduct = async (req: AppRequest, res: Response) => {
    const result = await this.productService.deleteProduct(
      String(req.params.id),
      req.user!.userID,
      false,
    );
    res.status(200).json(result);
  };
}
