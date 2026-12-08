import type { Response } from 'express';
import { PaymentsService } from '../services/payments/payments.service';
import type { AppRequest } from '../types/auth.types';
import type {
  DemoPaymentDto,
  UpdatePaymentStatusDto,
} from '../validators/payment.validator';

export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  // Admin lấy danh sách toàn bộ giao dịch thanh toán trên sàn (có phân trang)
  all = async (req: AppRequest, res: Response) => {
    const page = req.query.page ? Number(req.query.page) : undefined;
    const itemPerPage = req.query.itemPerPage
      ? Number(req.query.itemPerPage)
      : undefined;
    const result = await this.paymentsService.listAll(page, itemPerPage);
    // Trả về mã 200 kèm danh sách giao dịch thanh toán
    res.status(200).json(result);
  };

  // Lấy thông tin thanh toán của một đơn hàng cụ thể theo orderId
  getByOrder = async (req: AppRequest, res: Response) => {
    const result = await this.paymentsService.getByOrder(
      String(req.params.orderId),
      req.user!,
    );
    // Trả về mã 200 kèm bản ghi thanh toán của đơn hàng
    res.status(200).json(result);
  };

  // Admin cập nhật trạng thái thanh toán (pending, paid, failed, cancelled, refunded)
  updateStatus = async (req: AppRequest, res: Response) => {
    const result = await this.paymentsService.updateStatus(
      String(req.params.id),
      req.body as UpdatePaymentStatusDto,
    );
    // Trả về mã 200 kèm bản ghi thanh toán sau khi cập nhật
    res.status(200).json(result);
  };

  // Khách hàng thực hiện mô phỏng thanh toán online (thành công hoặc thất bại) cho đơn hàng
  processDemoPayment = async (req: AppRequest, res: Response) => {
    const dto = req.body as DemoPaymentDto;
    const result = await this.paymentsService.processDemoPayment(
      String(req.params.id),
      dto.success,
      req.user!,
    );
    // Trả về mã 201 kèm kết quả giao dịch thanh toán mới nhất
    res.status(201).json(result);
  };
}
