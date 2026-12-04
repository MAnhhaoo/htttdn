import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { AnyFilesInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as fs from 'node:fs';
import {
  assertValidImageMagicBytes,
  resolveSafeImageFilename,
  validateImageUploadFilter,
} from 'src/common/utils/upload-image.util';

import { ProductService } from './products.service';
import { Roles } from 'src/common/guards/access-control/roles.decorator';

import { AdjustStockDto } from './dto/adjust-stock.dto';
import { CreateProductDto } from './dto/create-product.dto';

import {
  GetProductsPaginationDto,
  GetVendorProductsPaginationDto,
} from './dto/get-product.dto';

import { UpdateProductDto } from './dto/update-product.dto';
import { User as CurrentUser } from 'src/common/decorators/user.decorator';
import type { UserInfo } from 'src/common/decorators/user.decorator';
import { SkipAuth } from 'src/app/auth/auth.decorator';

@Controller('products')
export class ProductsController {
  constructor(private readonly productService: ProductService) {}

  @Post('upload-image')
  @Roles('vendor')
  @UseInterceptors(
    AnyFilesInterceptor({
      storage: diskStorage({
        destination: (_req, _file, callback) => {
          const uploadDir = './uploads/products';
          fs.mkdirSync(uploadDir, { recursive: true });
          callback(null, uploadDir);
        },
        filename: (_req, file, callback) => {
          callback(null, resolveSafeImageFilename(file));
        },
      }),
      fileFilter: validateImageUploadFilter,
      limits: {
        fileSize: 10 * 1024 * 1024,
        files: 10,
      },
    }),
  )
  uploadProductImage(@UploadedFiles() files: Express.Multer.File[]) {
    if (!files || files.length === 0) {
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
    return {
      urls,
      url: urls[0],
    };
  }

  @Post()
  @Roles('vendor')
  createProduct(
    @Body() createProductDto: CreateProductDto,
    @CurrentUser() user: UserInfo,
  ) {
    return this.productService.createProduct(createProductDto, user.userID);
  }

  @Get('vendor/mine')
  @Roles('vendor')
  getVendorProducts(
    @Query() query: GetVendorProductsPaginationDto,
    @CurrentUser() user: UserInfo,
  ) {
    return this.productService.getVendorProducts(query, user.userID);
  }

  @Get()
  @SkipAuth()
  getProducts(@Query() query: GetProductsPaginationDto) {
    return this.productService.getProducts(query);
  }
  @Get('category/:categorySlug')
  @SkipAuth()
  getProductsByCategory(
    @Param('categorySlug') categorySlug: string,
    @Query() query: GetProductsPaginationDto,
  ) {
    return this.productService.getProductsByCategory(categorySlug, query);
  }
  @Get('favorites')
  @Roles('client')
  listFavorites(@CurrentUser() user: UserInfo) {
    return this.productService.listFavorites(user.userID);
  }

  @Get(':id/favorite-status')
  @Roles('client')
  favoriteStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserInfo,
  ) {
    return this.productService.favoriteStatus(id, user.userID);
  }
  @Post(':id/favorite')
  @Roles('client')
  addFavorite(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserInfo,
  ) {
    return this.productService.addFavorite(id, user.userID);
  }
  @Delete(':id/favorite')
  @Roles('client')
  removeFavorite(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserInfo,
  ) {
    return this.productService.removeFavorite(id, user.userID);
  }
  @Get('best-sellers')
  @SkipAuth()
  getBestSellers(@Query('limit') limit?: string) {
    const limitNum = limit ? parseInt(limit, 10) : 4;
    return this.productService.getBestSellingProducts(
      isNaN(limitNum) ? 4 : limitNum,
    );
  }

  @Post('variants/:variantId/stock')
  @Roles('vendor', 'admin')
  adjustVariantStock(
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Body() dto: AdjustStockDto,
    @CurrentUser() user: UserInfo,
  ) {
    return this.productService.adjustVariantStock(variantId, dto, user);
  }

  @Get(':id/stock-history')
  @Roles('vendor', 'admin')
  getProductStockHistory(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserInfo,
  ) {
    return this.productService.getProductStockHistory(id, user);
  }

  @Get(':id')
  @SkipAuth()
  getProductById(@Param('id', ParseUUIDPipe) id: string) {
    return this.productService.getProductById(id);
  }
  @Patch(':id')
  @Roles('vendor')
  updateProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateProductDto: UpdateProductDto,
    @CurrentUser() user: UserInfo,
  ) {
    return this.productService.updateProduct(
      id,
      updateProductDto,
      user.userID,
      false,
    );
  }
  @Delete(':id')
  @Roles('vendor')
  deleteProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: UserInfo,
  ) {
    return this.productService.deleteProduct(id, user.userID, false);
  }
}
