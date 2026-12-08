import type { Response } from 'express';
import { CartService } from '../services/cart/cart.service';
import type { AppRequest } from '../types/auth.types';
import type {
  AddCartItemDto,
  UpdateCartItemDto,
} from '../validators/cart.validator';

export class CartController {
  constructor(private readonly cartService: CartService) {}

  get = async (req: AppRequest, res: Response) => {
    const result = await this.cartService.get(req.user!.userID);
    res.status(200).json(result);
  };

  add = async (req: AppRequest, res: Response) => {
    const result = await this.cartService.add(
      req.user!.userID,
      req.body as AddCartItemDto,
    );
    res.status(201).json(result);
  };

  update = async (req: AppRequest, res: Response) => {
    const dto = req.body as UpdateCartItemDto;
    const result = await this.cartService.update(
      req.user!.userID,
      String(req.params.id),
      dto.quantity,
    );
    res.status(200).json(result);
  };

  remove = async (req: AppRequest, res: Response) => {
    const result = await this.cartService.remove(
      req.user!.userID,
      String(req.params.id),
    );
    res.status(200).json(result);
  };

  clear = async (req: AppRequest, res: Response) => {
    const result = await this.cartService.clear(req.user!.userID);
    res.status(200).json(result);
  };
}
