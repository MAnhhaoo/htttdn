import { Prisma, SurveyTriggerType } from '@prisma/client';
import type { UserInfo } from '../../types/auth.types';
import { PrismaService } from '../../config/database.config';
import { NotificationsService } from '../notifications/notifications.service';
import { PromotionsService } from '../promotions/promotions.service';
import { RealtimeService } from '../../realtime/realtime.service';
import { SurveysService } from '../surveys/surveys.service';
import { VouchersService } from '../vouchers/vouchers.service';
import { AssignOrderDto } from '../../validators/order.validator';
import {
  CheckoutDto,
  PreviewCheckoutDto,
} from '../../validators/order.validator';
import { GetOrdersPaginationDto } from '../../validators/order.validator';
import {
  UpdateOrderStatusDto,
  UpdateVendorOrderStatusDto,
} from '../../validators/order.validator';
import { DEPARTMENT_KEYWORDS } from './order-assignment.helper';
import {
  assignOrderToEmployee,
  autoAssignAllOrders,
  autoAssignSingleOrder,
  findBestExceptionEmployee,
  findBestHandlingEmployee,
  findBestShipperEmployee,
} from './orders-assignment-ops.helper';
import {
  executeCheckout,
  executeReorder,
  previewCheckoutOrder,
} from './orders-checkout.helper';
import {
  executeUpdateOrderStatus,
  executeUpdateVendorOrderStatus,
} from './orders-fulfillment.helper';
import {
  getOrderById,
  listAllOrders,
  listClientOrders,
  listVendorParcels,
  listVendorScopedOrders,
} from './orders-query.helper';
import {
  decideOrderRefundRequest,
  requestOrderRefund,
} from './orders-refund.helper';
import type { OrdersDeps } from './orders.types';

export { DEPARTMENT_KEYWORDS };

