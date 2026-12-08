import type { Response } from 'express';
import { PaymentsService } from '../services/payments/payments.service';
import type { AppRequest } from '../types/auth.types';
import type {
  DemoPaymentDto,
  UpdatePaymentStatusDto,
} from '../validators/payment.validator';

export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  all = async (req: AppRequest, res: Response) => {
    const page = req.query.page ? Number(req.query.page) : undefined;
    const itemPerPage = req.query.itemPerPage
      ? Number(req.query.itemPerPage)
      : undefined;
    const result = await this.paymentsService.listAll(page, itemPerPage);
    res.status(200).json(result);
  };

  getByOrder = async (req: AppRequest, res: Response) => {
    const result = await this.paymentsService.getByOrder(
      String(req.params.orderId),
      req.user!,
    );
    res.status(200).json(result);
  };

  updateStatus = async (req: AppRequest, res: Response) => {
    const result = await this.paymentsService.updateStatus(
      String(req.params.id),
      req.body as UpdatePaymentStatusDto,
    );
    res.status(200).json(result);
  };

  processDemoPayment = async (req: AppRequest, res: Response) => {
    const dto = req.body as DemoPaymentDto;
    const result = await this.paymentsService.processDemoPayment(
      String(req.params.id),
      dto.success,
      req.user!,
    );
    res.status(201).json(result);
  };
}
