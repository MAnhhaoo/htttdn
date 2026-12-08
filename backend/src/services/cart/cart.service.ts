import {
  BadRequestException,
  NotFoundException,
} from '../../errors/http.error';
import { ProductStatus } from '@prisma/client';

import { PrismaService } from '../../config/database.config';
import { PRODUCT_VARIANT_SUMMARY_SELECT } from '../../models/prisma-selects.model';
import { AddCartItemDto } from '../../validators/cart.validator';

const cartInclude = {
  items: {
    where: {
      deletedAt: null,
      productVariant: {
        deletedAt: null,
        productColor: {
          is: {
            deletedAt: null,
            product: {
              is: {
                deletedAt: null,
                status: ProductStatus.active,
              },
            },
          },
        },
      },
    },
    orderBy: { createdAt: 'asc' as const },
    include: {
      productVariant: {
        select: PRODUCT_VARIANT_SUMMARY_SELECT,
      },
    },
  },
};
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  // Lấy giỏ hàng của khách hàng theo clientId (tự tạo giỏ trống nếu khách chưa có giỏ)
  async get(clientId: string) {
    const cart = await this.prisma.extended.cart.upsert({
      where: { clientId },
      create: { clientId },
      update: {},
      include: cartInclude,
    });
    // Trả về giỏ hàng đã định dạng gồm danh sách sản phẩm, tổng số lượng và tổng tiền tạm tính
    return this.format(cart);
  }

  // Thêm biến thể sản phẩm vào giỏ hàng; tự kiểm tra tồn kho và cộng dồn nếu đã có sẵn trong giỏ
  async add(clientId: string, dto: AddCartItemDto) {
    // Kiểm tra biến thể sản phẩm có tồn tại, đang bán và shop đang hoạt động
    const variant = await this.getSellableVariant(dto.productVariantId);
    // Đảm bảo khách hàng đã có bản ghi Cart trong DB
    const cart = await this.prisma.extended.cart.upsert({
      where: { clientId },
      create: { clientId },
      update: {},
      select: { id: true },
    });
    // Tìm xem biến thể này đã từng xuất hiện trong giỏ hàng hay chưa
    const current = await this.prisma.extended.cartItem.findUnique({
      where: {
        cartId_productVariantId: {
          cartId: cart.id,
          productVariantId: dto.productVariantId,
        },
      },
    });

    if (current && current.deletedAt === null) {
      // Đang có trong giỏ -> cộng dồn số lượng và chặn nếu vượt quá tồn kho hiện có
      const nextQty = current.quantity + dto.quantity;
      if (nextQty > variant.stock) {
        throw new BadRequestException('Số lượng vượt quá tồn kho');
      }
      await this.prisma.extended.cartItem.update({
        where: { id: current.id },
        data: { quantity: nextQty },
      });
    } else if (current && current.deletedAt !== null) {
      // Trước đó từng bị xóa mềm -> khôi phục lại dòng giỏ hàng với số lượng mới
      const nextQty = dto.quantity;
      if (nextQty > variant.stock) {
        throw new BadRequestException('Số lượng vượt quá tồn kho');
      }
      await this.prisma.extended.cartItem.update({
        where: { id: current.id },
        data: { quantity: nextQty, deletedAt: null },
      });
    } else {
      // Chưa có trong giỏ -> tạo mới CartItem sau khi kiểm tra không vượt tồn kho
      if (dto.quantity > variant.stock) {
        throw new BadRequestException('Số lượng vượt quá tồn kho');
      }
      await this.prisma.extended.cartItem.create({
        data: {
          cartId: cart.id,
          productVariantId: dto.productVariantId,
          quantity: dto.quantity,
        },
      });
    }
    // Trả về toàn bộ giỏ hàng mới nhất sau khi thêm sản phẩm
    return this.get(clientId);
  }

  // Cập nhật số lượng mới cho một dòng sản phẩm trong giỏ (chặn vượt tồn kho hiện tại)
  async update(clientId: string, itemId: string, quantity: number) {
    // Kiểm tra item thuộc đúng giỏ hàng của khách và biến thể vẫn đang mở bán
    const item = await this.getOwnedItem(clientId, itemId);
    const variant = await this.getSellableVariant(item.productVariantId);
    if (quantity > variant.stock) {
      throw new BadRequestException('Số lượng vượt quá tồn kho');
    }
    await this.prisma.extended.cartItem.update({
      where: { id: item.id },
      data: { quantity },
    });
    // Trả về giỏ hàng đã cập nhật số lượng và tính lại tổng tạm tính
    return this.get(clientId);
  }

  // Xóa mềm một sản phẩm ra khỏi giỏ hàng của khách
  async remove(clientId: string, itemId: string) {
    const item = await this.getOwnedItem(clientId, itemId);
    await this.prisma.extended.cartItem.update({
      where: { id: item.id },
      data: { deletedAt: new Date() },
    });
    // Trả về giỏ hàng sau khi loại bỏ sản phẩm
    return this.get(clientId);
  }

  // Xóa sạch toàn bộ sản phẩm hiện có trong giỏ hàng của khách
  async clear(clientId: string) {
    const cart = await this.prisma.extended.cart.findUnique({
      where: { clientId },
    });
    if (cart) {
      await this.prisma.extended.cartItem.updateMany({
        where: { cartId: cart.id, deletedAt: null },
        data: { deletedAt: new Date() },
      });
    }
    // Trả về giỏ hàng trống (items = [], totalQuantity = 0, subtotalAmount = "0.00")
    return this.get(clientId);
  }

  // Tìm biến thể sản phẩm đủ điều kiện bán (chưa bị xóa, sản phẩm active, danh mục active, shop đã duyệt)
  private getSellableVariant(id: string) {
    return this.prisma.extended.productVariant
      .findFirst({
        where: {
          id,
          deletedAt: null,
          productColor: {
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
        },
      })
      .then((variant) => {
        if (!variant)
          throw new NotFoundException('Biến thể sản phẩm không tồn tại');
        // Trả về bản ghi biến thể hợp lệ (chứa stock và price)
        return variant;
      });
  }

  // Tìm một mục CartItem theo itemId và đảm bảo mục đó thuộc đúng khách hàng clientId
  private getOwnedItem(clientId: string, itemId: string) {
    return this.prisma.extended.cartItem
      .findFirst({
        where: {
          id: itemId,
          deletedAt: null,
          cart: { clientId },
        },
      })
      .then((item) => {
        if (!item)
          throw new NotFoundException('Sản phẩm không có trong giỏ hàng');
        // Trả về bản ghi CartItem thuộc quyền sở hữu của khách hàng
        return item;
      });
  }

  // Tính tổng số lượng sản phẩm và tổng tiền tạm tính cho giỏ hàng trước khi trả về client
  private format<
    T extends {
      items: Array<{
        quantity: number;
        productVariant: {
          price: { mul(value: number): { toString(): string } };
        };
      }>;
    },
  >(cart: T) {
    const subtotal = cart.items.reduce(
      (sum, item) => sum + Number(item.productVariant.price) * item.quantity,
      0,
    );
    // Trả về object giỏ hàng kèm totalQuantity và subtotalAmount (định dạng 2 chữ số thập phân)
    return {
      ...cart,
      totalQuantity: cart.items.reduce((sum, item) => sum + item.quantity, 0),
      subtotalAmount: subtotal.toFixed(2),
    };
  }
}
