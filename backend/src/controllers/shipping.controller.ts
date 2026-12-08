import type { Response } from 'express';
import { ShippingService } from '../services/shipping/shipping.service';
import type { AppRequest } from '../types/auth.types';
import type {
  AssignCarrierDto,
  GetShipmentsQueryDto,
  UpdateShipmentStatusDto,
} from '../validators/shipping.validator';

export class ShippingController {
  constructor(private readonly shippingService: ShippingService) {}

  // Lấy danh sách vận đơn (Admin thấy tất cả, Nhân viên giao nhận thấy đơn thuộc phạm vi mình phụ trách)
  listShipments = async (req: AppRequest, res: Response) => {
    const result = await this.shippingService.listShipments(
      req.validatedQuery as GetShipmentsQueryDto,
      req.user,
    );
    // Trả về mã 200 kèm danh sách vận đơn phân trang
    res.status(200).json(result);
  };

  // Xem chi tiết một vận đơn và lịch sử các chặng giao hàng theo ID
  getShipment = async (req: AppRequest, res: Response) => {
    const result = await this.shippingService.getShipmentById(
      String(req.params.id),
      req.user,
    );
    // Trả về mã 200 kèm thông tin vận đơn và timeline sự kiện
    res.status(200).json(result);
  };

  // Cập nhật trạng thái vận chuyển (lấy hàng, trung chuyển, đang giao, giao thành công/thất bại)
  updateStatus = async (req: AppRequest, res: Response) => {
    const result = await this.shippingService.updateShipmentStatus(
      String(req.params.id),
      req.body as UpdateShipmentStatusDto,
      req.user!,
    );
    // Trả về mã 200 kèm vận đơn sau khi cập nhật hành trình
    res.status(200).json(result);
  };

  // Admin chỉ định thủ công bưu tá giao hàng cho một vận đơn
  assignCarrier = async (req: AppRequest, res: Response) => {
    const result = await this.shippingService.assignCarrier(
      String(req.params.id),
      req.body as AssignCarrierDto,
      req.user!,
    );
    // Trả về mã 200 kèm vận đơn đã gán bưu tá
    res.status(200).json(result);
  };

  // Admin tự động phân công bưu tá phù hợp cho một vận đơn cụ thể
  randomAssignCarrier = async (req: AppRequest, res: Response) => {
    const result = await this.shippingService.randomAssignCarrier(
      String(req.params.id),
      req.user!,
    );
    // Trả về mã 201 kèm vận đơn vừa được gán tự động
    res.status(201).json(result);
  };

  // Admin tự động phân công bưu tá cho toàn bộ các vận đơn chưa có người giao
  randomAssignAll = async (req: AppRequest, res: Response) => {
    const result = await this.shippingService.randomAssignAll(req.user!);
    // Trả về mã 201 kèm kết quả tổng số vận đơn đã phân công
    res.status(201).json(result);
  };
}
