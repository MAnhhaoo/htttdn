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

  // Tính tạm giá đơn hàng trước khi đặt (tách theo shop, áp khuyến mãi 3 tầng và voucher)
  preview = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.previewCheckout(
      req.user!.userID,
      req.body as PreviewCheckoutDto,
    );
    // Trả về mã 201 kèm bảng tính giảm giá và tổng tiền dự kiến
    res.status(201).json(result);
  };

  // Đặt hàng chính thức: tách đơn theo từng shop (chung batchCode), trừ kho nguyên tử và tạo thanh toán
  checkout = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.checkout(
      req.user!.userID,
      req.body as CheckoutDto,
    );
    // Trả về mã 201 kèm danh sách đơn hàng vừa tạo và thông tin thanh toán
    res.status(201).json(result);
  };

  // Mua lại sản phẩm từ các đơn cũ bằng cách đưa lại vào giỏ hàng
  reorder = async (req: AppRequest, res: Response) => {
    const dto = req.body as ReorderDto;
    const result = await this.ordersService.reorder(
      req.user!.userID,
      dto.orderIds,
    );
    // Trả về mã 201 kèm danh sách sản phẩm đã đưa vào giỏ và sản phẩm hết hàng (nếu có)
    res.status(201).json(result);
  };

  // Lấy lịch sử đơn hàng của khách hàng đang đăng nhập
  mine = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.listMine(req.user!.userID);
    // Trả về mã 200 kèm danh sách đơn hàng của khách
    res.status(200).json(result);
  };

  // Lấy danh sách đơn hàng thuộc gian hàng của Vendor đang đăng nhập
  vendor = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.listForVendor(req.user!.userID);
    // Trả về mã 200 kèm danh sách đơn hàng của gian hàng
    res.status(200).json(result);
  };

  // Lấy danh sách kiện hàng cần đóng gói/bàn giao vận chuyển của Vendor
  vendorOrders = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.listVendorOrders(req.user!.userID);
    // Trả về mã 200 kèm danh sách kiện hàng của Vendor
    res.status(200).json(result);
  };

  // Vendor cập nhật trạng thái đóng gói/xuất kho (fulfillmentStatus) của kiện hàng
  updateVendorOrderStatus = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.updateVendorOrderStatus(
      String(req.params.id),
      req.body as UpdateVendorOrderStatusDto,
      req.user!,
    );
    // Trả về mã 200 kèm đơn hàng sau khi đổi trạng thái đóng gói
    res.status(200).json(result);
  };

  // Admin/Nhân viên xem toàn bộ đơn hàng trên sàn có phân trang và bộ lọc nâng cao
  all = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.listAll(
      req.validatedQuery as GetOrdersPaginationDto,
      req.user,
    );
    // Trả về mã 200 kèm danh sách đơn hàng phân trang
    res.status(200).json(result);
  };

  // Admin tự động phân công nhân viên phụ trách cho toàn bộ đơn chưa được gán
  autoAssignAll = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.autoAssignAll(req.user!);
    // Trả về mã 201 kèm thống kê số lượng đơn đã phân công
    res.status(201).json(result);
  };

  // Admin tự động chọn nhân viên ít việc nhất để phân công một đơn hàng cụ thể
  autoAssignOrder = async (req: AppRequest, res: Response) => {
    const department = req.query.department as
      'handling' | 'shipping' | 'exception' | undefined;
    const result = await this.ordersService.autoAssignOrder(
      String(req.params.id),
      req.user!,
      department,
    );
    // Trả về mã 201 kèm thông tin đơn hàng và nhân viên vừa được phân công
    res.status(201).json(result);
  };

  // Admin chỉ định thủ công một nhân viên xử lý đơn hàng theo employeeId
  assignOrder = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.assignOrder(
      String(req.params.id),
      req.body as AssignOrderDto,
      req.user!,
    );
    // Trả về mã 200 kèm đơn hàng đã cập nhật người phụ trách
    res.status(200).json(result);
  };

  // Xem chi tiết một đơn hàng theo ID (kiểm tra quyền xem theo vai trò)
  get = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.getById(
      String(req.params.id),
      req.user!,
    );
    // Trả về mã 200 kèm đầy đủ thông tin đơn hàng, sản phẩm, vận đơn và lịch sử
    res.status(200).json(result);
  };

  // Cập nhật trạng thái đơn hàng (xác nhận, xử lý, giao hàng, hoàn tất hoặc hủy)
  updateStatus = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.updateStatus(
      String(req.params.id),
      req.body as UpdateOrderStatusDto,
      req.user!,
    );
    // Trả về mã 200 kèm đơn hàng sau khi chuyển trạng thái
    res.status(200).json(result);
  };

  // Khách hàng gửi yêu cầu hủy/hoàn tiền cho đơn hàng đã thanh toán
  requestRefund = async (req: AppRequest, res: Response) => {
    const body = req.body as RefundRequestDto;
    const result = await this.ordersService.requestRefund(
      String(req.params.id),
      body?.reason,
      req.user!,
    );
    // Trả về mã 201 kèm đơn hàng đã ghi nhận yêu cầu hoàn tiền
    res.status(201).json(result);
  };

  // Nhân viên hoặc Admin duyệt (approve) / từ chối (reject) yêu cầu hoàn tiền
  decideRefund = async (req: AppRequest, res: Response) => {
    const result = await this.ordersService.decideRefundRequest(
      String(req.params.id),
      req.body as DecideRefundDto,
      req.user!,
    );
    // Trả về mã 201 kèm kết quả xử lý hoàn tiền và hoàn kho (nếu duyệt)
    res.status(201).json(result);
  };
}
