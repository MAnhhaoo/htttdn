import type { Response } from 'express';
import { CartService } from '../services/cart/cart.service';
import type { AppRequest } from '../types/auth.types';
import type {
  AddCartItemDto,
  UpdateCartItemDto,
} from '../validators/cart.validator';

export class CartController {
  constructor(private readonly cartService: CartService) {}

  // Lấy toàn bộ giỏ hàng hiện tại của khách hàng đang đăng nhập
  get = async (req: AppRequest, res: Response) => {
    const result = await this.cartService.get(req.user!.userID);
    // Trả về mã 200 kèm giỏ hàng (items, totalQuantity, subtotalAmount)
    res.status(200).json(result);
  };

  // Thêm một biến thể sản phẩm (kèm số lượng) vào giỏ hàng
  add = async (req: AppRequest, res: Response) => {
    const result = await this.cartService.add(
      req.user!.userID,
      req.body as AddCartItemDto,
    );
    // Trả về mã 201 kèm giỏ hàng mới nhất sau khi thêm
    res.status(201).json(result);
  };

  // Cập nhật số lượng mới cho một mục (CartItem) trong giỏ hàng
  update = async (req: AppRequest, res: Response) => {
    const dto = req.body as UpdateCartItemDto;
    const result = await this.cartService.update(
      req.user!.userID,
      String(req.params.id),
      dto.quantity,
    );
    // Trả về mã 200 kèm giỏ hàng đã cập nhật số lượng và tổng tiền
    res.status(200).json(result);
  };

  // Xóa một mục sản phẩm khỏi giỏ hàng
  remove = async (req: AppRequest, res: Response) => {
    const result = await this.cartService.remove(
      req.user!.userID,
      String(req.params.id),
    );
    // Trả về mã 200 kèm giỏ hàng sau khi đã xóa sản phẩm
    res.status(200).json(result);
  };

  // Xóa sạch toàn bộ sản phẩm trong giỏ hàng
  clear = async (req: AppRequest, res: Response) => {
    const result = await this.cartService.clear(req.user!.userID);
    // Trả về mã 200 kèm giỏ hàng trống (items = [], totalQuantity = 0)
    res.status(200).json(result);
  };
}
