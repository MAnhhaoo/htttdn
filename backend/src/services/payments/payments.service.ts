import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '../../errors/http.error';
import { OrderStatus, PaymentMethod, PaymentStatus } from '@prisma/client';

import type { UserInfo } from '../../types/auth.types';
import { PrismaService } from '../../config/database.config';
import { PRODUCT_VARIANT_SUMMARY_SELECT } from '../../models/prisma-selects.model';
import { RealtimeService } from '../../realtime/realtime.service';
import { UpdatePaymentStatusDto } from '../../validators/payment.validator';

const paymentInclude = {
  order: {
    include: {
      details: {
        include: {
          productVariant: {
            select: PRODUCT_VARIANT_SUMMARY_SELECT,
          },
        },
      },
    },
  },
};

const paymentListInclude = {
  order: {
    select: {
      id: true,
      orderCode: true,
      clientId: true,
      status: true,
      totalAmount: true,
      receiverName: true,
      createdAt: true,
    },
  },
};

// Service xử lý nghiệp vụ thanh toán đơn hàng, kiểm tra chuyển trạng thái và phát realtime
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  // Lấy danh sách giao dịch thanh toán có phân trang dành cho quản trị
  listAll(page?: number, itemPerPage?: number) {
    // Giới hạn kích thước trang từ 1 đến 200 bản ghi
    const take = Math.min(Math.max(Number(itemPerPage) || 100, 1), 200);
    const skip = page && page > 1 ? (page - 1) * take : 0;
    // Trả về danh sách thanh toán mới nhất kèm thông tin tóm tắt đơn hàng
    return this.prisma.extended.payment.findMany({
      include: paymentListInclude,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    });
  }

  // Lấy thông tin thanh toán theo mã đơn hàng và kiểm tra quyền truy cập
  async getByOrder(orderId: string, user: UserInfo) {
    const payment = await this.prisma.extended.payment.findUnique({
      where: { orderId },
      include: paymentInclude,
    });
    if (!payment) throw new NotFoundException('Thanh toán không tồn tại');
    this.assertAccess(payment.order, user);
    // Nếu người xem là vendor thì ẩn thông tin cá nhân người nhận và chỉ giữ sản phẩm của shop đó
    if (user.role === 'vendor') {
      // Trả về thông tin thanh toán đã che dữ liệu nhạy cảm của khách hàng cho vendor
      return {
        ...payment,
        order: {
          ...payment.order,
          receiverName: 'Khách hàng MIVA (Bảo mật)',
          receiverPhone: '09******** (Bảo mật sàn MIVA)',
          shippingAddress: 'Địa chỉ người nhận được bảo mật bởi sàn MIVA',
          details: (payment.order.details || []).filter(
            (d) =>
              d.productVariant?.productColor?.product?.vendorId === user.userID,
          ),
        },
      };
    }
    // Trả về đầy đủ thông tin thanh toán của đơn hàng
    return payment;
  }

  // Giả lập kết quả thanh toán online (thành công hoặc thất bại) cho môi trường dev/demo
  async processDemoPayment(id: string, success: boolean, user: UserInfo) {
    // Chặn cổng thanh toán thử nghiệm trên production trừ khi bật cờ ENABLE_DEMO_PAYMENT
    if (
      process.env.NODE_ENV === 'production' &&
      process.env.ENABLE_DEMO_PAYMENT !== 'true'
    ) {
      throw new ForbiddenException(
        'Cổng thanh toán thử nghiệm đã bị khóa trên môi trường production',
      );
    }
    const payment = await this.prisma.extended.payment.findUnique({
      where: { id },
      include: paymentInclude,
    });
    if (!payment) throw new NotFoundException('Thanh toán không tồn tại');
    if (payment.order.clientId !== user.userID)
      throw new ForbiddenException(
        'Bạn không có quyền thanh toán đơn hàng này',
      );
    if (payment.method === PaymentMethod.cod)
      throw new BadRequestException('Đơn COD được thanh toán khi giao hàng');
    // Chuyển sang cập nhật trạng thái paid hoặc failed và trả về bản ghi thanh toán mới
    return this.updateStatus(id, {
      status: success ? PaymentStatus.paid : PaymentStatus.failed,
    });
  }

  // Cập nhật trạng thái thanh toán theo đúng luật chuyển trạng thái và phát sự kiện realtime
  async updateStatus(id: string, dto: UpdatePaymentStatusDto) {
    const current = await this.prisma.extended.payment.findUnique({
      where: { id },
      include: paymentInclude,
    });
    if (!current) throw new NotFoundException('Thanh toán không tồn tại');
    // Nếu trạng thái không thay đổi thì trả về luôn bản ghi hiện tại
    if (current.status === dto.status) return current;
    // Bảng quy định các bước chuyển trạng thái thanh toán hợp lệ
    const transitions: Record<PaymentStatus, PaymentStatus[]> = {
      pending: ['paid', 'failed', 'cancelled'],
      failed: ['pending', 'paid', 'cancelled'],
      paid: ['refunded'],
      cancelled: [],
      refunded: [],
    };
    if (!transitions[current.status].includes(dto.status))
      throw new BadRequestException(
        'Không thể chuyển trạng thái thanh toán này',
      );
    if (
      current.order.status === OrderStatus.cancelled &&
      dto.status === PaymentStatus.paid
    ) {
      throw new BadRequestException('Không thể thanh toán đơn đã hủy');
    }
    // Giữ trạng thái thanh toán đồng bộ với đơn hàng
    if (
      dto.status === PaymentStatus.cancelled &&
      current.order.status !== OrderStatus.cancelled
    ) {
      throw new BadRequestException(
        'Chỉ hủy thanh toán khi đơn hàng đã hủy. Hãy hủy đơn hàng để hệ thống tự đồng bộ thanh toán, voucher và tồn kho',
      );
    }
    if (
      dto.status === PaymentStatus.paid &&
      current.method === PaymentMethod.cod &&
      current.order.status !== OrderStatus.shipping &&
      current.order.status !== OrderStatus.completed
    ) {
      throw new BadRequestException(
        'Đơn COD chỉ được xác nhận đã thanh toán khi đang giao hoặc đã hoàn tất',
      );
    }
    // Cập nhật có điều kiện trạng thái cũ (optimistic lock) để tránh ghi đè đồng thời
    const now = new Date();
    const claimed = await this.prisma.extended.payment.updateMany({
      where: { id, status: current.status },
      data: {
        ...dto,
        paidAt: dto.status === PaymentStatus.paid ? now : undefined,
        failedAt:
          dto.status === PaymentStatus.failed
            ? now
            : dto.status === PaymentStatus.paid
              ? null
              : undefined,
      },
    });
    if (!claimed.count) {
      throw new ConflictException(
        'Trạng thái thanh toán vừa thay đổi, vui lòng tải lại và thử lại',
      );
    }
    const payment = await this.prisma.extended.payment.findUnique({
      where: { id },
      include: paymentInclude,
    });
    if (!payment) throw new NotFoundException('Thanh toán không tồn tại');
    // Thông báo realtime cho khách hàng, admin, nhân viên và các vendor liên quan
    const payload = {
      paymentId: payment.id,
      orderId: payment.orderId,
      status: payment.status,
    };
    this.realtime.emitToUser(
      payment.order.clientId,
      'payment:updated',
      payload,
    );
    this.realtime.emitToAdmins('payment:updated', payload);
    this.realtime.emitToEmployees('payment:updated', payload);
    for (const vendorId of new Set(
      payment.order.details.map(
        (item) => item.productVariant.productColor.product.vendorId,
      ),
    )) {
      if (vendorId)
        this.realtime.emitToVendor(vendorId, 'payment:updated', payload);
    }
    // Trả về bản ghi thanh toán đầy đủ sau khi đã cập nhật
    return payment;
  }

  // Kiểm tra người dùng có quyền xem giao dịch thanh toán của đơn hàng hay không
  private assertAccess(
    order: {
      clientId: string;
      details: Array<{
        productVariant: {
          productColor: { product: { vendorId: string | null } };
        };
      }>;
    },
    user: UserInfo,
  ) {
    // Admin hoặc chính khách hàng mua đơn luôn được phép xem
    if (user.role === 'admin' || order.clientId === user.userID) return;
    const ownsProduct = order.details.some(
      (item) =>
        item.productVariant.productColor.product.vendorId === user.userID,
    );
    if (user.role !== 'vendor' || !ownsProduct) {
      throw new ForbiddenException('Bạn không có quyền xem thanh toán này');
    }
  }
}
