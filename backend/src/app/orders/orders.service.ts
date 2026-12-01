import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  ProductStatus,
  ShipmentStatus,
  SurveyResponseStatus,
  SurveyTriggerType,
  VendorOrderStatus,
  VoucherScope,
  VoucherStatus,
} from '@prisma/client';

import type { UserInfo } from 'src/common/decorators/user.decorator';
import { PrismaService } from 'src/common/prisma/prisma.service';
import {
  CARRIER_SUMMARY_SELECT,
  EMPLOYEE_ACTOR_SELECT,
  PRODUCT_VARIANT_SUMMARY_SELECT,
  VENDOR_SUMMARY_SELECT,
} from 'src/common/prisma/prisma-selects.const';
import {
  formatPaginatedList,
  normalizePagination,
} from 'src/common/utils/paginaton-util/pagintion-util.service';
import {
  NotificationsService,
  ORDER_STATUS_LABELS,
  type OrderNotificationInput,
  VENDOR_ORDER_STATUS_LABELS,
} from 'src/app/notifications/notifications.service';
import { RealtimeService } from 'src/app/realtime/realtime.service';
import { SurveysService } from 'src/app/surveys/surveys.service';
import { VouchersService } from 'src/app/vouchers/vouchers.service';
import { CheckoutDto, PreviewCheckoutDto } from './dto/checkout.dto';
import {
  UpdateOrderStatusDto,
  UpdateVendorOrderStatusDto,
} from './dto/update-order-status.dto';
import { AssignOrderDto } from './dto/assign-order.dto';
import { GetOrdersPaginationDto } from './dto/get-order.dto';
import {
  DEPARTMENT_KEYWORDS,
  isExceptionDept,
  isHandlingDept,
  isShippingDept,
  loadShipperPoolWithLoads,
  pickNextShipperFromPool,
} from './order-assignment.helper';
import { randomBytes } from 'crypto';

export { DEPARTMENT_KEYWORDS };

/**
 * Hậu tố ngẫu nhiên 8 ký tự hex cho mã kiện/vận đơn (VO-/SHIP-yyyymm-XXXXXXXX).
 * Mã cũ chỉ có 4 chữ số (9000 giá trị/tháng) nên dễ trùng cột UNIQUE.
 */
const uniqueCodeSuffix = () => randomBytes(4).toString('hex').toUpperCase();

const getYearMonth = (date = new Date()) =>
  `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}`;

/**
 * [ĐỌC DATABASE - CẤU HÌNH JOIN HÓA ĐƠN & CHI TIẾT HÓA ĐƠN]
 * Chỉ định các bảng liên kết cần đọc cùng bảng Order (Hóa đơn):
 * - client: Thông tin khách hàng mua
 * - details: Chi tiết hóa đơn (OrderDetail: số lượng, đơn giá, tên SP, biến thể, màu, size)
 * - payment: Thông tin thanh toán (Payment)
 * - voucherDetails: Chi tiết các mã khuyến mãi đã áp dụng cho hóa đơn (VoucherDetail -> Voucher)
 * - vendorOrders: Kiện hàng theo từng shop
 * - shipments: Vận đơn & nhân viên bưu tá phụ trách (carrier -> Employee)
 * - statusHistory: Lịch sử xử lý hóa đơn của Admin / Nhân viên (employee -> Employee)
 */
const orderInclude = {
  client: {
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      avatarUrl: true,
    },
  },
  assignedEmployee: {
    select: EMPLOYEE_ACTOR_SELECT,
  },
  details: {
    include: {
      productVariant: {
        select: PRODUCT_VARIANT_SUMMARY_SELECT,
      },
      review: true,
    },
  },
  payment: true,
  voucherDetails: {
    where: { productId: null },
    include: { voucher: true },
    orderBy: { sequence: 'asc' as const },
  },
  vendorOrders: {
    include: {
      vendor: {
        select: VENDOR_SUMMARY_SELECT,
      },
    },
  },
  shipments: {
    include: {
      events: { orderBy: { createdAt: 'asc' as const } },
      carrier: {
        select: CARRIER_SUMMARY_SELECT,
      },
    },
  },
  statusHistory: {
    include: {
      admin: { select: { id: true, fullName: true, email: true } },
      employee: {
        select: EMPLOYEE_ACTOR_SELECT,
      },
      vendor: { select: { id: true, storeName: true, fullName: true } },
      client: { select: { id: true, fullName: true } },
    },
    orderBy: { createdAt: 'asc' as const },
  },
};

const orderListInclude = {
  ...orderInclude,
  shipments: {
    include: {
      events: { orderBy: { createdAt: 'desc' as const }, take: 3 },
      carrier: {
        select: CARRIER_SUMMARY_SELECT,
      },
    },
  },
  statusHistory: {
    include: {
      admin: { select: { id: true, fullName: true, email: true } },
      employee: {
        select: EMPLOYEE_ACTOR_SELECT,
      },
      vendor: { select: { id: true, storeName: true, fullName: true } },
      client: { select: { id: true, fullName: true } },
    },
    orderBy: { createdAt: 'asc' as const },
    take: 25,
  },
};

const surveyPromptSelect = {
  id: true,
  orderId: true,
  status: true,
  createdAt: true,
  survey: {
    select: {
      id: true,
      title: true,
      description: true,
      imageUrl: true,
      startDate: true,
      endDate: true,
      admin: { select: { id: true } },
      vendor: { select: { id: true } },
      questions: {
        where: { deletedAt: null },
        orderBy: { position: 'asc' as const },
        select: {
          id: true,
          question: true,
          type: true,
          required: true,
          position: true,
          options: {
            where: { deletedAt: null },
            orderBy: { position: 'asc' as const },
            select: { id: true, content: true, position: true },
          },
        },
      },
    },
  },
} satisfies Prisma.SurveyResponseSelect;

