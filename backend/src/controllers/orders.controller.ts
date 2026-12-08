import type { Response } from 'express';
import { OrdersService } from '../services/orders/orders.service';
import type { AppRequest } from '../types/auth.types';
import type {
  AssignOrderDto,
  CheckoutDto,
  DecideRefundDto,
  GetOrdersPaginationDto,
  PreviewCheckoutDto,
  RefundRequestDto,
  ReorderDto,
  UpdateOrderStatusDto,
  UpdateVendorOrderStatusDto,
} from '../validators/order.validator';

export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  preview = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.previewCheckout(
      req.user!.userID,
      req.body as PreviewCheckoutDto,
    );
    res.status(201).json(result);
  };

  checkout = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.checkout(
      req.user!.userID,
      req.body as CheckoutDto,
    );
    res.status(201).json(result);
  };

  reorder = async (req: AppRequest, res: Response) => {
    const dto = req.body as ReorderDto;
    const result = await this.ordersService.reorder(
      req.user!.userID,
      dto.orderIds,
    );
    res.status(201).json(result);
  };

  mine = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.listMine(req.user!.userID);
    res.status(200).json(result);
  };

  vendor = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.listForVendor(req.user!.userID);
    res.status(200).json(result);
  };

  vendorOrders = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.listVendorOrders(req.user!.userID);
    res.status(200).json(result);
  };

  updateVendorOrderStatus = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.updateVendorOrderStatus(
      String(req.params.id),
      req.body as UpdateVendorOrderStatusDto,
      req.user!,
    );
    res.status(200).json(result);
  };

  all = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.listAll(
      req.validatedQuery as GetOrdersPaginationDto,
      req.user,
    );
    res.status(200).json(result);
  };

  autoAssignAll = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.autoAssignAll(req.user!);
    res.status(201).json(result);
  };

  autoAssignOrder = async (req: AppRequest, res: Response) => {
    const department = req.query.department as
      'handling' | 'shipping' | 'exception' | undefined;
    const result = await this.ordersService.autoAssignOrder(
      String(req.params.id),
      req.user!,
      department,
    );
    res.status(201).json(result);
  };

  assignOrder = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.assignOrder(
      String(req.params.id),
      req.body as AssignOrderDto,
      req.user!,
    );
    res.status(200).json(result);
  };

  get = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.getById(
      String(req.params.id),
      req.user!,
    );
    res.status(200).json(result);
  };

  updateStatus = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.updateStatus(
      String(req.params.id),
      req.body as UpdateOrderStatusDto,
      req.user!,
    );
    res.status(200).json(result);
  };

  requestRefund = async (req: AppRequest, res: Response) => {
    const body = req.body as RefundRequestDto;
    const result = await this.ordersService.requestRefund(
      String(req.params.id),
      body?.reason,
      req.user!,
    );
    res.status(201).json(result);
  };

  decideRefund = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.decideRefundRequest(
      String(req.params.id),
      req.body as DecideRefundDto,
      req.user!,
    );
    res.status(201).json(result);
  };
}
