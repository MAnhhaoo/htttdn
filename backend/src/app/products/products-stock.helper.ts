import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { StockMovementType } from '@prisma/client';
import type { UserInfo } from 'src/common/decorators/user.decorator';
import type { PrismaService } from 'src/common/prisma/prisma.service';
import type { RealtimeService } from '../realtime/realtime.service';
import type { AdjustStockDto } from './dto/adjust-stock.dto';

export async function adjustVariantStock(
  prisma: PrismaService,
  realtime: RealtimeService,
  variantId: string,
  dto: AdjustStockDto,
  user: UserInfo,
) {
  const variant = await prisma.extended.productVariant.findFirst({
    where: { id: variantId, deletedAt: null },
    select: {
      id: true,
      size: true,
      stock: true,
      price: true,
      productColor: {
        select: {
          color: true,
          product: {
            select: {
              id: true,
              name: true,
              vendorId: true,
              deletedAt: true,
            },
          },
        },
      },
    },
  });

  if (!variant || variant.productColor.product.deletedAt) {
    throw new NotFoundException('Biến thể sản phẩm không tồn tại');
  }

  if (
    user.role === 'vendor' &&
    variant.productColor.product.vendorId !== user.userID
  ) {
    throw new ForbiddenException(
      'Bạn không có quyền điều chỉnh tồn kho sản phẩm này',
    );
  }

  const result = await prisma.extendedTransaction(async (tx) => {
    let updatedVariant: {
      id: string;
      size: string;
      stock: number;
      price: unknown;
    };
    if (dto.quantityChange < 0) {
      const absDelta = Math.abs(dto.quantityChange);
      const changed = await tx.productVariant.updateMany({
        where: { id: variantId, deletedAt: null, stock: { gte: absDelta } },
        data: { stock: { decrement: absDelta } },
      });
      if (!changed.count) {
        throw new BadRequestException(
          'Tồn kho sau điều chỉnh không thể âm hoặc vừa thay đổi, vui lòng thử lại',
        );
      }
      updatedVariant = await tx.productVariant.findUniqueOrThrow({
        where: { id: variantId },
        select: { id: true, size: true, stock: true, price: true },
      });
    } else {
      updatedVariant = await tx.productVariant.update({
        where: { id: variantId },
        data: { stock: { increment: dto.quantityChange } },
        select: { id: true, size: true, stock: true, price: true },
      });
    }

    const actualNewStock = updatedVariant.stock;
    const actualPrevStock = Math.max(0, actualNewStock - dto.quantityChange);

    const movement = await tx.stockMovement.create({
      data: {
        productVariantId: variantId,
        type: dto.type,
        quantityChange: dto.quantityChange,
        previousStock: actualPrevStock,
        newStock: actualNewStock,
        note:
          dto.note ||
          (dto.type === StockMovementType.import
            ? `Nhập kho +${dto.quantityChange}`
            : `Điều chỉnh tồn kho ${dto.quantityChange > 0 ? `+${dto.quantityChange}` : dto.quantityChange}`),
        actorRole: user.role,
        actorId: user.userID,
      },
    });

    return { variant: updatedVariant, movement };
  });

  realtime.emitProductUpdated(
    variant.productColor.product.id,
    variant.productColor.product.vendorId,
  );

  return {
    productId: variant.productColor.product.id,
    productName: variant.productColor.product.name,
    color: variant.productColor.color,
    size: variant.size,
    ...result,
  };
}

export async function getProductStockHistory(
  prisma: PrismaService,
  productId: string,
  user: UserInfo,
) {
  const product = await prisma.extended.product.findFirst({
    where: { id: productId, deletedAt: null },
    select: {
      id: true,
      name: true,
      vendorId: true,
      colors: {
        where: { deletedAt: null },
        select: {
          id: true,
          color: true,
          variants: {
            where: { deletedAt: null },
            select: { id: true, size: true, stock: true, price: true },
          },
        },
      },
    },
  });

  if (!product) {
    throw new NotFoundException('Sản phẩm không tồn tại');
  }

  if (user.role === 'vendor' && product.vendorId !== user.userID) {
    throw new ForbiddenException(
      'Bạn không có quyền xem lịch sử kho sản phẩm này',
    );
  }

  const variants = product.colors.flatMap((c) =>
    c.variants.map((v) => ({
      id: v.id,
      color: c.color,
      size: v.size,
      stock: v.stock,
      price: Number(v.price),
    })),
  );
  const variantIds = variants.map((v) => v.id);

  const movements = variantIds.length
    ? await prisma.extended.stockMovement.findMany({
        where: { productVariantId: { in: variantIds } },
        include: {
          productVariant: {
            select: {
              id: true,
              size: true,
              productColor: { select: { color: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      })
    : [];

  return {
    productId: product.id,
    productName: product.name,
    totalStock: variants.reduce((sum, v) => sum + v.stock, 0),
    variants,
    movements: movements.map((m) => ({
      id: m.id,
      productVariantId: m.productVariantId,
      color: m.productVariant.productColor.color,
      size: m.productVariant.size,
      type: m.type,
      quantityChange: m.quantityChange,
      previousStock: m.previousStock,
      newStock: m.newStock,
      note: m.note,
      referenceOrderId: m.referenceOrderId,
      actorRole: m.actorRole,
      actorId: m.actorId,
      createdAt: m.createdAt,
    })),
  };
}