const transitions: Record<OrderStatus, OrderStatus[]> = {
  pending: [OrderStatus.confirmed, OrderStatus.cancelled],
  confirmed: [OrderStatus.processing, OrderStatus.cancelled],
  processing: [OrderStatus.shipping, OrderStatus.cancelled],
  shipping: [OrderStatus.completed, OrderStatus.cancelled],
  completed: [],
  cancelled: [],
};

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vouchersService: VouchersService,
    private readonly realtime: RealtimeService,
    private readonly surveysService: SurveysService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  private async createShipmentWithInitialEvent(
    db: Prisma.TransactionClient,
    params: {
      orderId: string;
      vendorOrderId?: string;
      carrierId: string | null;
      status: ShipmentStatus;
      shippingAddress: string | null;
      receiverName: string | null;
      receiverPhone: string | null;
      notes: string;
      eventLocation?: string;
      eventDescription?: string;
      actorRole?: string;
      actorId?: string;
      yearMonth?: string;
    },
  ) {
    const tracking = `SHIP-${params.yearMonth || getYearMonth()}-${uniqueCodeSuffix()}`;
    const shipment = await db.shipment.create({
      data: {
        trackingNumber: tracking,
        orderId: params.orderId,
        vendorOrderId: params.vendorOrderId,
        carrierId: params.carrierId,
        carrierType: 'employee',
        status: params.status,
        shippingAddress: params.shippingAddress,
        receiverName: params.receiverName,
        receiverPhone: params.receiverPhone,
        notes: params.notes,
        ...(params.eventDescription
          ? {
              events: {
                create: {
                  status: params.status,
                  location:
                    params.eventLocation || 'Trung tâm điều phối MIVA Hub',
                  description: params.eventDescription,
                  actorRole: params.actorRole || 'system',
                  ...(params.actorId ? { actorId: params.actorId } : {}),
                },
              },
            }
          : {}),
      },
    });

    return shipment;
  }

  private async prepareCheckout(
    tx: Prisma.TransactionClient,
    clientId: string,
    dto: PreviewCheckoutDto,
  ) {
    const cart = await tx.cart.findUnique({
      where: { clientId },
      include: {
        items: {
          where: { deletedAt: null },
          include: {
            productVariant: {
              select: PRODUCT_VARIANT_SUMMARY_SELECT,
            },
          },
        },
      },
    });
    if (!cart?.items.length)
      throw new BadRequestException('Giỏ hàng đang trống');
    let targetItems = cart.items;
    if (dto.cartItemIds?.length) {
      targetItems = cart.items.filter((item) =>
        dto.cartItemIds!.includes(item.id),
      );
      if (new Set(dto.cartItemIds).size !== targetItems.length)
        throw new BadRequestException(
          'Sản phẩm trong giỏ đã thay đổi, vui lòng chọn lại',
        );
    } else if (dto.vendorId) {
      targetItems = cart.items.filter(
        (item) =>
          item.productVariant.productColor.product.vendorId === dto.vendorId,
      );
    }
    if (!targetItems.length)
      throw new BadRequestException(
        'Không tìm thấy sản phẩm hợp lệ để đặt hàng',
      );
    const vendorGroups = new Map<string, typeof targetItems>();
    for (const item of targetItems) {
      const vendorId =
        item.productVariant.productColor.product.vendorId || 'platform';
      vendorGroups.set(vendorId, [...(vendorGroups.get(vendorId) || []), item]);
    }
    const codesByVendor = new Map<string, string[]>();
    for (const selection of dto.voucherSelections || []) {
      if (
        !vendorGroups.has(selection.vendorId) ||
        codesByVendor.has(selection.vendorId)
      )
        throw new BadRequestException(
          'Lựa chọn voucher không khớp cửa hàng trong giỏ',
        );
      codesByVendor.set(
        selection.vendorId,
        selection.codes.map((code) => code.trim().toUpperCase()),
      );
    }
    const platformCodesFromDto = (dto.voucherCodes || []).map((code) =>
      code.trim().toUpperCase(),
    );
    const requestedCodes = [
      ...new Set([
        ...[...codesByVendor.values()].flat(),
        ...platformCodesFromDto,
      ]),
    ];
    if (
      !dto.voucherSelections &&
      new Set(requestedCodes).size !== requestedCodes.length
    )
      throw new BadRequestException('Voucher bị trùng lặp');
    if (requestedCodes.length) {
      const vouchers = await tx.voucher.findMany({
        where: { code: { in: requestedCodes }, deletedAt: null },
        select: {
          code: true,
          scope: true,
          vendorId: true,
          details: {
            where: {
              productId: { not: null },
              orderId: null,
              reversedAt: null,
            },
            select: { productId: true },
          },
        },
      });
      if (vouchers.length !== requestedCodes.length)
        throw new BadRequestException('Voucher không tồn tại');
      for (const pCode of platformCodesFromDto) {
        const v = vouchers.find((voucher) => voucher.code === pCode);
        if (v && v.scope !== VoucherScope.platform) {
          throw new BadRequestException(
            `Mã ${pCode} không phải là mã giảm giá toàn sàn`,
          );
        }
      }

      const pickBestVendorForPlatformVoucher = (
        voucher: (typeof vouchers)[number],
      ) => {
        const restrictedIds = new Set(
          (voucher.details || [])
            .map((d) => d.productId)
            .filter((pid): pid is string => Boolean(pid)),
        );
        let bestVendorId: string | null = null;
        let bestEligibleSubtotal = -1;
        for (const [vId, items] of vendorGroups.entries()) {
          const existingCodes = codesByVendor.get(vId) || [];
          const alreadyHasPlatform = existingCodes.some((c) =>
            vouchers.some(
              (v) => v.code === c && v.scope === VoucherScope.platform,
            ),
          );
          if (alreadyHasPlatform && !existingCodes.includes(voucher.code)) {
            continue;
          }
          const eligibleSubtotal = items.reduce((sum, item) => {
            const pId = item.productVariant.productColor.product.id;
            if (restrictedIds.size > 0 && !restrictedIds.has(pId)) {
              return sum;
            }
            return sum + Number(item.productVariant.price) * item.quantity;
          }, 0);
          if (eligibleSubtotal > 0 && eligibleSubtotal > bestEligibleSubtotal) {
            bestEligibleSubtotal = eligibleSubtotal;
            bestVendorId = vId;
          }
        }
        return bestVendorId;
      };

      for (const [vendorId] of vendorGroups) {
        const codes = dto.voucherSelections
          ? codesByVendor.get(vendorId) || []
          : vouchers
              .filter((voucher) => voucher.vendorId === vendorId)
              .map((voucher) => voucher.code);

        if (
          codes.some(
            (code) =>
              !vouchers.some(
                (voucher) =>
                  voucher.code === code &&
                  (voucher.scope === VoucherScope.platform ||
                    voucher.vendorId === vendorId),
              ),
          )
        )
          throw new BadRequestException(
            'Voucher không áp dụng cho cửa hàng được chọn',
          );
        codesByVendor.set(vendorId, codes);
      }

      const platformVouchersToAssign = vouchers.filter(
        (v) =>
          v.scope === VoucherScope.platform &&
          ![...codesByVendor.values()].some((cList) => cList.includes(v.code)),
      );
      for (const pVoucher of platformVouchersToAssign) {
        const targetVendorId = pickBestVendorForPlatformVoucher(pVoucher);
        if (targetVendorId) {
          const prev = codesByVendor.get(targetVendorId) || [];
          if (!prev.includes(pVoucher.code)) {
            codesByVendor.set(targetVendorId, [...prev, pVoucher.code]);
          }
        }
      }

      if (
        requestedCodes.some(
          (code) =>
            ![...codesByVendor.values()].some((codes) => codes.includes(code)),
        )
      )
        throw new BadRequestException(
          'Voucher không áp dụng cho các sản phẩm đã chọn',
        );
    }
    return { cartId: cart.id, targetItems, vendorGroups, codesByVendor };
  }

  async previewCheckout(clientId: string, dto: PreviewCheckoutDto) {
    return this.prisma.extendedTransaction(
      async (tx) => {
        const { vendorGroups, codesByVendor } = await this.prepareCheckout(
          tx,
          clientId,
          dto,
        );
        const plannedUses = new Map<string, number>();
        const packages: Array<{
          vendorId: string;
          subtotalAmount: Prisma.Decimal;
          discountAmount: Prisma.Decimal;
          totalAmount: Prisma.Decimal;
          applications: unknown[];
        }> = [];
        for (const [vendorId, items] of vendorGroups) {
          const calculated = await this.vouchersService.calculate(
            codesByVendor.get(vendorId) || [],
            clientId,
            items.map((item) => ({
              productVariantId: item.productVariantId,
              quantity: item.quantity,
            })),
            tx,
            plannedUses,
          );
          packages.push({
            vendorId,
            subtotalAmount: calculated.subtotalAmount,
            discountAmount: calculated.discountAmount,
            totalAmount: calculated.totalAmount,
            applications: calculated.applications,
          });
        }
        return {
          packages,
          subtotalAmount: packages.reduce(
            (sum, pack) => sum.plus(pack.subtotalAmount),
            new Prisma.Decimal(0),
          ),
          discountAmount: packages.reduce(
            (sum, pack) => sum.plus(pack.discountAmount),
            new Prisma.Decimal(0),
          ),
          totalAmount: packages.reduce(
            (sum, pack) => sum.plus(pack.totalAmount),
            new Prisma.Decimal(0),
          ),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async checkout(clientId: string, dto: CheckoutDto) {
    let result: { orderIds: string[]; surveyNotifications: any[] } | undefined;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        result = await this.prisma.extendedTransaction(
          async (tx) => {
            const { cartId, targetItems, vendorGroups, codesByVendor } =
              await this.prepareCheckout(tx, clientId, dto);

            const createdOrders: any[] = [];
            const allSurveyNotifications: any[] = [];
            const yearMonth = getYearMonth();
            // 1 đơn hàng lớn (nhiều đơn hàng nhỏ cùng lượt đặt) chỉ giao cho 1 điều phối viên duy nhất;
            // nhân viên giao hàng (bưu tá) được phân công riêng cho từng đơn hàng nhỏ.
            const [sharedHandlingEmp, shipperPool] = await Promise.all([
              this.findBestHandlingEmployee(tx),
              loadShipperPoolWithLoads(tx),
            ]);

            const createdOrderSummaries: Array<{
              id: string;
              totalAmount: Prisma.Decimal;
            }> = [];

            for (const [vId, vendorItems] of vendorGroups.entries()) {
              const calculated = await this.vouchersService.calculate(
                codesByVendor.get(vId) || [],
                clientId,
                vendorItems.map((item) => ({
                  productVariantId: item.productVariantId,
                  quantity: item.quantity,
                })),
                tx,
              );

              // Create dedicated Order for this vendor
              const order = await tx.order.create({
                data: {
                  clientId,
                  assignedEmployeeId: sharedHandlingEmp?.id ?? null,
                  subtotalAmount: calculated.subtotalAmount,
                  discountAmount: calculated.discountAmount,
                  shippingFee: 0,
                  totalAmount: calculated.totalAmount,
                  receiverName: dto.receiverName,
                  receiverPhone: dto.receiverPhone,
                  shippingAddress: dto.shippingAddress,
                  notes: dto.notes,
                },
              });

              // Immediately create VendorOrder BEFORE OrderDetail so vendorOrderId is linked in 1 insert
              let vOrder: { id: string } | null = null;
              if (vId !== 'platform') {
                const randomCode = uniqueCodeSuffix();
                vOrder = await tx.vendorOrder.create({
                  data: {
                    orderId: order.id,
                    vendorId: vId,
                    vendorOrderCode: `VO-${yearMonth}-${randomCode}`,
                    subtotalAmount: calculated.subtotalAmount,
                    shippingFee: 0,
                    totalAmount: calculated.totalAmount,
                    status: VendorOrderStatus.pending,
                    notes: 'Kiện hàng đóng gói riêng cho gian hàng đối tác',
                  },
                  select: { id: true },
                });
              }

              // Atomic decrement variant stock in parallel, then batch-insert OrderDetail rows
              await Promise.all(
                calculated.items.map(async (item) => {
                  const changed = await tx.productVariant.updateMany({
                    where: {
                      id: item.productVariantId,
                      deletedAt: null,
                      stock: { gte: item.quantity },
                    },
                    data: { stock: { decrement: item.quantity } },
                  });
                  if (!changed.count) {
                    throw new ConflictException(
                      `Sản phẩm "${item.variant.productColor.product.name}" vừa thay đổi tồn kho, vui lòng thử lại`,
                    );
                  }
                }),
              );

              if (calculated.items.length > 0) {
                await tx.orderDetail.createMany({
                  data: calculated.items.map((item) => ({
                    orderId: order.id,
                    vendorOrderId: vOrder?.id ?? null,
                    productVariantId: item.productVariantId,
                    quantity: item.quantity,
                    price: item.variant.price,
                    productName: item.variant.productColor.product.name,
                    colorName: item.variant.productColor.color,
                    sizeName: item.variant.size,
                    imageUrl: item.variant.productColor.imageUrls[0],
                  })),
                });
              }

              // [GHI DATABASE - ÁP DỤNG KHUYẾN MÃI CHO HÓA ĐƠN (YÊU CẦU 1 & 3)]:
              // Cập nhật nguyên tử số lượt đã dùng (usedQuantity + 1) trên bảng Voucher
              // và lưu lịch sử áp dụng mã giảm giá vào bảng VoucherDetail gắn với orderId.
              if (calculated.applications.length > 0) {
                await Promise.all(
                  calculated.applications.map(async (application) => {
                    const reserved = await tx.voucher.updateMany({
                      where: {
                        id: application.voucherId,
                        usedQuantity: application.expectedUsedQuantity,
                        quantity: { gt: application.expectedUsedQuantity },
                        status: 'active',
                      },
                      data: { usedQuantity: { increment: 1 } },
                    });
                    if (!reserved.count) {
                      throw new ConflictException(
                        'Voucher vừa hết lượt sử dụng',
                      );
                    }
                  }),
                );

                await tx.voucherDetail.createMany({
                  data: calculated.applications.map((application) => ({
                    voucherId: application.voucherId,
                    orderId: order.id,
                    eligibleAmount: application.eligibleAmount,
                    discountAmount: application.discountAmount,
                    sequence: application.sequence,
                  })),
                });
              }

              // 1. Dùng chung 1 Điều phối viên (Bộ phận Điều phối & Liên kết Vendor) cho tất cả đơn hàng nhỏ trong lượt đặt
              const handlingEmp = sharedHandlingEmp;
              // 2. Phân công Bưu tá (Phòng Vận chuyển & Giao nhận) riêng cho từng đơn hàng nhỏ từ pool đã nạp sẵn
              const shipperEmp = pickNextShipperFromPool(shipperPool, {
                excludeEmployeeId: handlingEmp?.id,
              });

              const statusHistoryRows: Prisma.OrderStatusHistoryCreateManyInput[] =
                [
                  {
                    orderId: order.id,
                    clientId,
                    toStatus: OrderStatus.pending,
                  },
                ];
              if (handlingEmp) {
                statusHistoryRows.push({
                  orderId: order.id,
                  employeeId: handlingEmp.id,
                  fromStatus: OrderStatus.pending,
                  toStatus: OrderStatus.pending,
                  note: `[Phân công tiếp nhận] Chuyên viên [${handlingEmp.fullName} / ${handlingEmp.employeeCode}] (${handlingEmp.department}) tiếp nhận đơn hàng để đối soát, xác nhận và chuyển giao cho Vendor`,
                });
              }
              if (shipperEmp) {
                statusHistoryRows.push({
                  orderId: order.id,
                  employeeId: shipperEmp.id,
                  fromStatus: OrderStatus.pending,
                  toStatus: OrderStatus.pending,
                  note: `[Tự động phân công] Bưu tá [${shipperEmp.fullName} / ${shipperEmp.employeeCode}] (Phòng Vận chuyển & Giao nhận) phụ trách giao nhận đơn hàng`,
                });
              }

              // Run independent order writes in parallel inside tx
              await Promise.all([
                tx.payment.create({
                  data: {
                    orderId: order.id,
                    method: dto.paymentMethod,
                    amount: calculated.totalAmount,
                  },
                }),
                tx.orderStatusHistory.createMany({
                  data: statusHistoryRows,
                }),
                this.createShipmentWithInitialEvent(tx, {
                  yearMonth,
                  orderId: order.id,
                  vendorOrderId: vOrder ? vOrder.id : undefined,
                  carrierId: shipperEmp ? shipperEmp.id : null,
                  status: shipperEmp
                    ? ShipmentStatus.assigned
                    : ShipmentStatus.pending,
                  shippingAddress: order.shippingAddress,
                  receiverName: order.receiverName,
                  receiverPhone: order.receiverPhone,
                  notes: shipperEmp
                    ? `Bưu tá tiếp nhận: ${shipperEmp.fullName} (${shipperEmp.employeeCode}) - Phòng Vận chuyển & Giao nhận`
                    : handlingEmp
                      ? `Chuyên viên điều phối phụ trách: ${handlingEmp.fullName} (${handlingEmp.employeeCode}) - ${handlingEmp.department}.`
                      : 'Kiện hàng đang chờ tiếp nhận',
                  eventLocation: 'Trung tâm điều phối MIVA Hub',
                  eventDescription: shipperEmp
                    ? `Đơn hàng mới tạo. Hệ thống tự động phân công bưu tá [${shipperEmp.fullName} / ${shipperEmp.employeeCode}] (Phòng Vận chuyển & Giao nhận) phụ trách giao nhận kiện hàng`
                    : handlingEmp
                      ? `Đơn hàng mới tạo. Hệ thống chuyển tới chuyên viên [${handlingEmp.fullName} / ${handlingEmp.employeeCode}] (Bộ phận Điều phối & Liên kết Vendor) tiếp nhận và kiểm duyệt`
                      : 'Đơn hàng mới tạo, chờ Bộ phận Điều phối & Liên kết Vendor tiếp nhận',
                  actorRole: 'system',
                }),
              ]);

              // Deliver survey notifications if applicable
              const surveyNotifications =
                await this.surveysService.deliverForOrder(
                  tx,
                  order.id,
                  SurveyTriggerType.after_checkout,
                );
              allSurveyNotifications.push(...surveyNotifications);

              createdOrderSummaries.push({
                id: order.id,
                totalAmount: calculated.totalAmount,
              });
            }

            // Soft-delete only the checked out cart items
            if (dto.expectedTotalAmount !== undefined) {
              const actualTotal = createdOrderSummaries.reduce(
                (sum, order) => sum.plus(order.totalAmount),
                new Prisma.Decimal(0),
              );
              if (!actualTotal.equals(dto.expectedTotalAmount))
                throw new ConflictException(
                  'Giá hoặc voucher vừa thay đổi. Vui lòng kiểm tra tổng tiền và xác nhận lại.',
                );
            }
            const checkedOutVariantIds = targetItems.map(
              (i) => i.productVariantId,
            );
            await tx.cartItem.updateMany({
              where: {
                cartId,
                productVariantId: { in: checkedOutVariantIds },
                deletedAt: null,
              },
              data: { deletedAt: new Date() },
            });

            return {
              orderIds: createdOrderSummaries.map((o) => o.id),
              surveyNotifications: allSurveyNotifications,
            };
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
        break;
      } catch (error: unknown) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2034'
        ) {
          if (attempt < 2) {
            await new Promise((resolve) =>
              setTimeout(resolve, 10 * (attempt + 1)),
            );
            continue;
          }
          throw new ConflictException(
            'Dữ liệu vừa thay đổi, vui lòng thực hiện checkout lại',
          );
        }
        throw error;
      }
    }
    if (!result)
      throw new ConflictException(
        'Dữ liệu vừa thay đổi, vui lòng thực hiện checkout lại',
      );

    // Hydrate full order payloads & pending survey prompts OUTSIDE Serializable transaction
    const [hydratedOrders, allPrompts] = await Promise.all([
      this.prisma.extended.order.findMany({
        where: { id: { in: result.orderIds } },
        include: orderInclude,
      }),
      this.prisma.extended.surveyResponse.findMany({
        where: {
          orderId: { in: result.orderIds },
          clientId,
          status: SurveyResponseStatus.pending,
        },
        select: surveyPromptSelect,
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const promptsByOrder = new Map<string, typeof allPrompts>();
    for (const p of allPrompts) {
      if (!p.orderId) continue;
      const list = promptsByOrder.get(p.orderId) || [];
      list.push(p);
      promptsByOrder.set(p.orderId, list);
    }
    const orderById = new Map(hydratedOrders.map((o) => [o.id, o]));
    const fullOrders = result.orderIds
      .map((id) => orderById.get(id))
      .filter((o): o is NonNullable<typeof o> => Boolean(o))
      .map((o) => ({ ...o, surveyPrompts: promptsByOrder.get(o.id) || [] }));

    for (const o of fullOrders) {
      this.emitOrder(o, 'order:created');
    }
    if (this.notifications) {
      const checkoutNotifs: OrderNotificationInput[] = [];
      for (const o of fullOrders) {
        const vendorIds = new Set<string>();
        for (const vo of o.vendorOrders || []) {
          if (vo.vendorId) vendorIds.add(vo.vendorId);
        }
        for (const d of o.details || []) {
          const vId = d.productVariant?.productColor?.product?.vendorId;
          if (vId) vendorIds.add(vId);
        }
        for (const vendorId of vendorIds) {
          checkoutNotifs.push({
            vendorId,
            title: `Đơn hàng mới #${o.orderCode}`,
            content: `Khách hàng ${o.receiverName || o.client?.fullName || 'MIVA'} vừa đặt đơn hàng mới #${o.orderCode}. Vui lòng kiểm tra và chuẩn bị hàng.`,
            data: {
              orderId: o.id,
              orderCode: o.orderCode,
              status: o.status,
              event: 'order_created',
            },
          });
        }
        if (o.assignedEmployeeId) {
          checkoutNotifs.push({
            employeeId: o.assignedEmployeeId,
            title: `Đơn hàng mới được phân công #${o.orderCode}`,
            content: `Bạn vừa được phân công tiếp nhận và điều phối đơn hàng #${o.orderCode}.`,
            data: {
              orderId: o.id,
              orderCode: o.orderCode,
              status: o.status,
              event: 'order_assigned',
            },
          });
        }
        const notifiedCarriers = new Set<string>();
        for (const s of o.shipments || []) {
          if (
            s.carrierId &&
            s.carrierId !== o.assignedEmployeeId &&
            !notifiedCarriers.has(s.carrierId)
          ) {
            notifiedCarriers.add(s.carrierId);
            checkoutNotifs.push({
              employeeId: s.carrierId,
              title: `Vận đơn mới #${s.trackingNumber || o.orderCode}`,
              content: `Bạn vừa được phân công phụ trách giao đơn hàng #${o.orderCode} (mã vận đơn ${s.trackingNumber}).`,
              data: {
                orderId: o.id,
                orderCode: o.orderCode,
                shipmentId: s.id,
                trackingNumber: s.trackingNumber,
                status: s.status,
                event: 'shipment_assigned',
              },
            });
          }
        }
      }
      await this.notifications.notifyOrderUpdates(checkoutNotifs);
    }
    if (
      dto.voucherCodes?.length ||
      dto.voucherSelections?.some((selection) => selection.codes.length)
    ) {
      this.realtime.emitToCatalog('voucher:updated', {});
    }
    this.surveysService.emitNotifications(result.surveyNotifications);

    return {
      ...fullOrders[0],
      orders: fullOrders,
      orderIds: fullOrders.map((o) => o.id),
      totalOrders: fullOrders.length,
    };
  }

  async reorder(clientId: string, rawOrderIds: string[]) {
    const uniqueOrderIds = [...new Set(rawOrderIds)];
    const orders = await this.prisma.extended.order.findMany({
      where: {
        id: { in: uniqueOrderIds },
        clientId,
      },
      include: {
        details: {
          include: {
            productVariant: {
              select: {
                id: true,
                stock: true,
                deletedAt: true,
                productColor: {
                  select: {
                    deletedAt: true,
                    product: {
                      select: {
                        id: true,
                        name: true,
                        vendorId: true,
                        status: true,
                        deletedAt: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
        payment: {
          select: { method: true },
        },
        voucherDetails: {
          where: { productId: null, reversedAt: null },
          include: { voucher: true },
          orderBy: { sequence: 'asc' },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    if (orders.length !== uniqueOrderIds.length) {
      throw new NotFoundException(
        'Không tìm thấy đơn hàng hoặc bạn không có quyền truy cập',
      );
    }

    const nonCompleted = orders.find((o) => o.status !== OrderStatus.completed);
    if (nonCompleted) {
      throw new BadRequestException(
        'Chỉ có thể mua lại đơn hàng đã hoàn thành',
      );
    }

    // Aggregate quantities per variant across all selected completed orders
    const variantRequests = new Map<
      string,
      {
        quantity: number;
        productName: string;
        variant: (typeof orders)[number]['details'][number]['productVariant'];
      }
    >();

    for (const order of orders) {
      for (const detail of order.details) {
        const existing = variantRequests.get(detail.productVariantId);
        if (existing) {
          existing.quantity += detail.quantity;
        } else {
          variantRequests.set(detail.productVariantId, {
            quantity: detail.quantity,
            productName:
              detail.productName ||
              detail.productVariant?.productColor?.product?.name ||
              'Sản phẩm',
            variant: detail.productVariant,
          });
        }
      }
    }

    const skippedItems: Array<{ productName: string; reason: string }> = [];
    const adjustedItems: Array<{
      productName: string;
      requested: number;
      adjusted: number;
    }> = [];
    const validItems: Array<{
      productVariantId: string;
      quantity: number;
      vendorId: string;
    }> = [];

    for (const [productVariantId, req] of variantRequests.entries()) {
      const variant = req.variant;
      const product = variant?.productColor?.product;
      const isSellable =
        Boolean(variant) &&
        !variant.deletedAt &&
        !variant.productColor.deletedAt &&
        Boolean(product) &&
        !product.deletedAt &&
        product.status === ProductStatus.active;

      if (!isSellable) {
        skippedItems.push({
          productName: req.productName,
          reason: 'Sản phẩm đã ngừng kinh doanh',
        });
        continue;
      }

      if (variant.stock <= 0) {
        skippedItems.push({
          productName: req.productName,
          reason: 'Sản phẩm hiện đã hết hàng',
        });
        continue;
      }

      const finalQty = Math.min(req.quantity, variant.stock);
      if (finalQty < req.quantity) {
        adjustedItems.push({
          productName: req.productName,
          requested: req.quantity,
          adjusted: finalQty,
        });
      }

      validItems.push({
        productVariantId,
        quantity: finalQty,
        vendorId: product.vendorId || 'platform',
      });
    }

    if (validItems.length === 0) {
      throw new BadRequestException(
        'Tất cả sản phẩm trong đơn hàng cũ hiện đã hết hàng hoặc ngừng kinh doanh',
      );
    }

    // Upsert cart & cart items with exact reorder quantities so Checkout selects only these items
    const cart = await this.prisma.extended.cart.upsert({
      where: { clientId },
      create: { clientId },
      update: { deletedAt: null },
      select: { id: true },
    });

    const cartItems = await Promise.all(
      validItems.map((item) =>
        this.prisma.extended.cartItem.upsert({
          where: {
            cartId_productVariantId: {
              cartId: cart.id,
              productVariantId: item.productVariantId,
            },
          },
          create: {
            cartId: cart.id,
            productVariantId: item.productVariantId,
            quantity: item.quantity,
          },
          update: {
            quantity: item.quantity,
            deletedAt: null,
          },
          select: { id: true },
        }),
      ),
    );

    // Check which vouchers from the previous order(s) are still valid for this client
    const now = new Date();
    const validVendorSet = new Set(validItems.map((i) => i.vendorId));
    const uniqueVouchers = new Map<
      string,
      (typeof orders)[number]['voucherDetails'][number]['voucher']
    >();
    for (const order of orders) {
      for (const vd of order.voucherDetails || []) {
        if (vd.voucher && !uniqueVouchers.has(vd.voucher.id)) {
          uniqueVouchers.set(vd.voucher.id, vd.voucher);
        }
      }
    }

    const voucherIds = [...uniqueVouchers.keys()];
    const usageGroups =
      voucherIds.length > 0
        ? await this.prisma.extended.voucherDetail.groupBy({
            by: ['voucherId'],
            where: {
              voucherId: { in: voucherIds },
              order: { clientId },
              reversedAt: null,
            },
            _count: { _all: true },
          })
        : [];
    const usedByClient = new Map<string, number>(
      usageGroups.map((g) => [g.voucherId, g._count._all ?? 0]),
    );

    const vendorVoucherMap = new Map<string, string[]>();
    let platformVoucherCode: string | null = null;
    const expiredVoucherCodes: string[] = [];

    for (const voucher of uniqueVouchers.values()) {
      const usedCount = usedByClient.get(voucher.id) ?? 0;
      const isStillValid =
        !voucher.deletedAt &&
        voucher.status === VoucherStatus.active &&
        voucher.startDate <= now &&
        voucher.endDate >= now &&
        voucher.usedQuantity < voucher.quantity &&
        usedCount < voucher.perUserLimit;

      if (!isStillValid) {
        expiredVoucherCodes.push(voucher.code);
        continue;
      }

      if (voucher.scope === VoucherScope.platform) {
        if (!platformVoucherCode) platformVoucherCode = voucher.code;
      } else if (voucher.vendorId && validVendorSet.has(voucher.vendorId)) {
        const list = vendorVoucherMap.get(voucher.vendorId) || [];
        if (list.length === 0) {
          list.push(voucher.code);
          vendorVoucherMap.set(voucher.vendorId, list);
        }
      }
    }

    const voucherSelections = Array.from(vendorVoucherMap.entries()).map(
      ([vendorId, codes]) => ({ vendorId, codes }),
    );

    const primaryOrder = orders[0];
    return {
      cartItemIds: cartItems.map((ci) => ci.id),
      paymentMethod: primaryOrder.payment?.method || PaymentMethod.cod,
      shippingSnapshot: {
        receiverName: primaryOrder.receiverName || '',
        receiverPhone: primaryOrder.receiverPhone || '',
        shippingAddress: primaryOrder.shippingAddress || '',
        notes: primaryOrder.notes || null,
      },
      voucherSelections,
      platformVoucherCode,
      warnings: {
        skippedItems,
        adjustedItems,
        expiredVoucherCodes,
      },
    };
  }

  listMine(clientId: string) {
    return this.prisma.extended.order.findMany({
      where: { clientId },
      include: orderListInclude,
      orderBy: { createdAt: 'desc' },
    });
  }

  async listForVendor(vendorId: string) {
    const { client: _omitClient, ...vendorOrderListInclude } = orderListInclude;
    const orders = await this.prisma.extended.order.findMany({
      where: {
        OR: [
          { vendorOrders: { some: { vendorId } } },
          {
            details: {
              some: {
                productVariant: { productColor: { product: { vendorId } } },
              },
            },
          },
        ],
      },
      include: {
        ...vendorOrderListInclude,
        details: {
          where: {
            productVariant: { productColor: { product: { vendorId } } },
          },
          include: orderInclude.details.include,
        },
        vendorOrders: {
          where: { vendorId },
          include: orderInclude.vendorOrders.include,
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return orders.map((o) => this.sanitizeOrderForVendor(o, vendorId));
  }

  async listVendorOrders(vendorId: string) {
    const list = await this.prisma.extended.vendorOrder.findMany({
      where: { vendorId },
      include: {
        order: {
          select: {
            id: true,
            orderCode: true,
            status: true,
            createdAt: true,
            totalAmount: true,
            notes: true,
            payment: {
              select: {
                method: true,
                status: true,
              },
            },
            statusHistory: {
              include: {
                admin: { select: { fullName: true } },
                employee: { select: { fullName: true, employeeCode: true } },
              },
              orderBy: { createdAt: 'desc' },
              take: 5,
            },
          },
        },
        details: {
          include: {
            productVariant: {
              include: {
                productColor: {
                  include: {
                    product: { select: { id: true, name: true, slug: true } },
                  },
                },
              },
            },
          },
        },
        shipment: {
          include: {
            carrier: {
              select: {
                id: true,
                fullName: true,
                phone: true,
                employeeCode: true,
              },
            },
            events: {
              orderBy: { createdAt: 'desc' },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return list.map((vo) => ({
      ...vo,
      receiverName: 'Khách hàng MIVA (Bảo mật)',
      receiverPhone: '09******** (Bảo mật sàn)',
      shippingAddress:
        'Kho vận nội bộ MIVA điều phối - Bưu tá tiếp nhận tại kho shop',
      shipment: this.maskShipmentForVendor(vo.shipment),
    }));
  }

  async updateVendorOrderStatus(
    id: string,
    dto: UpdateVendorOrderStatusDto,
    user: UserInfo,
  ) {
    const isUUID =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        id,
      );
    const vendorOrder = await this.prisma.extended.vendorOrder.findFirst({
      where: {
        OR: [
          ...(isUUID ? [{ id }, { orderId: id }] : []),
          { vendorOrderCode: id },
        ],
        vendorId: user.userID,
      },
      include: {
        details: true,
        order: {
          include: {
            vendorOrders: true,
          },
        },
        shipment: true,
      },
    });

    if (!vendorOrder) {
      throw new NotFoundException('Không tìm thấy kiện hàng của shop');
    }

    const currentStatus = vendorOrder.status;
    const newStatus = dto.status;

    // Retried requests must not repeat shipment events or return stock twice.
    if (currentStatus === newStatus) {
      const {
        order: _order,
        details: _details,
        shipment: _shipment,
        ...unchanged
      } = vendorOrder;
      return {
        success: true,
        message: 'Trạng thái kiện hàng không thay đổi',
        vendorOrder: unchanged,
      };
    }
    if (
      vendorOrder.order.status === OrderStatus.cancelled ||
      vendorOrder.order.status === OrderStatus.completed
    ) {
      throw new BadRequestException(
        'Đơn hàng đã kết thúc, không thể cập nhật kiện hàng',
      );
    }
    if (
      newStatus !== VendorOrderStatus.cancelled &&
      vendorOrder.order.status === OrderStatus.pending
    ) {
      throw new BadRequestException(
        'Chờ Admin hoặc nhân viên MIVA xác nhận đơn hàng trước khi đóng gói',
      );
    }
    if (newStatus === VendorOrderStatus.delivered) {
      throw new BadRequestException(
        'Bưu tá hoặc Admin xác nhận giao thành công qua vận đơn',
      );
    }
    if (newStatus === VendorOrderStatus.cancelled) {
      const order = await this.prisma.extended.order.findUniqueOrThrow({
        where: { id: vendorOrder.orderId },
        include: orderInclude,
      });
      if (order.vendorOrders.length !== 1)
        throw new BadRequestException(
          'Đơn nhiều shop cũ cần Admin xử lý hủy toàn đơn',
        );
      const cancelled = await this.updateStatus(
        order.id,
        { status: OrderStatus.cancelled, note: dto.note },
        user,
      );
      return {
        success: true,
        message: 'Đã hủy kiện và đồng bộ đơn, thanh toán, voucher, tồn kho',
        vendorOrder: cancelled.vendorOrders.find(
          (parcel) => parcel.id === vendorOrder.id,
        ),
      };
    }

    const vendorTransitions: Record<VendorOrderStatus, VendorOrderStatus[]> = {
      pending: [VendorOrderStatus.confirmed, VendorOrderStatus.cancelled],
      confirmed: [VendorOrderStatus.processing, VendorOrderStatus.cancelled],
      processing: [
        VendorOrderStatus.ready_for_pickup,
        VendorOrderStatus.shipping,
        VendorOrderStatus.cancelled,
      ],
      ready_for_pickup: [
        VendorOrderStatus.shipping,
        VendorOrderStatus.cancelled,
      ],
      shipping: [VendorOrderStatus.delivered],
      delivered: [],
      cancelled: [],
    };

    // Orders confirmed before this fix may still have a pending vendor parcel.
    const confirmedLegacyParcel =
      currentStatus === VendorOrderStatus.pending &&
      newStatus === VendorOrderStatus.processing &&
      vendorOrder.order.status !== OrderStatus.pending;
    if (
      !confirmedLegacyParcel &&
      !vendorTransitions[currentStatus]?.includes(newStatus)
    ) {
      throw new BadRequestException(
        `Không thể chuyển kiện hàng từ trạng thái "${currentStatus}" sang "${newStatus}"`,
      );
    }

    const updated = await this.prisma.extendedTransaction(async (tx) => {
      // 1. Update VendorOrder status
      const vo = await tx.vendorOrder.update({
        where: { id: vendorOrder.id },
        data: {
          status: newStatus,
          notes: dto.note
            ? vendorOrder.notes
              ? `${vendorOrder.notes} | ${dto.note}`
              : dto.note
            : vendorOrder.notes,
          updatedAt: new Date(),
        },
      });

      // 2. Khi Vendor xác nhận và đóng gói (ready_for_pickup hoặc shipping):
      // Tự động chuyển tới nhân viên thuộc Phòng Vận chuyển & Giao nhận
      let mappedOrderStatus: OrderStatus = vendorOrder.order.status;
      const otherVendorOrders = (vendorOrder.order.vendorOrders || []).filter(
        (o) => o.id !== vendorOrder.id,
      );

      if (newStatus === VendorOrderStatus.shipping) {
        const allShipping = otherVendorOrders.every(
          (o) =>
            o.status === VendorOrderStatus.shipping ||
            o.status === VendorOrderStatus.delivered ||
            o.status === VendorOrderStatus.cancelled,
        );
        if (allShipping && vendorOrder.order.status !== OrderStatus.shipping) {
          mappedOrderStatus = OrderStatus.shipping;
          await tx.order.update({
            where: { id: vendorOrder.orderId },
            data: { status: OrderStatus.shipping },
          });
        }
      } else if (
        (newStatus === VendorOrderStatus.processing ||
          newStatus === VendorOrderStatus.ready_for_pickup) &&
        vendorOrder.order.status === OrderStatus.confirmed
      ) {
        mappedOrderStatus = OrderStatus.processing;
        await tx.order.update({
          where: { id: vendorOrder.orderId },
          data: { status: OrderStatus.processing },
        });
      }

      let assignedShipper: {
        id: string;
        fullName: string;
        employeeCode: string;
        department: string;
      } | null = null;
      if (
        (newStatus === VendorOrderStatus.ready_for_pickup ||
          newStatus === VendorOrderStatus.shipping) &&
        vendorOrder.shipment
      ) {
        if (!vendorOrder.shipment.carrierId) {
          assignedShipper = await this.findBestShipperEmployee(tx);
        } else {
          const existingCarrier = await tx.employee.findUnique({
            where: { id: vendorOrder.shipment.carrierId },
            select: {
              id: true,
              fullName: true,
              employeeCode: true,
              department: true,
            },
          });
          if (existingCarrier) assignedShipper = existingCarrier;
        }

        const nextShipStatus =
          newStatus === VendorOrderStatus.ready_for_pickup
            ? ShipmentStatus.picking_up
            : ShipmentStatus.in_transit;

        const effectiveCarrierId =
          vendorOrder.shipment.carrierId ||
          (assignedShipper ? assignedShipper.id : null);

        await tx.shipment.update({
          where: { id: vendorOrder.shipment.id },
          data: {
            status: nextShipStatus,
            carrierId: effectiveCarrierId,
            carrierType: 'employee',
            notes: assignedShipper
              ? `Bưu tá tiếp nhận: ${assignedShipper.fullName} (${assignedShipper.employeeCode}) - Phòng Vận chuyển & Giao nhận`
              : vendorOrder.shipment.notes,
            updatedAt: new Date(),
          },
        });

        await tx.shipmentEvent.create({
          data: {
            shipmentId: vendorOrder.shipment.id,
            status: nextShipStatus,
            location: 'Kho hàng đối tác Vendor',
            description:
              dto.note ||
              (newStatus === VendorOrderStatus.ready_for_pickup
                ? assignedShipper
                  ? `Shop đã đóng gói hoàn tất. Chuyển giao kiện hàng cho bưu tá [${assignedShipper.fullName} / ${assignedShipper.employeeCode}] (Phòng Vận chuyển & Giao nhận) để tiếp nhận và đi giao.`
                  : 'Shop đã đóng gói hoàn tất. Kiện hàng sẵn sàng bàn giao cho bưu tá MIVA.'
                : 'Kiện hàng đã xuất kho và đang trong quá trình vận chuyển.'),
            actorRole: 'vendor',
            actorId: user.userID,
          },
        });

        if (assignedShipper) {
          await tx.orderStatusHistory.create({
            data: {
              orderId: vendorOrder.orderId,
              employeeId: assignedShipper.id,
              fromStatus: vendorOrder.order.status,
              toStatus: mappedOrderStatus,
              note: `[Phân công giao nhận] Shop đóng gói hoàn tất, chuyển kiện hàng ${vendorOrder.vendorOrderCode} cho bưu tá [${assignedShipper.fullName} / ${assignedShipper.employeeCode}] (Phòng Vận chuyển & Giao nhận) phụ trách giao nhận`,
            },
          });
        }
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: vendorOrder.orderId,
          vendorId: user.userID,
          fromStatus: vendorOrder.order.status,
          toStatus: mappedOrderStatus,
          note: `[Kiện ${vendorOrder.vendorOrderCode}] ${dto.note || `Shop cập nhật trạng thái: ${newStatus}`}`,
        },
      });

      return { vo, assignedShipper };
    });

    const parentOrder = await this.prisma.extended.order.findUnique({
      where: { id: vendorOrder.orderId },
      include: orderInclude,
    });
    if (parentOrder) this.emitOrder(parentOrder, 'order:updated');

    if (this.notifications && parentOrder) {
      const statusLabel = VENDOR_ORDER_STATUS_LABELS[newStatus] || newStatus;
      const vendorNotifs: OrderNotificationInput[] = [];
      const courierId =
        updated.assignedShipper?.id || vendorOrder.shipment?.carrierId || null;

      if (courierId) {
        const isReady = newStatus === VendorOrderStatus.ready_for_pickup;
        vendorNotifs.push({
          employeeId: courierId,
          title: isReady
            ? `Kiện hàng #${vendorOrder.vendorOrderCode} sẵn sàng lấy hàng`
            : `Shop cập nhật kiện #${vendorOrder.vendorOrderCode}`,
          content: isReady
            ? `Shop đã đóng gói xong kiện ${vendorOrder.vendorOrderCode} (đơn #${parentOrder.orderCode}). Vui lòng đến kho lấy hàng.`
            : `Kiện hàng ${vendorOrder.vendorOrderCode} (đơn #${parentOrder.orderCode}) chuyển sang trạng thái: ${statusLabel}.`,
          data: {
            orderId: parentOrder.id,
            orderCode: parentOrder.orderCode,
            vendorOrderId: vendorOrder.id,
            shipmentId: vendorOrder.shipment?.id,
            status: newStatus,
            event: 'vendor_order_updated',
          },
        });
      }

      if (
        parentOrder.assignedEmployeeId &&
        parentOrder.assignedEmployeeId !== courierId
      ) {
        vendorNotifs.push({
          employeeId: parentOrder.assignedEmployeeId,
          title: `Shop cập nhật đơn #${parentOrder.orderCode}`,
          content: `Kiện hàng ${vendorOrder.vendorOrderCode} đã chuyển sang trạng thái: ${statusLabel}.`,
          data: {
            orderId: parentOrder.id,
            orderCode: parentOrder.orderCode,
            vendorOrderId: vendorOrder.id,
            status: newStatus,
            event: 'vendor_order_updated',
          },
        });
      }

      if (parentOrder.clientId) {
        vendorNotifs.push({
          clientId: parentOrder.clientId,
          title: `Cập nhật đơn hàng #${parentOrder.orderCode}`,
          content: `Shop đã cập nhật kiện hàng thuộc đơn #${parentOrder.orderCode} sang trạng thái: ${statusLabel}.`,
          data: {
            orderId: parentOrder.id,
            orderCode: parentOrder.orderCode,
            vendorOrderId: vendorOrder.id,
            status: newStatus,
            event: 'vendor_order_updated',
          },
        });
      }

      await this.notifications.notifyOrderUpdates(vendorNotifs);
    }

    if (updated.assignedShipper && vendorOrder.shipment) {
      const shipPayload = {
        shipmentId: vendorOrder.shipment.id,
        orderId: vendorOrder.orderId,
        trackingNumber: vendorOrder.shipment.trackingNumber,
        status:
          newStatus === VendorOrderStatus.ready_for_pickup
            ? ShipmentStatus.picking_up
            : ShipmentStatus.in_transit,
      };
      this.realtime.emitToUser(
        updated.assignedShipper.id,
        'shipment:assigned',
        shipPayload,
      );
      this.realtime.emitToEmployees('shipment:updated', shipPayload);
    }

    return {
      success: true,
      message: `Cập nhật trạng thái kiện hàng thành công (${newStatus})`,
      vendorOrder: updated.vo,
    };
  }

  async listAll(query: GetOrdersPaginationDto, user?: UserInfo) {
    const { search, status, sortOrder, groupByBatch, employeeId } = query;
    const sortDir: 'asc' | 'desc' = sortOrder === 'asc' ? 'asc' : 'desc';
    const shouldGroupByBatch = groupByBatch === true || groupByBatch === 'true';
    const { page, itemPerPage, skip } = normalizePagination({
      page: query.page,
      itemPerPage: query.itemPerPage,
    });
    const baseWhere: Prisma.OrderWhereInput = {};
    let isCourierUser = false;

    const needViewerEmp = user?.role === 'employee';
    const needTargetEmp =
      Boolean(employeeId && employeeId !== 'all') &&
      typeof this.prisma.extended.employee?.findUnique === 'function';

    const [emp, targetEmp] = await Promise.all([
      needViewerEmp
        ? this.prisma.extended.employee.findUnique({
            where: { id: user.userID },
            select: { id: true, department: true, assignedOrderScope: true },
          })
        : Promise.resolve(null),
      needTargetEmp
        ? needViewerEmp && employeeId === user.userID
          ? Promise.resolve(undefined)
          : this.prisma.extended.employee.findUnique({
              where: { id: employeeId! },
              select: { id: true, department: true, assignedOrderScope: true },
            })
        : Promise.resolve(null),
    ]);

    const resolvedTargetEmp = targetEmp === undefined ? emp : targetEmp;

    // [QUY TẮC CÔ LẬP NHÂN VIÊN]: Mọi tài khoản employee CHỈ thấy đơn hàng đang được phân công cho chính mình
    // (không được thấy đơn hàng của nhân viên khác, kể cả khi assignedOrderScope === 'all_orders').
    if (needViewerEmp) {
      if (emp) {
        const isShipping = this.isShippingDepartment(emp.department);
        if (isShipping) {
          // Bưu tá: CHỈ thấy các đơn có vận đơn phân công cho mình (carrierId)
          isCourierUser = true;
          baseWhere.shipments = {
            some: {
              carrierId: emp.id,
            },
          };
        } else {
          // Điều phối / Xử lý sự cố / Vận hành: CHỈ thấy đơn có assignedEmployeeId === emp.id
          baseWhere.assignedEmployeeId = emp.id;
        }
      } else {
        isCourierUser = true;
        baseWhere.shipments = {
          some: {
            carrierId: user.userID,
          },
        };
      }
    }

    const whereConditions: Prisma.OrderWhereInput[] = [baseWhere];

    if (status && status !== 'all') {
      whereConditions.push({ status: status as OrderStatus });
    }

    if (search && search.trim()) {
      const q = search.trim().replace(/^#/, '');
      whereConditions.push({
        OR: [
          { orderCode: { contains: q, mode: 'insensitive' } },
          { receiverName: { contains: q, mode: 'insensitive' } },
          { receiverPhone: { contains: q, mode: 'insensitive' } },
          {
            details: {
              some: {
                productName: { contains: q, mode: 'insensitive' },
              },
            },
          },
        ],
      });
    }

    if (!needViewerEmp && employeeId && employeeId !== 'all') {
      const isTargetCourier =
        resolvedTargetEmp &&
        this.isShippingDepartment(resolvedTargetEmp.department);

      if (isTargetCourier) {
        whereConditions.push({
          shipments: { some: { carrierId: employeeId } },
        });
      } else {
        whereConditions.push({
          assignedEmployeeId: employeeId,
        });
      }
    }

    const where: Prisma.OrderWhereInput =
      whereConditions.length === 1
        ? whereConditions[0]
        : { AND: whereConditions };

    const loadCountsByStatus = async (): Promise<Record<string, number>> => {
      const counts: Record<string, number> = {
        all: 0,
        pending: 0,
        confirmed: 0,
        processing: 0,
        shipping: 0,
        completed: 0,
        cancelled: 0,
      };
      if (typeof this.prisma.extended.order.groupBy === 'function') {
        const groupedCounts = await this.prisma.extended.order.groupBy({
          by: ['status'],
          where: baseWhere,
          _count: { _all: true },
        });
        for (const row of groupedCounts) {
          const c = Number(row._count?._all ?? 0);
          counts[row.status] = c;
          counts.all += c;
        }
        return counts;
      }

      const [
        countAll,
        countPending,
        countConfirmed,
        countProcessing,
        countShipping,
        countCompleted,
        countCancelled,
      ] = await Promise.all([
        this.prisma.extended.order.count({ where: baseWhere }),
        this.prisma.extended.order.count({
          where: { AND: [baseWhere, { status: OrderStatus.pending }] },
        }),
        this.prisma.extended.order.count({
          where: { AND: [baseWhere, { status: OrderStatus.confirmed }] },
        }),
        this.prisma.extended.order.count({
          where: { AND: [baseWhere, { status: OrderStatus.processing }] },
        }),
        this.prisma.extended.order.count({
          where: { AND: [baseWhere, { status: OrderStatus.shipping }] },
        }),
        this.prisma.extended.order.count({
          where: { AND: [baseWhere, { status: OrderStatus.completed }] },
        }),
        this.prisma.extended.order.count({
          where: { AND: [baseWhere, { status: OrderStatus.cancelled }] },
        }),
      ]);
      counts.all = countAll;
      counts.pending = countPending;
      counts.confirmed = countConfirmed;
      counts.processing = countProcessing;
      counts.shipping = countShipping;
      counts.completed = countCompleted;
      counts.cancelled = countCancelled;
      return counts;
    };

    if (shouldGroupByBatch) {
      const [countsByStatus, headers] = await Promise.all([
        loadCountsByStatus(),
        this.prisma.extended.order.findMany({
          where,
          select: {
            id: true,
            clientId: true,
            receiverName: true,
            receiverPhone: true,
            shippingAddress: true,
            createdAt: true,
          },
          orderBy: [{ createdAt: sortDir }, { id: sortDir }],
        }),
      ]);
      const totalItems = headers.length;

      const batches = this.groupOrdersByBatchHeaders(headers);
      const pageBatches = batches.slice(skip, skip + itemPerPage);
      const targetOrderIds = pageBatches.flatMap((b) => b.orderIds);

      const rawList = targetOrderIds.length
        ? await this.prisma.extended.order.findMany({
            where: { id: { in: targetOrderIds } },
            include: orderListInclude,
            orderBy: [{ createdAt: sortDir }, { id: sortDir }],
          })
        : [];

      const list =
        isCourierUser && user?.userID
          ? rawList.map((o) => this.sanitizeOrderForCourier(o, user.userID))
          : rawList;

      return {
        ...formatPaginatedList(list, batches.length, { page, itemPerPage }),
        rawTotalItems: totalItems,
        countsByStatus,
      };
    }

    const [countsByStatus, totalItems, rawList] = await Promise.all([
      loadCountsByStatus(),
      this.prisma.extended.order.count({ where }),
      this.prisma.extended.order.findMany({
        where,
        include: orderListInclude,
        orderBy: [{ createdAt: sortDir }, { id: sortDir }],
        skip,
        take: itemPerPage,
      }),
    ]);

    const list =
      isCourierUser && user?.userID
        ? rawList.map((o) => this.sanitizeOrderForCourier(o, user.userID))
        : rawList;

    return {
      ...formatPaginatedList(list, totalItems, { page, itemPerPage }),
      countsByStatus,
    };
  }

  async getById(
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
    const needEmpLookup =
      user.role === 'employee' && prefetchedEmployee === undefined;
    const [initialOrder, resolvedEmp] = await Promise.all([
      this.prisma.extended.order.findUnique({
        where: { id },
        include: orderInclude,
      }),
      needEmpLookup
        ? this.prisma.extended.employee.findUnique({
            where: { id: user.userID },
            select: {
              id: true,
              fullName: true,
              employeeCode: true,
              department: true,
              assignedOrderScope: true,
            },
          })
        : Promise.resolve(prefetchedEmployee ?? null),
    ]);
    const order = initialOrder;
    if (!order) throw new NotFoundException('Đơn hàng không tồn tại');

    await this.assertCanView(order, user, resolvedEmp);

    if (user.role === 'vendor') {
      return this.sanitizeOrderForVendor(order, user.userID);
    }
    if (user.role === 'employee') {
      if (
        resolvedEmp &&
        resolvedEmp.assignedOrderScope !== 'all_orders' &&
        this.isShippingDepartment(resolvedEmp.department)
      ) {
        return this.sanitizeOrderForCourier(order, user.userID);
      }
    }
    return order;
  }

  /** Ẩn thông tin người nhận trong vận đơn khi trả cho vendor (bảo mật sàn MIVA). */
  private maskShipmentForVendor<
    T extends Record<string, any> | null | undefined,
  >(shipment: T): T {
    if (!shipment) return shipment;
    return {
      ...shipment,
      receiverName: 'Khách hàng MIVA (Bảo mật)',
      receiverPhone: '09******** (Bảo mật sàn MIVA)',
      shippingAddress: 'Địa chỉ người nhận được bảo mật bởi sàn MIVA',
    };
  }

  private sanitizeOrderForVendor(order: any, vendorId: string) {
    const vendorDetails = (order.details || []).filter(
      (d: any) =>
        d.productVariant?.productColor?.product?.vendorId === vendorId,
    );
    const vendorSubtotal = vendorDetails.reduce(
      (sum: number, d: any) => sum + Number(d.price) * d.quantity,
      0,
    );
    const origSubtotal = Number(order.subtotalAmount || 0);
    const origDiscount = Number(order.discountAmount || 0);
    const vendorDiscount =
      origSubtotal > 0
        ? Math.round(origDiscount * (vendorSubtotal / origSubtotal))
        : 0;
    const vendorNetTotal = Math.max(0, vendorSubtotal - vendorDiscount);
    const myVendorOrder = (order.vendorOrders || []).find(
      (vo: any) => vo.vendorId === vendorId,
    );
    const shipments = Array.isArray(order.shipments)
      ? order.shipments
          .filter(
            (s: any) =>
              !s.vendorOrderId ||
              !myVendorOrder ||
              s.vendorOrderId === myVendorOrder.id,
          )
          .map((s: any) => this.maskShipmentForVendor(s))
      : order.shipments;

    return {
      ...order,
      receiverName: 'Khách hàng MIVA (Bảo mật)',
      receiverPhone: '09******** (Bảo mật sàn MIVA)',
      shippingAddress:
        'Địa chỉ người nhận được bảo mật bởi sàn MIVA - Đơn vị vận chuyển nội bộ MIVA tiếp nhận tại kho Vendor',
      client: {
        id: order.clientId,
        fullName: 'Khách hàng MIVA',
      },
      details: vendorDetails,
      subtotalAmount: vendorSubtotal,
      discountAmount: vendorDiscount,
      totalAmount: vendorNetTotal,
      ...(order.vendorOrders !== undefined && {
        vendorOrders: myVendorOrder ? [myVendorOrder] : [],
      }),
      ...(shipments !== undefined && { shipments }),
      vendorOrder: myVendorOrder || null,
    };
  }

  private hasEmployeeOrderPerm(
    emp: { department?: string | null; permissions?: any } | null | undefined,
    action: 'confirm' | 'dispatch' | 'exception' | 'reject' | 'shipping',
  ): boolean {
    if (!emp) return false;
    const dept = emp.department || '';
    const perms = emp.permissions || {};
    if (action === 'confirm') {
      return Boolean(
        dept.includes(DEPARTMENT_KEYWORDS.VENDOR_COORDINATION) ||
        perms.orders?.canConfirmOrder ||
        perms.orders_confirm,
      );
    }
    if (action === 'dispatch') {
      return Boolean(
        dept.includes(DEPARTMENT_KEYWORDS.VENDOR_COORDINATION) ||
        perms.orders?.canTransferToVendor ||
        perms.orders_dispatch,
      );
    }
    if (action === 'exception') {
      return Boolean(
        dept.includes(DEPARTMENT_KEYWORDS.EXCEPTION) ||
        perms.orders?.canHandleExceptions ||
        perms.orders_issue_handle,
      );
    }
    if (action === 'reject') {
      return Boolean(
        dept.includes(DEPARTMENT_KEYWORDS.EXCEPTION) ||
        perms.orders?.canHandleExceptions ||
        perms.orders?.canRejectUnconfirmed ||
        perms.orders_issue_handle ||
        perms.orders_reject,
      );
    }
    return Boolean(
      this.isShippingDepartment(dept) ||
      perms.shipping?.canManageShipments ||
      perms.shipping_manage,
    );
  }

  async updateStatus(
    id: string,
    dto: UpdateOrderStatusDto,
    user: UserInfo,
    options?: { allowCourierReturn?: boolean },
  ) {
    let cachedEmp: {
      id: string;
      fullName: string;
      employeeCode: string;
      department: string | null;
      permissions: Prisma.JsonValue | null;
      assignedOrderScope: string;
    } | null = null;

    if (user.role === 'employee') {
      cachedEmp = await this.prisma.extended.employee.findUnique({
        where: { id: user.userID },
        select: {
          id: true,
          fullName: true,
          employeeCode: true,
          department: true,
          permissions: true,
          assignedOrderScope: true,
        },
      });
    }

    const current = await this.getById(
      id,
      user,
      user.role === 'employee' ? cachedEmp : undefined,
    );

    if (user.role === 'employee') {
      const isCourier =
        cachedEmp && this.isShippingDepartment(cachedEmp.department);
      const isExceptionStaff = Boolean(
        cachedEmp?.department?.includes(DEPARTMENT_KEYWORDS.EXCEPTION),
      );
      const isHistoricalExceptionAssignee =
        isExceptionStaff &&
        (current.statusHistory || []).some(
          (h: any) =>
            h.employeeId === user.userID &&
            typeof h.note === 'string' &&
            (h.note.startsWith('[Chuyển Ban Xử lý Sự cố]') ||
              h.note.startsWith('[Sự cố vận đơn]') ||
              h.note.startsWith('[Chỉ định Xử lý Sự cố]')),
        );
      const isAssigned = isCourier
        ? (current.shipments || []).some(
            (s: any) => s.carrierId === user.userID,
          )
        : current.assignedEmployeeId === user.userID ||
          isHistoricalExceptionAssignee;
      if (!isAssigned) {
        throw new ForbiddenException(
          'Bạn không có quyền thao tác trên đơn hàng được phân công cho nhân viên khác',
        );
      }
    }

    if (user.role === 'vendor') {
      const parcels = await this.prisma.extended.vendorOrder.findMany({
        where: { orderId: id },
        select: { vendorId: true },
      });
      if (
        dto.status !== OrderStatus.cancelled ||
        parcels.length !== 1 ||
        parcels[0].vendorId !== user.userID
      ) {
        throw new ForbiddenException(
          'Vendor xử lý đóng gói và bàn giao qua kiện hàng của shop',
        );
      }
    }
    if (user.role === 'client') {
      if (dto.status === OrderStatus.cancelled) {
        if (current.status === OrderStatus.shipping) {
          throw new BadRequestException(
            'Đơn hàng đang vận chuyển, vui lòng thao tác lại sau khi nhận hàng',
          );
        }
        if (current.status === OrderStatus.completed) {
          throw new BadRequestException(
            'Đơn hàng đã giao thành công, vui lòng gửi yêu cầu hoàn tiền',
          );
        }
        if (
          current.status !== OrderStatus.pending &&
          current.status !== OrderStatus.confirmed &&
          current.status !== OrderStatus.processing
        ) {
          throw new ForbiddenException(
            'Không thể hủy đơn hàng ở trạng thái hiện tại',
          );
        }
        if (current.payment?.status === PaymentStatus.paid) {
          return this.submitPrepaidCancelRequest(current, dto.note, user);
        }
      } else {
        throw new ForbiddenException(
          'Khách hàng chỉ được phép hủy đơn hàng chưa vận chuyển',
        );
      }
    }

    if (user.role === 'employee') {
      const emp = cachedEmp;

      if (dto.status === OrderStatus.confirmed) {
        const canConfirm =
          this.hasEmployeeOrderPerm(emp, 'confirm') ||
          this.hasEmployeeOrderPerm(emp, 'dispatch') ||
          this.hasEmployeeOrderPerm(emp, 'exception');
        if (!canConfirm) {
          throw new ForbiddenException(
            'Chỉ nhân viên thuộc Bộ phận Điều phối & Liên kết Vendor mới có quyền xác nhận và chuyển đơn cho Vendor',
          );
        }
      } else if (dto.status === OrderStatus.processing) {
        const canProcess =
          this.hasEmployeeOrderPerm(emp, 'dispatch') ||
          this.hasEmployeeOrderPerm(emp, 'confirm') ||
          this.hasEmployeeOrderPerm(emp, 'exception');
        if (!canProcess) {
          throw new ForbiddenException(
            'Chỉ nhân viên Điều phối hoặc Ban Xử lý Sự cố mới có quyền chuyển đơn sang bước đóng gói',
          );
        }
      } else if (
        dto.status === OrderStatus.shipping ||
        dto.status === OrderStatus.completed
      ) {
        const canDeliver =
          this.hasEmployeeOrderPerm(emp, 'shipping') ||
          this.hasEmployeeOrderPerm(emp, 'exception');
        if (!canDeliver) {
          throw new ForbiddenException(
            'Chỉ Bưu tá phụ trách hoặc Ban Xử lý Sự cố mới có quyền cập nhật trạng thái giao hàng',
          );
        }
      } else if (dto.status === OrderStatus.cancelled) {
        const canCancel =
          Boolean(options?.allowCourierReturn) ||
          this.hasEmployeeOrderPerm(emp, 'reject');
        if (!canCancel) {
          throw new ForbiddenException(
            'Chỉ nhân viên thuộc Bộ phận Xử lý Sự cố & Ngoại lệ Đơn mới có quyền xử lý ngoại lệ hoặc hủy đơn hàng',
          );
        }
      }
    }

    if (
      dto.status !== current.status &&
      !transitions[current.status].includes(dto.status)
    ) {
      throw new BadRequestException(
        `Không thể chuyển từ ${current.status} sang ${dto.status}`,
      );
    }
    if (
      dto.status === current.status &&
      (current.status === OrderStatus.cancelled ||
        current.status === OrderStatus.completed)
    )
      return current;
    if (
      dto.status === OrderStatus.cancelled &&
      current.shipments.some(
        (shipment) => shipment.status === ShipmentStatus.delivered,
      )
    ) {
      throw new BadRequestException(
        'Đơn có kiện đã giao thành công cần xử lý hoàn trả, không thể hủy trực tiếp',
      );
    }

    const result = await this.prisma.extendedTransaction(async (tx) => {
      const claimed = await tx.order.updateMany({
        where: { id, status: current.status },
        data: {
          status: dto.status,
          cancelledAt:
            dto.status === OrderStatus.cancelled ? new Date() : undefined,
        },
      });
      if (!claimed.count)
        throw new ConflictException(
          'Đơn hàng vừa được cập nhật. Vui lòng tải lại và thử lại',
        );
      if (dto.status === OrderStatus.cancelled) {
        const cancelledParcels = new Set(
          current.vendorOrders
            .filter((parcel) => parcel.status === VendorOrderStatus.cancelled)
            .map((parcel) => parcel.id),
        );
        const detailsToRestock = current.details.filter(
          (detail) =>
            !detail.vendorOrderId ||
            !cancelledParcels.has(detail.vendorOrderId),
        );
        const usages = current.voucherDetails.filter(
          (detail) => !detail.reversedAt,
        );
        const shipmentsToReturn = current.shipments.filter(
          (shipment) =>
            ![ShipmentStatus.returned, ShipmentStatus.delivered].includes(
              shipment.status,
            ),
        );
        const reversedAt = new Date();

        await Promise.all([
          ...detailsToRestock.map((detail) =>
            tx.productVariant.update({
              where: { id: detail.productVariantId },
              data: { stock: { increment: detail.quantity } },
            }),
          ),
          ...(usages.length > 0
            ? [
                tx.voucherDetail.updateMany({
                  where: { id: { in: usages.map((u) => u.id) } },
                  data: { reversedAt },
                }),
                tx.voucher.updateMany({
                  where: {
                    id: { in: usages.map((u) => u.voucherId) },
                    usedQuantity: { gt: 0 },
                  },
                  data: { usedQuantity: { decrement: 1 } },
                }),
              ]
            : []),
          tx.payment.update({
            where: { orderId: id },
            data: {
              status:
                current.payment?.status === PaymentStatus.paid
                  ? PaymentStatus.refunded
                  : PaymentStatus.cancelled,
            },
          }),
          tx.vendorOrder.updateMany({
            where: { orderId: id, status: { not: 'delivered' } },
            data: { status: 'cancelled' },
          }),
          tx.shipment.updateMany({
            where: { orderId: id, status: { not: ShipmentStatus.delivered } },
            data: {
              status: ShipmentStatus.returned,
              failedReason: dto.note || 'Đơn hàng bị hủy, hoàn hàng về kho',
              notes: dto.note
                ? `Hủy đơn: ${dto.note}`
                : 'Đơn hàng bị hủy, hoàn hàng về kho',
            },
          }),
          ...(shipmentsToReturn.length > 0
            ? [
                tx.shipmentEvent.createMany({
                  data: shipmentsToReturn.map((shipment) => ({
                    shipmentId: shipment.id,
                    status: ShipmentStatus.returned,
                    actorRole: user.role,
                    actorId: user.userID,
                    description:
                      dto.note || 'Đơn hàng bị hủy, hoàn hàng về kho',
                  })),
                }),
              ]
            : []),
        ]);
      }
      if (
        dto.status === OrderStatus.completed &&
        current.payment?.method === PaymentMethod.cod &&
        current.payment.status === PaymentStatus.pending
      ) {
        await tx.payment.update({
          where: { orderId: id },
          data: { status: PaymentStatus.paid, paidAt: new Date() },
        });
      }
      if (
        dto.status === OrderStatus.shipping ||
        dto.status === OrderStatus.completed
      ) {
        await tx.vendorOrder.updateMany({
          where: { orderId: id, status: { not: VendorOrderStatus.cancelled } },
          data: {
            status:
              dto.status === OrderStatus.completed
                ? VendorOrderStatus.delivered
                : VendorOrderStatus.shipping,
          },
        });
        await tx.shipment.updateMany({
          where: {
            orderId: id,
            status: {
              notIn: [ShipmentStatus.returned, ShipmentStatus.delivered],
            },
          },
          data: {
            status:
              dto.status === OrderStatus.completed
                ? ShipmentStatus.delivered
                : ShipmentStatus.in_transit,
            deliveredAt:
              dto.status === OrderStatus.completed ? new Date() : undefined,
          },
        });
        const shipmentStatus =
          dto.status === OrderStatus.completed
            ? ShipmentStatus.delivered
            : ShipmentStatus.in_transit;
        if (current.shipments.length)
          await tx.shipmentEvent.createMany({
            data: current.shipments
              .filter(
                (shipment) =>
                  shipment.status !== ShipmentStatus.returned &&
                  shipment.status !== ShipmentStatus.delivered &&
                  shipment.status !== shipmentStatus,
              )
              .map((shipment) => ({
                shipmentId: shipment.id,
                status: shipmentStatus,
                actorRole: user.role,
                actorId: user.userID,
                description:
                  dto.note || 'Cập nhật vận đơn theo trạng thái đơn hàng',
              })),
          });
      }
      if (
        dto.status === OrderStatus.confirmed ||
        dto.status === OrderStatus.processing
      ) {
        // Multi-Vendor Order Splitting into VendorOrder
        const vendorGroups = new Map<string, typeof current.details>();
        for (const detail of current.details) {
          const vId = detail.productVariant?.productColor?.product?.vendorId;
          if (vId) {
            if (!vendorGroups.has(vId)) {
              vendorGroups.set(vId, []);
            }
            vendorGroups.get(vId)!.push(detail);
          }
        }

        const yearMonth = getYearMonth();

        for (const [vId, vendorDetails] of vendorGroups.entries()) {
          let vOrder = await tx.vendorOrder.findFirst({
            where: { orderId: id, vendorId: vId },
          });

          const subtotal = vendorDetails.reduce(
            (sum, d) => sum + Number(d.price) * d.quantity,
            0,
          );

          if (!vOrder) {
            const randomCode = uniqueCodeSuffix();
            vOrder = await tx.vendorOrder.create({
              data: {
                orderId: id,
                vendorId: vId,
                vendorOrderCode: `VO-${yearMonth}-${randomCode}`,
                subtotalAmount: subtotal,
                shippingFee: 0,
                totalAmount: subtotal,
                status: 'pending',
                notes:
                  'Kiện hàng điều phối từ nhân viên MIVA - Chờ Shop xác nhận',
              },
            });
          } else if (vOrder.status === 'pending') {
            vOrder = await tx.vendorOrder.update({
              where: { id: vOrder.id },
              data: { status: 'confirmed' },
            });
          }

          if (vendorDetails.length > 0) {
            await tx.orderDetail.updateMany({
              where: { id: { in: vendorDetails.map((d) => d.id) } },
              data: { vendorOrderId: vOrder.id },
            });
          }

          const existingShipment = await tx.shipment.findFirst({
            where: { vendorOrderId: vOrder.id },
          });

          if (!existingShipment) {
            await this.createShipmentWithInitialEvent(tx, {
              yearMonth,
              orderId: id,
              vendorOrderId: vOrder.id,
              carrierId: null,
              status: ShipmentStatus.pending,
              shippingAddress: current.shippingAddress,
              receiverName: current.receiverName,
              receiverPhone: current.receiverPhone,
              notes:
                'Kiện hàng đã được điều phối chuyển cho Vendor. Chờ Shop đóng gói hoàn tất để điều phối bưu tá vận chuyển.',
              eventLocation: 'Trung tâm phân phối MIVA Hub',
              eventDescription:
                'Đơn hàng được xác nhận và khởi tạo vận đơn. Chờ đối tác Vendor đóng gói hoàn tất để điều phối bưu tá.',
              actorRole: user.role,
              actorId: user.userID,
            });
          }
        }
      }

      const actorData: {
        adminId?: string;
        vendorId?: string;
        clientId?: string;
        employeeId?: string;
      } = {};
      let auditNote = dto.note;
      if (user.role === 'admin') {
        actorData.adminId = user.userID;
      } else if (user.role === 'vendor') {
        actorData.vendorId = user.userID;
      } else if (user.role === 'client') {
        actorData.clientId = user.userID;
      } else if (user.role === 'employee') {
        actorData.employeeId = user.userID;
        auditNote = auditNote
          ? `[Nhân viên] ${auditNote}`
          : '[Nhân viên xử lý]';

        // Tạo thông báo thực tế cho Vendor và Admin khi nhân viên xử lý / báo cáo sự cố (tái sử dụng cachedEmp đã nạp)
        const empName = cachedEmp
          ? `${cachedEmp.fullName} (${cachedEmp.employeeCode || 'NV'})`
          : 'Nhân viên điều phối';
        const orderCodeStr =
          current.orderCode || current.id.slice(0, 8).toUpperCase();

        const rawNote = dto.note || '';
        const noteLower = rawNote.toLowerCase();

        const shouldNotifyAdmin =
          dto.notifyTarget === 'admin' ||
          dto.notifyTarget === 'both' ||
          (!dto.notifyTarget &&
            (noteLower.includes('admin') ||
              noteLower.includes('chuyển tiếp') ||
              noteLower.includes('phê duyệt') ||
              noteLower.includes('báo cáo sự cố')));

        const shouldNotifyVendor =
          dto.notifyTarget === 'vendor' ||
          dto.notifyTarget === 'both' ||
          (!dto.notifyTarget &&
            (noteLower.includes('vendor') ||
              noteLower.includes('kho') ||
              noteLower.includes('đốc thúc') ||
              noteLower.includes('xử lý sự cố') ||
              noteLower.includes('sla')));

        if (shouldNotifyAdmin) {
          const admins = await tx.admin.findMany({
            where: { status: 'active', deletedAt: null },
            select: { id: true },
          });
          if (admins.length > 0) {
            const adminTitle =
              dto.title || `[Báo cáo sự cố] Đơn hàng #${orderCodeStr}`;
            await tx.notification.createMany({
              data: admins.map((adm) => ({
                adminId: adm.id,
                type: 'order_update',
                title: adminTitle,
                content: `Nhân viên ${empName} đã lập báo cáo sự cố / chuyển tiếp: ${rawNote}`,
                data: {
                  orderId: id,
                  orderCode: orderCodeStr,
                  employeeId: user.userID,
                  employeeName: empName,
                  type: 'employee_incident_report',
                },
              })),
            });
          }
        }

        if (shouldNotifyVendor) {
          const vendorIds: string[] = Array.from(
            new Set(
              current.details
                .map(
                  (d: any) => d.productVariant?.productColor?.product?.vendorId,
                )
                .filter((id: any): id is string => Boolean(id)),
            ),
          );
          if (vendorIds.length > 0) {
            const vendorTitle =
              dto.title || `[Thông báo sự cố đơn hàng] #${orderCodeStr}`;
            await tx.notification.createMany({
              data: vendorIds.map((vId) => ({
                vendorId: vId,
                type: 'order_update',
                title: vendorTitle,
                content: `Nhân viên điều phối ${empName} gửi thông báo xử lý đơn hàng: ${rawNote}`,
                data: {
                  orderId: id,
                  orderCode: orderCodeStr,
                  employeeId: user.userID,
                  employeeName: empName,
                  type: 'employee_incident_action',
                },
              })),
            });
          }
        }
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: id,
          ...actorData,
          fromStatus: current.status,
          toStatus: dto.status,
          note: auditNote,
        },
      });

      // Tự động chuyển tới Bộ phận Xử lý Sự cố & Ngoại lệ Đơn nếu đơn hàng phát sinh sự cố, hủy đơn hoặc khiếu nại
      let assignedExceptionEmp: {
        id: string;
        fullName: string;
        employeeCode: string;
        department: string;
      } | null = null;
      const rawNote = dto.note || '';
      const noteLower = rawNote.toLowerCase();
      const isIncident =
        dto.status === OrderStatus.cancelled ||
        noteLower.includes('sự cố') ||
        noteLower.includes('khiếu nại') ||
        noteLower.includes('bom hàng') ||
        noteLower.includes('hỏng') ||
        noteLower.includes('lỗi') ||
        noteLower.includes('ngoại lệ') ||
        noteLower.includes('chuyển tiếp') ||
        noteLower.includes('báo cáo sự cố') ||
        dto.notifyTarget === 'admin';

      if (isIncident) {
        assignedExceptionEmp = await this.findBestExceptionEmployee(tx);
        if (assignedExceptionEmp) {
          await tx.order.update({
            where: { id },
            data: { assignedEmployeeId: assignedExceptionEmp.id },
          });
          await tx.orderStatusHistory.create({
            data: {
              orderId: id,
              employeeId: assignedExceptionEmp.id,
              fromStatus: current.status,
              toStatus: dto.status,
              note: `[Chuyển Ban Xử lý Sự cố] Hồ sơ sự cố đơn hàng được chuyển giao cho chuyên viên [${assignedExceptionEmp.fullName} / ${assignedExceptionEmp.employeeCode}] (Bộ phận Xử lý Sự cố & Ngoại lệ Đơn) tiếp nhận và giải quyết`,
            },
          });
        }
      }

      const updated = await tx.order.findUniqueOrThrow({
        where: { id },
        include: orderInclude,
      });
      const surveyNotifications =
        dto.status === OrderStatus.completed
          ? await this.deliverOrderCompletedSurveys(tx, id)
          : [];
      return { updated, surveyNotifications, assignedExceptionEmp, auditNote };
    });

    this.emitOrder(result.updated, 'order:updated');
    this.emitSurveyNotifications(result.surveyNotifications);

    if (this.notifications) {
      const orderCodeStr = result.updated.orderCode;
      const statusLabel = ORDER_STATUS_LABELS[dto.status] || dto.status;
      const noteText = dto.note?.trim() ? ` (${dto.note.trim()})` : '';
      const statusNotifs: OrderNotificationInput[] = [];

      if (
        result.updated.clientId &&
        !(user.role === 'client' && user.userID === result.updated.clientId)
      ) {
        statusNotifs.push({
          clientId: result.updated.clientId,
          title: `Đơn hàng #${orderCodeStr}: ${statusLabel}`,
          content: `Đơn hàng #${orderCodeStr} đã chuyển sang trạng thái "${statusLabel}"${noteText}.`,
          data: {
            orderId: id,
            orderCode: orderCodeStr,
            status: dto.status,
            event: 'order_status_updated',
          },
        });
      }

      const vendorIds = new Set<string>();
      for (const vo of result.updated.vendorOrders || []) {
        if (vo.vendorId) vendorIds.add(vo.vendorId);
      }
      for (const d of result.updated.details || []) {
        const vId = d.productVariant?.productColor?.product?.vendorId;
        if (vId) vendorIds.add(vId);
      }
      for (const vendorId of vendorIds) {
        if (user.role === 'vendor' && user.userID === vendorId) continue;
        statusNotifs.push({
          vendorId,
          title: `Đơn hàng #${orderCodeStr}: ${statusLabel}`,
          content: `Đơn hàng #${orderCodeStr} đã chuyển sang trạng thái "${statusLabel}"${noteText}.`,
          data: {
            orderId: id,
            orderCode: orderCodeStr,
            status: dto.status,
            event: 'order_status_updated',
          },
        });
      }

      const notifiedEmployees = new Set<string>();
      if (
        result.updated.assignedEmployeeId &&
        !(
          user.role === 'employee' &&
          user.userID === result.updated.assignedEmployeeId
        )
      ) {
        notifiedEmployees.add(result.updated.assignedEmployeeId);
        statusNotifs.push({
          employeeId: result.updated.assignedEmployeeId,
          title: `Đơn hàng #${orderCodeStr}: ${statusLabel}`,
          content: `Đơn hàng #${orderCodeStr} bạn phụ trách đã chuyển sang trạng thái "${statusLabel}"${noteText}.`,
          data: {
            orderId: id,
            orderCode: orderCodeStr,
            status: dto.status,
            event: 'order_status_updated',
          },
        });
      }

      for (const s of result.updated.shipments || []) {
        if (
          s.carrierId &&
          !notifiedEmployees.has(s.carrierId) &&
          !(user.role === 'employee' && user.userID === s.carrierId)
        ) {
          notifiedEmployees.add(s.carrierId);
          statusNotifs.push({
            employeeId: s.carrierId,
            title: `Vận đơn #${s.trackingNumber || orderCodeStr}: ${statusLabel}`,
            content: `Đơn hàng #${orderCodeStr} bạn phụ trách giao đã chuyển sang trạng thái "${statusLabel}"${noteText}.`,
            data: {
              orderId: id,
              orderCode: orderCodeStr,
              shipmentId: s.id,
              status: dto.status,
              event: 'order_status_updated',
            },
          });
        }
      }

      if (
        result.assignedExceptionEmp &&
        !notifiedEmployees.has(result.assignedExceptionEmp.id)
      ) {
        statusNotifs.push({
          employeeId: result.assignedExceptionEmp.id,
          title: `Phân công xử lý sự cố đơn #${orderCodeStr}`,
          content: `Hồ sơ sự cố đơn hàng #${orderCodeStr} vừa được chuyển giao cho bạn tiếp nhận và giải quyết${noteText}.`,
          data: {
            orderId: id,
            orderCode: orderCodeStr,
            status: dto.status,
            event: 'order_exception',
          },
        });
      }

      await this.notifications.notifyOrderUpdates(statusNotifs);
    }

    if (
      user.role === 'employee' &&
      (dto.notifyTarget === 'admin' || dto.notifyTarget === 'both')
    ) {
      this.realtime.emitToAdmins('notification:created', {
        orderId: id,
        orderCode: result.updated.orderCode,
      });
    }
    if (result.assignedExceptionEmp) {
      this.realtime.emitToUser(
        result.assignedExceptionEmp.id,
        'order:exception',
        {
          orderId: id,
          orderCode: result.updated.orderCode,
          note: result.auditNote,
        },
      );
      this.realtime.emitToEmployees('order:exception', {
        orderId: id,
        orderCode: result.updated.orderCode,
      });
    }
    if (user.role === 'vendor') {
      return this.sanitizeOrderForVendor(result.updated, user.userID);
    }
    return result.updated;
  }

  /**
   * Kích hoạt khảo sát sau khi đơn hàng hoàn tất (dùng chung cho cả OrdersService và ShippingService).
   */
  private extractCancelRefundRequest(statusHistory: any[] = []) {
    let pendingRequest: {
      type: 'cancel_refund' | 'refund';
      reason: string;
      requestedAt: Date;
    } | null = null;
    let lastDecision: {
      status: 'approved' | 'rejected';
      note: string;
      decidedAt: Date;
    } | null = null;

    const chronological = [...(statusHistory || [])].sort(
      (a, b) =>
        new Date(a?.createdAt || 0).getTime() -
        new Date(b?.createdAt || 0).getTime(),
    );

    for (const h of chronological) {
      const note = h.note || '';
      if (note.startsWith('[YÊU CẦU HỦY & HOÀN TIỀN]')) {
        pendingRequest = {
          type: 'cancel_refund',
          reason: note.replace('[YÊU CẦU HỦY & HOÀN TIỀN]', '').trim(),
          requestedAt: h.createdAt,
        };
        lastDecision = null;
      } else if (note.startsWith('[YÊU CẦU HOÀN TIỀN]')) {
        pendingRequest = {
          type: 'refund',
          reason: note.replace('[YÊU CẦU HOÀN TIỀN]', '').trim(),
          requestedAt: h.createdAt,
        };
        lastDecision = null;
      } else if (
        note.startsWith('[CHẤP NHẬN HỦY & HOÀN TIỀN]') ||
        note.startsWith('[CHẤP NHẬN HOÀN TIỀN]')
      ) {
        lastDecision = {
          status: 'approved',
          note: note
            .replace('[CHẤP NHẬN HỦY & HOÀN TIỀN]', '')
            .replace('[CHẤP NHẬN HOÀN TIỀN]', '')
            .trim(),
          decidedAt: h.createdAt,
        };
        pendingRequest = null;
      } else if (note.startsWith('[TỪ CHỐI YÊU CẦU HOÀN TIỀN]')) {
        lastDecision = {
          status: 'rejected',
          note: note.replace('[TỪ CHỐI YÊU CẦU HOÀN TIỀN]', '').trim(),
          decidedAt: h.createdAt,
        };
        pendingRequest = null;
      }
    }

    if (pendingRequest) {
      return { status: 'pending' as const, ...pendingRequest };
    }
    if (lastDecision) {
      return lastDecision;
    }
    return null;
  }

  private findHandlingCoordinatorId(order: any): string | null {
    if (order?.assignedEmployeeId) {
      const assignedDept = (
        order.assignedEmployee?.department || ''
      ).toLowerCase();
      if (
        !assignedDept ||
        assignedDept.includes('điều phối') ||
        assignedDept.includes('vendor')
      ) {
        return order.assignedEmployeeId;
      }
    }
    const history = [...(order.statusHistory || [])].sort(
      (a, b) =>
        new Date(b?.createdAt || 0).getTime() -
        new Date(a?.createdAt || 0).getTime(),
    );
    const found = history.find(
      (h) =>
        h.employee &&
        (h.employee.department?.toLowerCase().includes('điều phối') ||
          h.employee.department?.toLowerCase().includes('vendor')),
    );
    return (
      found?.employee?.id ||
      found?.employeeId ||
      order?.assignedEmployeeId ||
      null
    );
  }

  private async submitPrepaidCancelRequest(
    current: any,
    reason: string | undefined,
    user: UserInfo,
  ) {
    const existingReq = this.extractCancelRefundRequest(current.statusHistory);
    if (existingReq?.status === 'pending') {
      throw new BadRequestException(
        'Yêu cầu hủy đơn & hoàn tiền đã được gửi và đang chờ nhân viên điều phối xử lý',
      );
    }

    const reasonText =
      reason?.trim() || 'Khách hàng yêu cầu hủy đơn đã thanh toán trước';
    const updated = await this.prisma.extendedTransaction(async (tx) => {
      await tx.orderStatusHistory.create({
        data: {
          orderId: current.id,
          clientId: user.userID,
          fromStatus: current.status,
          toStatus: current.status,
          note: `[YÊU CẦU HỦY & HOÀN TIỀN] ${reasonText}`,
        },
      });
      return tx.order.findUniqueOrThrow({
        where: { id: current.id },
        include: orderInclude,
      });
    });

    this.emitOrder(updated, 'order:updated');
    const coordinatorId = this.findHandlingCoordinatorId(updated);
    if (coordinatorId) {
      this.realtime.emitToUser(coordinatorId, 'order:updated', {
        orderId: updated.id,
        orderCode: updated.orderCode,
        type: 'cancel_refund_requested',
      });
      if (this.notifications) {
        await this.notifications.notifyOrderUpdates([
          {
            employeeId: coordinatorId,
            title: `Yêu cầu hủy & hoàn tiền đơn #${updated.orderCode}`,
            content: `Khách hàng vừa gửi yêu cầu hủy đơn trả trước #${updated.orderCode}: "${reasonText}".`,
            data: {
              orderId: updated.id,
              orderCode: updated.orderCode,
              status: updated.status,
              event: 'cancel_refund_requested',
            },
          },
        ]);
      }
    }

    return {
      requested: true,
      type: 'cancel_refund',
      message:
        'Đã gửi yêu cầu hủy đơn & hoàn tiền tới nhân viên điều phối phụ trách.',
      order: updated,
    };
  }

  async requestRefund(id: string, reason: string | undefined, user: UserInfo) {
    const current = await this.prisma.extended.order.findUnique({
      where: { id },
      include: orderInclude,
    });
    if (!current || current.clientId !== user.userID) {
      throw new NotFoundException('Đơn hàng không tồn tại');
    }
    if (current.status !== OrderStatus.completed) {
      throw new BadRequestException(
        'Chỉ có thể gửi yêu cầu hoàn tiền cho đơn hàng đã giao thành công',
      );
    }
    if (current.payment?.status === PaymentStatus.refunded) {
      throw new BadRequestException('Đơn hàng này đã được hoàn tiền trước đó');
    }
    if (current.payment?.status !== PaymentStatus.paid) {
      throw new BadRequestException('Đơn hàng chưa ghi nhận thanh toán');
    }
    const existingReq = this.extractCancelRefundRequest(current.statusHistory);
    if (existingReq?.status === 'pending') {
      throw new BadRequestException(
        'Yêu cầu hoàn tiền đã được gửi và đang chờ nhân viên điều phối xử lý',
      );
    }

    const reasonText =
      reason?.trim() || 'Khách hàng yêu cầu hoàn tiền sau khi nhận hàng';
    const updated = await this.prisma.extendedTransaction(async (tx) => {
      await tx.orderStatusHistory.create({
        data: {
          orderId: id,
          clientId: user.userID,
          fromStatus: OrderStatus.completed,
          toStatus: OrderStatus.completed,
          note: `[YÊU CẦU HOÀN TIỀN] ${reasonText}`,
        },
      });
      return tx.order.findUniqueOrThrow({
        where: { id },
        include: orderInclude,
      });
    });

    this.emitOrder(updated, 'order:updated');
    const coordinatorId = this.findHandlingCoordinatorId(updated);
    if (coordinatorId) {
      this.realtime.emitToUser(coordinatorId, 'order:updated', {
        orderId: updated.id,
        orderCode: updated.orderCode,
        type: 'refund_requested',
      });
      if (this.notifications) {
        await this.notifications.notifyOrderUpdates([
          {
            employeeId: coordinatorId,
            title: `Yêu cầu hoàn tiền đơn #${updated.orderCode}`,
            content: `Khách hàng vừa gửi yêu cầu hoàn tiền sau giao cho đơn #${updated.orderCode}: "${reasonText}".`,
            data: {
              orderId: updated.id,
              orderCode: updated.orderCode,
              status: updated.status,
              event: 'refund_requested',
            },
          },
        ]);
      }
    }

    return {
      requested: true,
      type: 'refund',
      message: 'Đã gửi yêu cầu hoàn tiền tới nhân viên điều phối phụ trách.',
      order: updated,
    };
  }

  async decideRefundRequest(
    id: string,
    dto: { action: 'approve' | 'reject'; note?: string },
    user: UserInfo,
  ) {
    if (!dto?.action || !['approve', 'reject'].includes(dto.action)) {
      throw new BadRequestException('Hành động không hợp lệ');
    }

    if (user.role === 'employee') {
      const emp = await this.prisma.extended.employee.findUnique({
        where: { id: user.userID },
        select: { id: true, department: true, permissions: true },
      });
      const isCoordinator =
        this.hasEmployeeOrderPerm(emp, 'confirm') ||
        this.hasEmployeeOrderPerm(emp, 'dispatch');
      if (!isCoordinator) {
        throw new ForbiddenException(
          'Chỉ nhân viên thuộc Bộ phận Điều phối & Liên kết Vendor mới có quyền duyệt yêu cầu hoàn tiền / hủy đơn',
        );
      }
    }

    const actorData: { adminId?: string; employeeId?: string } =
      user.role === 'admin'
        ? { adminId: user.userID }
        : { employeeId: user.userID };

    const updated = await this.prisma.extendedTransaction(
      async (tx) => {
        const current = await tx.order.findUnique({
          where: { id },
          include: orderInclude,
        });
        if (!current) {
          throw new NotFoundException('Đơn hàng không tồn tại');
        }

        if (user.role === 'employee') {
          const handlingCoordinatorId = this.findHandlingCoordinatorId(current);
          const isAssignedToMe =
            current.assignedEmployeeId === user.userID ||
            handlingCoordinatorId === user.userID;
          if (!isAssignedToMe) {
            throw new ForbiddenException(
              'Bạn không có quyền xét duyệt yêu cầu hoàn tiền của đơn hàng do điều phối viên khác phụ trách',
            );
          }
        }

        const req = this.extractCancelRefundRequest(current.statusHistory);
        if (!req || req.status !== 'pending') {
          throw new BadRequestException(
            'Đơn hàng không có yêu cầu hủy / hoàn tiền nào đang chờ duyệt',
          );
        }

        if (dto.action === 'approve') {
          if (req.type === 'cancel_refund') {
            if (
              current.status !== OrderStatus.pending &&
              current.status !== OrderStatus.confirmed &&
              current.status !== OrderStatus.processing
            ) {
              throw new BadRequestException(
                'Đơn hàng đã chuyển sang trạng thái vận chuyển hoặc hoàn tất, không thể duyệt hủy trước giao hàng',
              );
            }

            const claimed = await tx.order.updateMany({
              where: { id, status: current.status },
              data: { status: OrderStatus.cancelled, cancelledAt: new Date() },
            });
            if (!claimed.count) {
              throw new ConflictException(
                'Đơn hàng vừa thay đổi trạng thái, vui lòng tải lại và thử lại',
              );
            }

            if (current.payment) {
              const paidClaim = await tx.payment.updateMany({
                where: { orderId: id, status: PaymentStatus.paid },
                data: { status: PaymentStatus.refunded },
              });
              if (
                !paidClaim.count &&
                current.payment.status === PaymentStatus.paid
              ) {
                throw new ConflictException(
                  'Yêu cầu hoàn tiền đã được xử lý bởi phiên làm việc khác',
                );
              }
            }

            const cancelledParcels = new Set(
              current.vendorOrders
                .filter(
                  (parcel) => parcel.status === VendorOrderStatus.cancelled,
                )
                .map((parcel) => parcel.id),
            );
            for (const detail of current.details.filter(
              (detail) =>
                !detail.vendorOrderId ||
                !cancelledParcels.has(detail.vendorOrderId),
            )) {
              await tx.productVariant.update({
                where: { id: detail.productVariantId },
                data: { stock: { increment: detail.quantity } },
              });
            }

            const usages = current.voucherDetails.filter(
              (detail) => !detail.reversedAt,
            );
            for (const usage of usages) {
              await tx.voucherDetail.update({
                where: { id: usage.id },
                data: { reversedAt: new Date() },
              });
              await tx.voucher.updateMany({
                where: { id: usage.voucherId, usedQuantity: { gt: 0 } },
                data: { usedQuantity: { decrement: 1 } },
              });
            }

            await tx.vendorOrder.updateMany({
              where: { orderId: id, status: { not: 'delivered' } },
              data: { status: 'cancelled' },
            });

            await tx.shipment.updateMany({
              where: { orderId: id, status: { not: ShipmentStatus.delivered } },
              data: {
                status: ShipmentStatus.returned,
                failedReason:
                  dto.note || 'Điều phối viên chấp thuận hủy đơn & hoàn tiền',
                notes:
                  dto.note || 'Điều phối viên chấp thuận hủy đơn & hoàn tiền',
              },
            });

            await tx.orderStatusHistory.create({
              data: {
                orderId: id,
                ...actorData,
                fromStatus: current.status,
                toStatus: OrderStatus.cancelled,
                note: `[CHẤP NHẬN HỦY & HOÀN TIỀN] ${dto.note?.trim() || 'Nhân viên điều phối đã chấp thuận hủy đơn và hoàn trả tiền cho khách hàng'}`,
              },
            });
          } else if (
            req.type === 'refund' &&
            current.status === OrderStatus.completed
          ) {
            if (
              !current.payment ||
              current.payment.status !== PaymentStatus.paid
            ) {
              throw new ConflictException(
                'Đơn hàng này đã được hoàn tiền hoặc chưa ghi nhận thanh toán',
              );
            }
            const paidClaim = await tx.payment.updateMany({
              where: { orderId: id, status: PaymentStatus.paid },
              data: { status: PaymentStatus.refunded },
            });
            if (!paidClaim.count) {
              throw new ConflictException(
                'Yêu cầu hoàn tiền đã được xử lý bởi phiên làm việc khác',
              );
            }

            await tx.orderStatusHistory.create({
              data: {
                orderId: id,
                ...actorData,
                fromStatus: current.status,
                toStatus: current.status,
                note: `[CHẤP NHẬN HOÀN TIỀN] ${dto.note?.trim() || 'Nhân viên điều phối đã chấp thuận hoàn tiền cho khách hàng'}`,
              },
            });
          } else {
            throw new BadRequestException(
              'Trạng thái đơn hàng hiện tại không hợp lệ để phê duyệt hoàn tiền',
            );
          }
        } else {
          await tx.orderStatusHistory.create({
            data: {
              orderId: id,
              ...actorData,
              fromStatus: current.status,
              toStatus: current.status,
              note: `[TỪ CHỐI YÊU CẦU HOÀN TIỀN] ${dto.note?.trim() || 'Yêu cầu chưa đáp ứng điều kiện hoàn tiền'}`,
            },
          });
        }

        return tx.order.findUniqueOrThrow({
          where: { id },
          include: orderInclude,
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    if (this.notifications && updated.clientId) {
      const isApproved = dto.action === 'approve';
      await this.notifications.notifyOrderUpdates([
        {
          clientId: updated.clientId,
          title: isApproved
            ? `Đã hoàn tiền đơn #${updated.orderCode}`
            : `Từ chối yêu cầu hoàn tiền đơn #${updated.orderCode}`,
          content: isApproved
            ? `Yêu cầu hoàn tiền cho đơn hàng #${updated.orderCode} đã được phê duyệt.`
            : `Yêu cầu hoàn tiền đơn #${updated.orderCode} bị từ chối${dto.note?.trim() ? `: "${dto.note.trim()}"` : '.'}`,
          data: {
            orderId: updated.id,
            orderCode: updated.orderCode,
            status: updated.status,
            event: isApproved ? 'refund_approved' : 'refund_rejected',
          },
        },
      ]);
    }

    this.emitOrder(updated, 'order:updated');
    return updated;
  }

  async deliverOrderCompletedSurveys(
    tx: Prisma.TransactionClient,
    orderId: string,
  ) {
    return this.surveysService.deliverForOrder(
      tx,
      orderId,
      SurveyTriggerType.after_order_completed,
    );
  }

  emitSurveyNotifications(
    notifications: Awaited<ReturnType<SurveysService['deliverForOrder']>>,
  ) {
    this.surveysService.emitNotifications(notifications);
  }

  /**
   * Tìm nhân viên tiếp nhận & chuyển đơn thuộc Bộ phận Điều phối & Liên kết Vendor
   */
  async findBestHandlingEmployee(
    tx?: Prisma.TransactionClient,
    excludeEmployeeId?: string,
  ) {
    return this.pickRandomActiveEmployee(
      DEPARTMENT_KEYWORDS.VENDOR_COORDINATION,
      tx,
      excludeEmployeeId,
    );
  }

  /**
   * Tìm nhân viên xử lý sự cố & ngoại lệ thuộc Bộ phận Xử lý Sự cố & Ngoại lệ Đơn
   */
  async findBestExceptionEmployee(tx?: Prisma.TransactionClient) {
    return this.pickRandomActiveEmployee(DEPARTMENT_KEYWORDS.EXCEPTION, tx);
  }

  /**
   * Chọn ngẫu nhiên một nhân viên đang hoạt động có phòng ban chứa từ khóa.
   */
  private async pickRandomActiveEmployee(
    departmentKeyword: string,
    tx?: Prisma.TransactionClient,
    excludeEmployeeId?: string,
  ) {
    const client =
      tx || (this.prisma.extended as unknown as Prisma.TransactionClient);
    const candidates = await client.employee.findMany({
      where: {
        status: 'active',
        deletedAt: null,
        department: { contains: departmentKeyword, mode: 'insensitive' },
        ...(excludeEmployeeId ? { id: { not: excludeEmployeeId } } : {}),
      },
      select: {
        id: true,
        fullName: true,
        employeeCode: true,
        department: true,
        phone: true,
      },
    });

    if (!candidates.length) return null;
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  /**
   * Tìm nhân viên bưu tá giao hàng thuộc Phòng Vận chuyển & Giao nhận
   * Tuyệt đối không trùng với nhân viên tiếp nhận đơn; ưu tiên phân bưu tá riêng cho từng đơn nhỏ trong cùng lượt đặt.
   */
  async findBestShipperEmployee(
    tx?: Prisma.TransactionClient,
    excludeEmployeeId?: string,
    preferExcludeIds?: string[],
    extraLoadMap?: Map<string, number>,
  ) {
    const client =
      tx || (this.prisma.extended as unknown as Prisma.TransactionClient);
    const pool = await loadShipperPoolWithLoads(client, { excludeEmployeeId });
    return pickNextShipperFromPool(pool, {
      excludeEmployeeId,
      preferExcludeIds,
      extraLoadMap,
      incrementLoad: false,
    });
  }

  private isShippingDepartment(department?: string | null): boolean {
    return isShippingDept(department);
  }

  private getBatchClientKey(order: {
    clientId?: string | null;
    receiverName?: string | null;
    receiverPhone?: string | null;
  }): string {
    return (
      order.clientId ||
      `${order.receiverName || ''}_${order.receiverPhone || ''}`
    );
  }

  private getBatchAddressKey(shippingAddress?: string | null): string {
    return (shippingAddress || '').trim().toLowerCase();
  }

  private groupOrdersByBatchHeaders<
    T extends {
      id: string;
      clientId?: string | null;
      receiverName?: string | null;
      receiverPhone?: string | null;
      shippingAddress?: string | null;
      createdAt: Date | string;
    },
  >(rows: T[]): Array<{ groupId: string; orderIds: string[]; rows: T[] }> {
    const groups: Array<{
      groupId: string;
      clientKey: string;
      addressKey: string;
      firstCreatedAtTime: number;
      orderIds: string[];
      rows: T[];
    }> = [];

    for (const row of rows) {
      const clientKey = this.getBatchClientKey(row);
      const addressKey = this.getBatchAddressKey(row.shippingAddress);
      const orderTime = new Date(row.createdAt).getTime();

      let matchedGroup: (typeof groups)[number] | undefined;
      for (let i = groups.length - 1; i >= 0; i -= 1) {
        const g = groups[i];
        if (Math.abs(g.firstCreatedAtTime - orderTime) > 60 * 1000) {
          break;
        }
        if (g.clientKey === clientKey && g.addressKey === addressKey) {
          matchedGroup = g;
          break;
        }
      }

      if (matchedGroup) {
        matchedGroup.orderIds.push(row.id);
        matchedGroup.rows.push(row);
      } else {
        groups.push({
          groupId: row.id,
          clientKey,
          addressKey,
          firstCreatedAtTime: orderTime,
          orderIds: [row.id],
          rows: [row],
        });
      }
    }

    return groups;
  }

  private async findBatchSiblingOrders(
    db: Prisma.TransactionClient,
    order: {
      id: string;
      clientId: string;
      shippingAddress: string | null;
      createdAt: Date;
      status: OrderStatus;
    },
  ) {
    if (typeof db.order?.findMany !== 'function') {
      return [order];
    }
    const orderTime = new Date(order.createdAt).getTime();
    const candidates = await db.order.findMany({
      where: {
        clientId: order.clientId,
        createdAt: {
          gte: new Date(orderTime - 60 * 1000),
          lte: new Date(orderTime + 60 * 1000),
        },
      },
      select: {
        id: true,
        clientId: true,
        shippingAddress: true,
        createdAt: true,
        status: true,
      },
      orderBy: { createdAt: 'asc' },
    });
    const targetAddr = this.getBatchAddressKey(order.shippingAddress);
    const matched = candidates.filter(
      (c) => this.getBatchAddressKey(c.shippingAddress) === targetAddr,
    );
    return matched.length > 0 ? matched : [order];
  }

  private sanitizeOrderForCourier(order: any, courierId: string) {
    const myShipments = Array.isArray(order.shipments)
      ? order.shipments.filter((s: any) => s.carrierId === courierId)
      : order.shipments;
    const myVendorOrderIds = new Set(
      (myShipments || [])
        .map((s: any) => s.vendorOrderId)
        .filter((id: any): id is string => Boolean(id)),
    );
    const hasMultiVendorOrders = (order.vendorOrders || []).length > 1;
    const vendorOrders =
      hasMultiVendorOrders && myVendorOrderIds.size > 0
        ? order.vendorOrders.filter((vo: any) => myVendorOrderIds.has(vo.id))
        : order.vendorOrders;
    const details =
      hasMultiVendorOrders && myVendorOrderIds.size > 0
        ? (order.details || []).filter(
            (d: any) =>
              !d.vendorOrderId || myVendorOrderIds.has(d.vendorOrderId),
          )
        : order.details;

    return {
      ...order,
      ...(myShipments !== undefined && { shipments: myShipments }),
      ...(vendorOrders !== undefined && { vendorOrders }),
      ...(details !== undefined && { details }),
    };
  }

  async assignOrder(id: string, dto: AssignOrderDto, user: UserInfo) {
    const [order, employee] = await Promise.all([
      this.prisma.extended.order.findUnique({
        where: { id },
        include: { shipments: true, vendorOrders: true },
      }),
      this.prisma.extended.employee.findUnique({
        where: { id: dto.employeeId },
        select: {
          id: true,
          fullName: true,
          employeeCode: true,
          phone: true,
          department: true,
          status: true,
          deletedAt: true,
        },
      }),
    ]);
    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng');
    }
    if (
      order.status === OrderStatus.completed ||
      order.status === OrderStatus.cancelled
    ) {
      throw new BadRequestException('Không thể phân công đơn hàng đã kết thúc');
    }

    if (!employee) {
      throw new NotFoundException('Không tìm thấy nhân viên được chỉ định');
    }
    if (employee.status !== 'active' || employee.deletedAt) {
      throw new BadRequestException(
        'Nhân viên được chỉ định không còn hoạt động',
      );
    }

    const isShipper = isShippingDept(employee.department);
    const isHandling = isHandlingDept(employee.department);
    const isException = isExceptionDept(employee.department);

    const result = await this.prisma.extendedTransaction(async (tx) => {
      let historyNote = '';

      if (isShipper) {
        const shipments = await tx.shipment.findMany({
          where: { orderId: id },
        });

        if (!shipments.length) {
          await this.createShipmentWithInitialEvent(tx, {
            orderId: id,
            carrierId: employee.id,
            status: ShipmentStatus.assigned,
            shippingAddress: order.shippingAddress,
            receiverName: order.receiverName,
            receiverPhone: order.receiverPhone,
            notes:
              dto.note ||
              `Admin chỉ định bưu tá ${employee.fullName} (${employee.employeeCode})`,
            eventLocation: 'Trung tâm điều phối MIVA Hub',
            eventDescription: `Admin chỉ định bưu tá giao nhận ${employee.fullName} (${employee.employeeCode})${dto.note ? `: ${dto.note}` : ''}`,
            actorRole: user.role,
            actorId: user.userID,
          });
        } else {
          for (const s of shipments) {
            await tx.shipment.update({
              where: { id: s.id },
              data: {
                carrierId: employee.id,
                carrierType: 'employee',
                status:
                  s.status === ShipmentStatus.pending
                    ? ShipmentStatus.assigned
                    : s.status,
                notes: dto.note
                  ? `${s.notes ? s.notes + '\n' : ''}${dto.note}`
                  : s.notes,
              },
            });

            await tx.shipmentEvent.create({
              data: {
                shipmentId: s.id,
                status:
                  s.status === ShipmentStatus.pending
                    ? ShipmentStatus.assigned
                    : s.status,
                location: 'Trung tâm điều phối MIVA Hub',
                description: `Admin chỉ định bưu tá giao nhận ${employee.fullName} (${employee.employeeCode})${dto.note ? `: ${dto.note}` : ''}`,
                actorRole: user.role,
                actorId: user.userID,
              },
            });
          }
        }

        historyNote = `[Chỉ định Bưu tá] Admin đã phân công bưu tá [${employee.fullName} / ${employee.employeeCode}] (Phòng Vận chuyển & Giao nhận) phụ trách vận chuyển giao nhận${dto.note ? `. Ghi chú: ${dto.note}` : ''}`;
      } else if (isHandling) {
        historyNote = `[Chỉ định Điều phối] Admin đã phân công nhân viên [${employee.fullName} / ${employee.employeeCode}] (Bộ phận Điều phối & Liên kết Vendor) phụ trách tiếp nhận & liên kết Vendor${dto.note ? `. Ghi chú: ${dto.note}` : ''}`;
      } else if (isException) {
        historyNote = `[Chỉ định Xử lý Sự cố] Admin đã phân công chuyên viên [${employee.fullName} / ${employee.employeeCode}] (Bộ phận Xử lý Sự cố & Ngoại lệ Đơn) tiếp nhận & xử lý sự cố${dto.note ? `. Ghi chú: ${dto.note}` : ''}`;
      } else {
        historyNote = `[Điều phối Admin] Đã phân công đơn hàng cho nhân viên [${employee.fullName} / ${employee.employeeCode}] (${employee.department || 'Bộ phận Vận hành'})${dto.note ? `. Ghi chú: ${dto.note}` : ''}`;
      }

      // Nếu phân công Điều phối viên (Ban Điều phối & Vendor), đồng bộ chung 1 điều phối viên cho toàn bộ đơn nhỏ cùng lượt đặt
      let targetOrders: Array<{ id: string; status: OrderStatus }> = [order];
      if (isHandling) {
        const siblings = await this.findBatchSiblingOrders(tx, order);
        const activeSiblings = siblings.filter(
          (s) =>
            s.id === id ||
            (s.status !== OrderStatus.completed &&
              s.status !== OrderStatus.cancelled),
        );
        if (activeSiblings.length > 0) {
          targetOrders = activeSiblings;
        }
      }

      if (!isShipper) {
        await tx.order.updateMany({
          where: { id: { in: targetOrders.map((t) => t.id) } },
          data: { assignedEmployeeId: employee.id },
        });
      }

      for (const target of targetOrders) {
        const siblingSuffix =
          isHandling && targetOrders.length > 1
            ? ` (Dùng chung 1 điều phối viên cho ${targetOrders.length} đơn con)`
            : '';
        await tx.orderStatusHistory.create({
          data: {
            orderId: target.id,
            ...(user.role === 'admin' ? { adminId: user.userID } : {}),
            employeeId: employee.id,
            fromStatus: target.status,
            toStatus: target.status,
            note: `${historyNote}${siblingSuffix}`,
          },
        });
      }

      const updatedPrimary = await tx.order.findUniqueOrThrow({
        where: { id },
        include: orderInclude,
      });
      const siblingIds = targetOrders
        .map((t) => t.id)
        .filter((sid) => sid !== id);
      const updatedSiblings =
        siblingIds.length > 0 && typeof tx.order.findMany === 'function'
          ? await tx.order.findMany({
              where: { id: { in: siblingIds } },
              include: orderInclude,
            })
          : [];

      return { updatedPrimary, updatedSiblings };
    });

    const { updatedPrimary: updated, updatedSiblings } = result;
    this.emitOrder(updated, 'order:updated');
    for (const sib of updatedSiblings) {
      this.emitOrder(sib, 'order:updated');
    }

    if (isShipper) {
      const firstShipment = updated.shipments?.[0];
      this.realtime.emitToUser(employee.id, 'shipment:assigned', {
        shipmentId: firstShipment?.id,
        orderId: updated.id,
        orderCode: updated.orderCode,
        trackingNumber: firstShipment?.trackingNumber,
      });
    } else if (isHandling) {
      this.realtime.emitToUser(employee.id, 'order:assigned', {
        orderId: updated.id,
        orderCode: updated.orderCode,
      });
    } else if (isException) {
      this.realtime.emitToUser(employee.id, 'order:exception', {
        orderId: updated.id,
        orderCode: updated.orderCode,
        reason: dto.note || 'Admin chỉ định xử lý sự cố',
      });
    }

    if (this.notifications) {
      const siblingNote =
        isHandling && updatedSiblings.length > 0
          ? ` (gồm ${updatedSiblings.length + 1} đơn cùng lượt đặt)`
          : '';
      const assignTitle = isShipper
        ? `Phân công giao vận đơn #${updated.orderCode}`
        : isException
          ? `Phân công xử lý sự cố đơn #${updated.orderCode}`
          : `Phân công tiếp nhận đơn #${updated.orderCode}`;
      await this.notifications.notifyOrderUpdates([
        {
          employeeId: employee.id,
          title: assignTitle,
          content: `Admin vừa phân công bạn phụ trách đơn hàng #${updated.orderCode}${siblingNote}${dto.note ? `. Ghi chú: ${dto.note}` : ''}.`,
          data: {
            orderId: updated.id,
            orderCode: updated.orderCode,
            shipmentId: updated.shipments?.[0]?.id,
            event: isShipper ? 'shipment_assigned' : 'order_assigned',
          },
        },
      ]);
    }

    return updated;
  }

  async autoAssignOrder(
    id: string,
    user: UserInfo,
    departmentType?: 'handling' | 'shipping' | 'exception',
  ) {
    const order = await this.prisma.extended.order.findUnique({
      where: { id },
      include: { shipments: true },
    });
    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng');
    }

    let targetDept = departmentType;
    if (!targetDept) {
      const hasFailedShipment = order.shipments?.some(
        (s) =>
          s.status === ShipmentStatus.failed ||
          s.status === ShipmentStatus.returned,
      );
      const hasCarrier = order.shipments?.some((s) => Boolean(s.carrierId));
      if (order.status === OrderStatus.cancelled || hasFailedShipment) {
        targetDept = 'exception';
      } else if (!hasCarrier || order.status === OrderStatus.shipping) {
        targetDept = 'shipping';
      } else {
        targetDept = 'handling';
      }
    }

    let candidate: {
      id: string;
      fullName: string;
      employeeCode: string;
      department: string;
    } | null = null;
    let deptTitle = '';

    if (targetDept === 'exception') {
      candidate = await this.findBestExceptionEmployee();
      deptTitle = 'Bộ phận Xử lý Sự cố & Ngoại lệ Đơn';
    } else if (targetDept === 'shipping') {
      candidate = await this.findBestShipperEmployee();
      deptTitle = 'Phòng Vận chuyển & Giao nhận';
    } else {
      candidate = await this.findBestHandlingEmployee();
      deptTitle = 'Bộ phận Điều phối & Liên kết Vendor';
    }

    if (!candidate) {
      throw new BadRequestException(
        `Không tìm thấy nhân viên đang hoạt động thuộc ${deptTitle}`,
      );
    }

    const note = `Hệ thống tự động phân công ngẫu nhiên nhân sự thuộc ${deptTitle}: ${candidate.fullName} (${candidate.employeeCode})`;
    return this.assignOrder(id, { employeeId: candidate.id, note }, user);
  }

  async autoAssignAll(user: UserInfo) {
    const [unassignedShipments, ordersWithoutShipment, shipperPool] =
      await Promise.all([
        this.prisma.extended.shipment.findMany({
          where: {
            carrierId: null,
            order: {
              status: { notIn: [OrderStatus.completed, OrderStatus.cancelled] },
            },
          },
          select: {
            id: true,
            orderId: true,
            trackingNumber: true,
            order: { select: { status: true } },
          },
          take: 200,
        }),
        this.prisma.extended.order.findMany({
          where: {
            shipments: { none: {} },
            status: { notIn: [OrderStatus.completed, OrderStatus.cancelled] },
          },
          select: {
            id: true,
            status: true,
            shippingAddress: true,
            receiverName: true,
            receiverPhone: true,
          },
          take: 200,
        }),
        loadShipperPoolWithLoads(this.prisma.extended),
      ]);

    if (!shipperPool.candidates.length) {
      return {
        success: true,
        message: 'Đã tự động phân công bưu tá thành công cho 0 đơn / kiện hàng',
        assignedCount: 0,
      };
    }

    const shipmentAssignments = unassignedShipments
      .map((shipment) => ({
        shipment,
        bestEmp: pickNextShipperFromPool(shipperPool),
      }))
      .filter(
        (
          item,
        ): item is {
          shipment: (typeof unassignedShipments)[number];
          bestEmp: NonNullable<ReturnType<typeof pickNextShipperFromPool>>;
        } => Boolean(item.bestEmp),
      );

    const orderAssignments = ordersWithoutShipment
      .map((order) => ({
        order,
        bestEmp: pickNextShipperFromPool(shipperPool),
      }))
      .filter(
        (
          item,
        ): item is {
          order: (typeof ordersWithoutShipment)[number];
          bestEmp: NonNullable<ReturnType<typeof pickNextShipperFromPool>>;
        } => Boolean(item.bestEmp),
      );

    const CHUNK_SIZE = 50;
    for (let i = 0; i < shipmentAssignments.length; i += CHUNK_SIZE) {
      const chunk = shipmentAssignments.slice(i, i + CHUNK_SIZE);
      await this.prisma.extendedTransaction(async (tx) => {
        await Promise.all([
          ...chunk.map(({ shipment, bestEmp }) =>
            tx.shipment.update({
              where: { id: shipment.id },
              data: {
                carrierId: bestEmp.id,
                carrierType: 'employee',
                status: ShipmentStatus.assigned,
                notes: `Hệ thống tự động phân công cho ${bestEmp.fullName} (${bestEmp.employeeCode}) - Phòng Vận chuyển & Giao nhận`,
              },
            }),
          ),
          tx.shipmentEvent.createMany({
            data: chunk.map(({ shipment, bestEmp }) => ({
              shipmentId: shipment.id,
              status: ShipmentStatus.assigned,
              location: 'Trung tâm phân phối MIVA Hub',
              description: `Hệ thống tự động phân công kiện hàng cho nhân sự ${bestEmp.fullName} (${bestEmp.employeeCode}) (Phòng Vận chuyển & Giao nhận)`,
              actorRole: user.role,
              actorId: user.userID,
            })),
          }),
          tx.orderStatusHistory.createMany({
            data: chunk.map(({ shipment, bestEmp }) => ({
              orderId: shipment.orderId,
              employeeId: bestEmp.id,
              fromStatus: shipment.order.status,
              toStatus: shipment.order.status,
              note: `[Tự động phân công] Hệ thống phân công bưu tá [${bestEmp.fullName} / ${bestEmp.employeeCode}] (Phòng Vận chuyển & Giao nhận) phụ trách kiện ${shipment.trackingNumber}`,
            })),
          }),
        ]);
      });

      for (const { shipment, bestEmp } of chunk) {
        const payload = {
          shipmentId: shipment.id,
          orderId: shipment.orderId,
          status: ShipmentStatus.assigned,
        };
        this.realtime.emitToAdmins('shipment:updated', payload);
        this.realtime.emitToEmployees('shipment:updated', payload);
        this.realtime.emitToUser(bestEmp.id, 'shipment:updated', payload);
      }
    }

    for (let i = 0; i < orderAssignments.length; i += CHUNK_SIZE) {
      const chunk = orderAssignments.slice(i, i + CHUNK_SIZE);
      await this.prisma.extendedTransaction(async (tx) => {
        await Promise.all([
          ...chunk.map(({ order, bestEmp }) =>
            this.createShipmentWithInitialEvent(tx, {
              orderId: order.id,
              carrierId: bestEmp.id,
              status: ShipmentStatus.assigned,
              shippingAddress: order.shippingAddress,
              receiverName: order.receiverName,
              receiverPhone: order.receiverPhone,
              notes: `Hệ thống tự động phân công cho ${bestEmp.fullName} (${bestEmp.employeeCode}) - Phòng Vận chuyển & Giao nhận`,
              eventLocation: 'Trung tâm phân phối MIVA Hub',
              eventDescription: `Hệ thống tự động phân công kiện hàng cho bưu tá ${bestEmp.fullName} (${bestEmp.employeeCode}) (Phòng Vận chuyển & Giao nhận)`,
              actorRole: user.role,
              actorId: user.userID,
            }),
          ),
          tx.orderStatusHistory.createMany({
            data: chunk.map(({ order, bestEmp }) => ({
              orderId: order.id,
              employeeId: bestEmp.id,
              fromStatus: order.status,
              toStatus: order.status,
              note: `[Tự động phân công] Hệ thống phân công bưu tá [${bestEmp.fullName} / ${bestEmp.employeeCode}] (Phòng Vận chuyển & Giao nhận) phụ trách giao nhận đơn hàng`,
            })),
          }),
        ]);
      });
    }

    const count = shipmentAssignments.length + orderAssignments.length;
    return {
      success: true,
      message: `Đã tự động phân công bưu tá thành công cho ${count} đơn / kiện hàng`,
      assignedCount: count,
    };
  }

  private async assertCanView(
    order: any,
    user: UserInfo,
    prefetchedEmp?: {
      department: string | null;
      assignedOrderScope: string;
    } | null,
  ) {
    if (user.role === 'admin' || order.clientId === user.userID) return;

    if (user.role === 'employee') {
      const emp =
        prefetchedEmp !== undefined
          ? prefetchedEmp
          : await this.prisma.extended.employee.findUnique({
              where: { id: user.userID },
              select: { department: true, assignedOrderScope: true },
            });

      const isCourier = emp && this.isShippingDepartment(emp.department);
      if (isCourier) {
        const hasMyShipment = (order.shipments || []).some(
          (s: any) => s.carrierId === user.userID,
        );
        if (hasMyShipment) return;
        throw new ForbiddenException(
          'Bưu tá chỉ được xem và quản lý đơn hàng được phân công cho mình',
        );
      }

      if (order.assignedEmployeeId === user.userID) return;

      if (emp?.department?.includes(DEPARTMENT_KEYWORDS.EXCEPTION)) {
        const assignedInHistory = (order.statusHistory || []).some(
          (h: any) =>
            h.employeeId === user.userID &&
            typeof h.note === 'string' &&
            (h.note.startsWith('[Chuyển Ban Xử lý Sự cố]') ||
              h.note.startsWith('[Sự cố vận đơn]') ||
              h.note.startsWith('[Chỉ định Xử lý Sự cố]')),
        );
        if (assignedInHistory) return;
      }

      throw new ForbiddenException(
        'Bạn chỉ được xem và xử lý đơn hàng được phân công cho mình',
      );
    }

    const vendorIds = new Set(
      (order.details || []).map(
        (item: any) => item.productVariant?.productColor?.product?.vendorId,
      ),
    );
    if (user.role !== 'vendor' || !vendorIds.has(user.userID)) {
      throw new ForbiddenException('Bạn không có quyền xem đơn hàng này');
    }
  }

  private emitOrder(
    order: {
      id: string;
      orderCode: string;
      clientId: string;
      status: OrderStatus;
      details: Array<{
        productVariant: {
          productColor: { product: { id: string; vendorId: string | null } };
        };
      }>;
    },
    event: string,
  ) {
    const payload = {
      orderId: order.id,
      orderCode: order.orderCode,
      status: order.status,
    };
    this.realtime.emitToUser(order.clientId, event, payload);
    this.realtime.emitToAdmins(event, payload);
    this.realtime.emitToEmployees(event, payload);
    for (const vendorId of new Set(
      (order.details || []).map(
        (item) => item.productVariant?.productColor?.product?.vendorId,
      ),
    )) {
      if (vendorId) this.realtime.emitToVendor(vendorId, event, payload);
    }
    for (const product of new Map(
      (order.details || [])
        .map((item) => {
          const product = item.productVariant?.productColor?.product;
          return product ? ([product.id, product] as const) : null;
        })
        .filter(
          (
            entry,
          ): entry is readonly [
            string,
            { id: string; vendorId: string | null },
          ] => Boolean(entry),
        ),
    ).values()) {
      if (product.id)
        this.realtime.emitProductUpdated(product.id, product.vendorId);
    }
  }
}