// Service trung tâm điều phối nghiệp vụ đơn hàng (checkout, truy vấn, cập nhật trạng thái, hoàn tiền và phân công nhân viên)
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vouchersService: VouchersService,
    private readonly realtime: RealtimeService,
    private readonly surveysService: SurveysService,
    private readonly notifications?: NotificationsService,
    private readonly promotionsService?: PromotionsService,
  ) {}

  // Gom các service phụ thuộc thành một object dùng chung khi gọi các helper xử lý đơn hàng
  private get deps(): OrdersDeps {
    // Trả về tập hợp dependency cần thiết cho các helper đơn hàng
    return {
      prisma: this.prisma,
      vouchersService: this.vouchersService,
      realtime: this.realtime,
      surveysService: this.surveysService,
      notifications: this.notifications,
      promotionsService: this.promotionsService,
    };
  }

  // Tính tạm tính đơn hàng trước khi đặt (giá sản phẩm, khuyến mãi, voucher, phí ship)
  previewCheckout(clientId: string, dto: PreviewCheckoutDto) {
    // Trả về bảng tính chi tiết giá tiền, mức giảm và danh sách sản phẩm hợp lệ để đặt hàng
    return previewCheckoutOrder(this.deps, clientId, dto);
  }

  // Thực hiện tạo đơn hàng chính thức, trừ tồn kho, áp voucher và tạo thanh toán
  checkout(clientId: string, dto: CheckoutDto) {
    // Trả về thông tin đơn hàng vừa tạo cùng bản ghi thanh toán và kiện hàng theo shop
    return executeCheckout(this.deps, clientId, dto);
  }

  // Mua lại các sản phẩm từ một hoặc nhiều đơn hàng cũ bằng cách thêm lại vào giỏ hàng
  reorder(clientId: string, rawOrderIds: string[]) {
    // Trả về kết quả mua lại gồm các mặt hàng đã thêm vào giỏ và danh sách mặt hàng bị bỏ qua (nếu hết hàng)
    return executeReorder(this.deps, clientId, rawOrderIds);
  }

  // Lấy danh sách tất cả đơn hàng của khách hàng đang đăng nhập
  listMine(clientId: string) {
    // Trả về mảng đơn hàng thuộc về khách hàng kèm chi tiết sản phẩm và trạng thái thanh toán
    return listClientOrders(this.prisma, clientId);
  }

  // Lấy danh sách đơn hàng có chứa sản phẩm thuộc về một vendor (đã ẩn thông tin nhạy cảm của khách)
  listForVendor(vendorId: string) {
    // Trả về mảng đơn hàng trong phạm vi của vendor
    return listVendorScopedOrders(this.prisma, vendorId);
  }

  // Lấy danh sách kiện hàng con (VendorOrder) cần đóng gói và bàn giao của vendor
  listVendorOrders(vendorId: string) {
    // Trả về mảng kiện hàng thuộc vendor kèm sản phẩm và vận đơn liên quan
    return listVendorParcels(this.prisma, vendorId);
  }

  // Cập nhật trạng thái xử lý của kiện hàng thuộc vendor (xác nhận, đóng gói, sẵn sàng lấy hàng...)
  updateVendorOrderStatus(
    id: string,
    dto: UpdateVendorOrderStatusDto,
    user: UserInfo,
  ) {
    // Trả về kiện hàng vendor sau khi đã cập nhật trạng thái và đồng bộ đơn hàng tổng
    return executeUpdateVendorOrderStatus(this.deps, id, dto, user);
  }

  // Lấy danh sách toàn bộ đơn hàng có phân trang và bộ lọc dành cho admin/nhân viên
  listAll(query: GetOrdersPaginationDto, user?: UserInfo) {
    // Trả về dữ liệu phân trang danh sách đơn hàng theo quyền truy cập của người dùng
    return listAllOrders(this.prisma, query, user);
  }

  // Lấy chi tiết một đơn hàng theo id và kiểm tra quyền xem của người dùng hiện tại
  getById(
    id: string,
    user: UserInfo,
    prefetchedEmployee?: {
      id?: string;
      fullName?: string;
      employeeCode?: string;
      department: string | null;
      permissions?: Prisma.JsonValue | null;
      assignedOrderScope: string;
    } | null,
  ) {
    // Trả về thông tin chi tiết đầy đủ của đơn hàng (ẩn thông tin khách nếu là vendor)
    return getOrderById(this.prisma, id, user, prefetchedEmployee);
  }

  // Cập nhật trạng thái đơn hàng tổng (xác nhận, giao hàng, hoàn tất, hủy và hoàn tồn kho/voucher)
  updateStatus(
    id: string,
    dto: UpdateOrderStatusDto,
    user: UserInfo,
    options?: { allowCourierReturn?: boolean },
  ) {
    // Trả về bản ghi đơn hàng sau khi cập nhật trạng thái thành công
    return executeUpdateOrderStatus(this.deps, id, dto, user, options);
  }

  // Khách hàng gửi yêu cầu hoàn tiền cho đơn hàng đã thanh toán
  requestRefund(id: string, reason: string | undefined, user: UserInfo) {
    // Trả về thông tin đơn hàng đã ghi nhận yêu cầu hoàn tiền
    return requestOrderRefund(this.deps, id, reason, user);
  }

  // Admin hoặc nhân viên có quyền duyệt hoặc từ chối yêu cầu hoàn tiền của đơn hàng
  decideRefundRequest(
    id: string,
    dto: { action: 'approve' | 'reject'; note?: string },
    user: UserInfo,
  ) {
    // Trả về thông tin đơn hàng sau khi cập nhật kết quả xét duyệt hoàn tiền
    return decideOrderRefundRequest(this.deps, id, dto, user);
  }

  // Gửi khảo sát sau mua hàng trong transaction khi đơn hàng vừa chuyển sang hoàn tất
  deliverOrderCompletedSurveys(tx: Prisma.TransactionClient, orderId: string) {
    // Trả về danh sách thông báo khảo sát vừa được tạo để gửi realtime sau khi commit
    return this.surveysService.deliverForOrder(
      tx,
      orderId,
      SurveyTriggerType.after_order_completed,
    );
  }

  // Phát sự kiện realtime thông báo khảo sát tới khách hàng sau khi transaction đơn hàng đã commit
  emitSurveyNotifications(
    notifications: Awaited<ReturnType<SurveysService['deliverForOrder']>>,
  ) {
    this.surveysService.emitNotifications(notifications);
  }

  // Tìm nhân viên xử lý đơn phù hợp nhất (ưu tiên người đang có ít đơn nhất)
  findBestHandlingEmployee(
    tx?: Prisma.TransactionClient,
    excludeEmployeeId?: string,
  ) {
    // Trả về nhân viên xử lý đơn được chọn hoặc null nếu không có nhân viên khả dụng
    return findBestHandlingEmployee(this.prisma, tx, excludeEmployeeId);
  }

  // Tìm nhân viên xử lý sự cố/ngoại lệ phù hợp nhất
  findBestExceptionEmployee(tx?: Prisma.TransactionClient) {
    // Trả về nhân viên bộ phận xử lý sự cố phù hợp nhất hoặc null
    return findBestExceptionEmployee(this.prisma, tx);
  }

  // Tìm nhân viên giao hàng (shipper) ít tải nhất để phân công vận đơn
  findBestShipperEmployee(
    tx?: Prisma.TransactionClient,
    excludeEmployeeId?: string,
    preferExcludeIds?: string[],
    extraLoadMap?: Map<string, number>,
  ) {
    // Trả về nhân viên giao hàng phù hợp nhất hoặc null nếu không có người khả dụng
    return findBestShipperEmployee(
      this.prisma,
      tx,
      excludeEmployeeId,
      preferExcludeIds,
      extraLoadMap,
    );
  }

  // Phân công thủ công một đơn hàng cho nhân viên cụ thể
  assignOrder(id: string, dto: AssignOrderDto, user: UserInfo) {
    // Trả về đơn hàng sau khi đã gán nhân viên phụ trách
    return assignOrderToEmployee(this.deps, id, dto, user);
  }

  // Tự động phân công một đơn hàng cho nhân viên phù hợp theo loại bộ phận
  autoAssignOrder(
    id: string,
    user: UserInfo,
    departmentType?: 'handling' | 'shipping' | 'exception',
  ) {
    // Trả về kết quả phân công tự động kèm thông tin đơn hàng và nhân viên được giao
    return autoAssignSingleOrder(this.deps, id, user, departmentType);
  }

  // Tự động phân công hàng loạt toàn bộ các đơn hàng chưa có người phụ trách
  autoAssignAll(user: UserInfo) {
    // Trả về báo cáo tổng hợp số lượng đơn đã được phân công tự động
    return autoAssignAllOrders(this.deps, user);
  }
}
