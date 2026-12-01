import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  ShipmentStatus,
  SurveyResponseStatus,
  SurveyTriggerType,
  VendorOrderStatus,
  VoucherScope,
} from '@prisma/client';

import type { UserInfo } from 'src/common/decorators/user.decorator';
import { PrismaService } from 'src/common/prisma/prisma.service';
import {
  formatPaginatedList,
  normalizePagination,
} from 'src/common/utils/paginaton-util/pagintion-util.service';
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
import { randomBytes } from 'crypto';

export const DEPARTMENT_KEYWORDS = {
  VENDOR_COORDINATION: 'Điều phối',
  SHIPPING: 'Vận chuyển',
  DELIVERY: 'Giao nhận',
  EXCEPTION: 'Sự cố',
} as const;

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
  details: {
    include: {
      productVariant: {
        include: {
          productColor: {
            include: {
              product: {
                include: {
                  vendor: {
                    select: {
                      id: true,
                      fullName: true,
                      storeName: true,
                      phone: true,
                      avatarUrl: true,
                    },
                  },
                },
              },
            },
          },
        },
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
        select: {
          id: true,
          fullName: true,
          storeName: true,
          phone: true,
          avatarUrl: true,
        },
      },
    },
  },
  shipments: {
    include: {
      events: { orderBy: { createdAt: 'asc' as const } },
      carrier: {
        select: {
          id: true,
          fullName: true,
          employeeCode: true,
          phone: true,
          department: true,
        },
      },
    },
  },
  statusHistory: {
    include: {
      admin: { select: { id: true, fullName: true, email: true } },
      employee: {
        select: {
          id: true,
          fullName: true,
          employeeCode: true,
          department: true,
        },
      },
      vendor: { select: { id: true, storeName: true, fullName: true } },
      client: { select: { id: true, fullName: true } },
    },
    orderBy: { createdAt: 'asc' as const },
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
        orderBy: { position: 'asc' as const },
        select: {
          id: true,
          question: true,
          type: true,
          required: true,
          position: true,
          options: {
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
      },
    });

    if (params.eventDescription && db.shipmentEvent) {
      await db.shipmentEvent.create({
        data: {
          shipmentId: shipment.id,
          status: params.status,
          location: params.eventLocation || 'Trung tâm điều phối MIVA Hub',
          description: params.eventDescription,
          actorRole: params.actorRole || 'system',
          ...(params.actorId ? { actorId: params.actorId } : {}),
        },
      });
    }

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
          include: {
            productVariant: {
              include: { productColor: { include: { product: true } } },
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
        select: { code: true, scope: true, vendorId: true },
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

      for (const [vendorId] of vendorGroups) {
        let codes = dto.voucherSelections
          ? codesByVendor.get(vendorId) || []
          : vouchers
              .filter(
                (voucher) =>
                  voucher.scope === VoucherScope.platform ||
                  voucher.vendorId === vendorId,
              )
              .map((voucher) => voucher.code);

        if (dto.voucherSelections && platformCodesFromDto.length) {
          for (const pCode of platformCodesFromDto) {
            if (
              !codes.includes(pCode) &&
              !codes.some((c) =>
                vouchers.some(
                  (v) => v.code === c && v.scope === VoucherScope.platform,
                ),
              ) &&
              ![...codesByVendor.values()].some((cList) => cList.includes(pCode))
            ) {
              codes = [...codes, pCode];
            }
          }
        }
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
    return { targetItems, vendorGroups, codesByVendor };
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
    let result:
      { orders: any[]; order: any; surveyNotifications: any[] } | undefined;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        result = await this.prisma.extendedTransaction(
          async (tx) => {
            const { targetItems, vendorGroups, codesByVendor } =
              await this.prepareCheckout(tx, clientId, dto);

            const createdOrders: any[] = [];
            const allSurveyNotifications: any[] = [];
            const yearMonth = getYearMonth();
            // 1 đơn hàng lớn (nhiều đơn hàng nhỏ cùng lượt đặt) chỉ giao cho 1 điều phối viên duy nhất;
            // nhân viên giao hàng (bưu tá) được phân công riêng cho từng đơn hàng nhỏ.
            const sharedHandlingEmp = await this.findBestHandlingEmployee(tx);
            const assignedShipperIdsInBatch: string[] = [];
            const assignedShipperLoadInBatch = new Map<string, number>();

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

              // Decrement variant stock & create OrderDetail records
              for (const item of calculated.items) {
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

                await tx.orderDetail.create({
                  data: {
                    orderId: order.id,
                    productVariantId: item.productVariantId,
                    quantity: item.quantity,
                    price: item.variant.price,
                    productName: item.variant.productColor.product.name,
                    colorName: item.variant.productColor.color,
                    sizeName: item.variant.size,
                    imageUrl: item.variant.productColor.imageUrls[0],
                  },
                });
              }

              // Immediately create VendorOrder for this vendor
              let vOrder: any = null;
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
                });

                await tx.orderDetail.updateMany({
                  where: { orderId: order.id },
                  data: { vendorOrderId: vOrder.id },
                });
              }

              // [GHI DATABASE - ÁP DỤNG KHUYẾN MÃI CHO HÓA ĐƠN (YÊU CẦU 1 & 3)]:
              // Cập nhật nguyên tử số lượt đã dùng (usedQuantity + 1) trên bảng Voucher
              // và lưu lịch sử áp dụng mã giảm giá vào bảng VoucherDetail gắn với orderId.
              for (const application of calculated.applications) {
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
                  throw new ConflictException('Voucher vừa hết lượt sử dụng');
                }
                await tx.voucherDetail.create({
                  data: {
                    voucherId: application.voucherId,
                    orderId: order.id,
                    eligibleAmount: application.eligibleAmount,
                    discountAmount: application.discountAmount,
                    sequence: application.sequence,
                  },
                });
              }

              // Create Payment for this order
              await tx.payment.create({
                data: {
                  orderId: order.id,
                  method: dto.paymentMethod,
                  amount: calculated.totalAmount,
                },
              });

              // Create OrderStatusHistory record
              await tx.orderStatusHistory.create({
                data: {
                  orderId: order.id,
                  clientId: clientId,
                  toStatus: OrderStatus.pending,
                },
              });

              // 1. Dùng chung 1 Điều phối viên (Bộ phận Điều phối & Liên kết Vendor) cho tất cả đơn hàng nhỏ trong lượt đặt
              const handlingEmp = sharedHandlingEmp;
              // 2. Phân công Bưu tá (Phòng Vận chuyển & Giao nhận) riêng cho từng đơn hàng nhỏ
              const shipperEmp = await this.findBestShipperEmployee(
                tx,
                handlingEmp?.id,
                assignedShipperIdsInBatch,
                assignedShipperLoadInBatch,
              );
              if (shipperEmp) {
                assignedShipperIdsInBatch.push(shipperEmp.id);
                assignedShipperLoadInBatch.set(
                  shipperEmp.id,
                  (assignedShipperLoadInBatch.get(shipperEmp.id) || 0) + 1,
                );
              }

              // Kiện hàng khởi tạo và tự động phân công bưu tá Phòng Vận chuyển & Giao nhận
              await this.createShipmentWithInitialEvent(tx, {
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
              });

              if (handlingEmp) {
                await tx.orderStatusHistory.create({
                  data: {
                    orderId: order.id,
                    employeeId: handlingEmp.id,
                    fromStatus: OrderStatus.pending,
                    toStatus: OrderStatus.pending,
                    note: `[Phân công tiếp nhận] Chuyên viên [${handlingEmp.fullName} / ${handlingEmp.employeeCode}] (${handlingEmp.department}) tiếp nhận đơn hàng để đối soát, xác nhận và chuyển giao cho Vendor`,
                  },
                });
              }

              if (shipperEmp) {
                await tx.orderStatusHistory.create({
                  data: {
                    orderId: order.id,
                    employeeId: shipperEmp.id,
                    fromStatus: OrderStatus.pending,
                    toStatus: OrderStatus.pending,
                    note: `[Tự động phân công] Bưu tá [${shipperEmp.fullName} / ${shipperEmp.employeeCode}] (Phòng Vận chuyển & Giao nhận) phụ trách giao nhận đơn hàng`,
                  },
                });
              }

              // Deliver survey notifications if applicable
              const surveyNotifications =
                await this.surveysService.deliverForOrder(
                  tx,
                  order.id,
                  SurveyTriggerType.after_checkout,
                );
              allSurveyNotifications.push(...surveyNotifications);

              const createdOrder = await tx.order.findUniqueOrThrow({
                where: { id: order.id },
                include: orderInclude,
              });

              const surveyPrompts = await tx.surveyResponse.findMany({
                where: {
                  orderId: order.id,
                  clientId,
                  status: SurveyResponseStatus.pending,
                },
                select: surveyPromptSelect,
                orderBy: { createdAt: 'asc' },
              });

              createdOrders.push({ ...createdOrder, surveyPrompts });
            }

            // Delete only the checked out cart items
            if (dto.expectedTotalAmount !== undefined) {
              const actualTotal = createdOrders.reduce(
                (sum, order) => sum.plus(order.totalAmount),
                new Prisma.Decimal(0),
              );
              if (!actualTotal.equals(dto.expectedTotalAmount))
                throw new ConflictException(
                  'Giá hoặc voucher vừa thay đổi. Vui lòng kiểm tra tổng tiền và xác nhận lại.',
                );
            }
            const checkedOutItemIds = targetItems.map((i) => i.id);
            await tx.cartItem.deleteMany({
              where: {
                id: { in: checkedOutItemIds },
              },
            });

            return {
              orders: createdOrders,
              order: createdOrders[0],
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

    for (const o of result.orders) {
      this.emitOrder(o, 'order:created');
    }
    if (
      dto.voucherCodes?.length ||
      dto.voucherSelections?.some((selection) => selection.codes.length)
    ) {
      this.realtime.emitToCatalog('voucher:updated', {});
    }
    this.surveysService.emitNotifications(result.surveyNotifications);

    return {
      ...result.order,
      orders: result.orders,
      orderIds: result.orders.map((o) => o.id),
      totalOrders: result.orders.length,
    };
  }

  listMine(clientId: string) {
    return this.prisma.extended.order.findMany({
      where: { clientId },
      include: orderInclude,
      orderBy: { createdAt: 'desc' },
    });
  }

  async listForVendor(vendorId: string) {
    const orders = await this.prisma.extended.order.findMany({
      where: {
        details: {
          some: { productVariant: { productColor: { product: { vendorId } } } },
        },
      },
      include: orderInclude,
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
    const sortDir: 'asc' | 'desc' = sortOrder === 'desc' ? 'desc' : 'asc';
    const shouldGroupByBatch =
      groupByBatch === true || groupByBatch === 'true';
    const { page, itemPerPage, skip } = normalizePagination({
      page: query.page,
      itemPerPage: query.itemPerPage,
    });
    const baseWhere: Prisma.OrderWhereInput = {};
    let isCourierUser = false;

    // Nếu người dùng là nhân viên (employee), hiển thị đơn hàng theo đúng phân công và ban nghiệp vụ
    if (user?.role === 'employee') {
      const emp = await this.prisma.extended.employee.findUnique({
        where: { id: user.userID },
        select: { id: true, department: true, assignedOrderScope: true },
      });

      if (emp) {
        const isManager = emp.assignedOrderScope === 'all_orders';
        const isVendorLink = emp.department.includes(
          DEPARTMENT_KEYWORDS.VENDOR_COORDINATION,
        );
        const isShipping = this.isShippingDepartment(emp.department);
        const isExceptions = emp.department.includes(
          DEPARTMENT_KEYWORDS.EXCEPTION,
        );

        if (isManager) {
          if (isVendorLink) {
            baseWhere.OR = [
              {
                status: {
                  in: [
                    OrderStatus.pending,
                    OrderStatus.confirmed,
                    OrderStatus.processing,
                  ],
                },
              },
              { statusHistory: { some: { employeeId: emp.id } } },
            ];
          } else if (isShipping) {
            baseWhere.OR = [
              { shipments: { some: {} } },
              {
                status: {
                  in: [
                    OrderStatus.processing,
                    OrderStatus.shipping,
                    OrderStatus.completed,
                  ],
                },
              },
              { statusHistory: { some: { employeeId: emp.id } } },
            ];
          } else if (isExceptions) {
            baseWhere.OR = [
              { status: OrderStatus.cancelled },
              {
                shipments: {
                  some: {
                    status: {
                      in: [ShipmentStatus.failed, ShipmentStatus.returned],
                    },
                  },
                },
              },
              { statusHistory: { some: { employeeId: emp.id } } },
            ];
          }
        } else if (isShipping) {
          // [QUY TẮC BƯU TÁ]: Bưu tá CHỈ quản lý và xem các đơn hàng nhỏ được phân công giao cho chính mình (carrierId)
          isCourierUser = true;
          baseWhere.shipments = {
            some: {
              carrierId: emp.id,
            },
          };
        } else {
          // [QUY TẮC PHÂN QUYỀN]: Điều phối viên / xử lý sự cố CHỈ NHÌN THẤY đơn hàng được phân công cho mình
          baseWhere.OR = [
            { shipments: { some: { carrierId: emp.id } } },
            { statusHistory: { some: { employeeId: emp.id } } },
          ];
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

    // [TỐI ƯU TRUY VẤN DATABASE - YÊU CẦU 3 & 5]:
    // Thay vì chạy 7 câu lệnh COUNT() rời rạc, sử dụng 1 câu lệnh SQL GROUP BY status duy nhất
    // để tổng hợp số lượng hóa đơn theo từng trạng thái trên toàn bộ CSDL.
    const countsByStatus: Record<string, number> = {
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
        countsByStatus[row.status] = c;
        countsByStatus.all += c;
      }
    } else {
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
      countsByStatus.all = countAll;
      countsByStatus.pending = countPending;
      countsByStatus.confirmed = countConfirmed;
      countsByStatus.processing = countProcessing;
      countsByStatus.shipping = countShipping;
      countsByStatus.completed = countCompleted;
      countsByStatus.cancelled = countCancelled;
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
                OR: [
                  { productName: { contains: q, mode: 'insensitive' } },
                  {
                    productVariant: {
                      productColor: {
                        product: {
                          name: { contains: q, mode: 'insensitive' },
                        },
                      },
                    },
                  },
                ],
              },
            },
          },
        ],
      });
    }

    if (employeeId && employeeId !== 'all') {
      const targetEmp =
        typeof this.prisma.extended.employee?.findUnique === 'function'
          ? await this.prisma.extended.employee.findUnique({
              where: { id: employeeId },
              select: { id: true, department: true, assignedOrderScope: true },
            })
          : null;

      const isTargetCourier =
        targetEmp &&
        targetEmp.assignedOrderScope !== 'all_orders' &&
        this.isShippingDepartment(targetEmp.department);

      if (isTargetCourier) {
        whereConditions.push({
          shipments: { some: { carrierId: employeeId } },
        });
      } else {
        whereConditions.push({
          OR: [
            { shipments: { some: { carrierId: employeeId } } },
            { statusHistory: { some: { employeeId } } },
          ],
        });
      }
    }

    const where: Prisma.OrderWhereInput =
      whereConditions.length === 1
        ? whereConditions[0]
        : { AND: whereConditions };

    // [ĐỌC DATABASE - DANH SÁCH HÓA ĐƠN & CHI TIẾT HÓA ĐƠN (YÊU CẦU 2 & 3)]:
    // Đếm tổng số hóa đơn thỏa điều kiện lọc và đọc danh sách hóa đơn phân trang kèm chi tiết (orderInclude).
    const totalItems = await this.prisma.extended.order.count({ where });

    if (shouldGroupByBatch) {
      const headers = await this.prisma.extended.order.findMany({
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
      });

      const batches = this.groupOrdersByBatchHeaders(headers);
      const pageBatches = batches.slice(skip, skip + itemPerPage);
      const targetOrderIds = pageBatches.flatMap((b) => b.orderIds);

      const rawList = targetOrderIds.length
        ? await this.prisma.extended.order.findMany({
            where: { id: { in: targetOrderIds } },
            include: orderInclude,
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

    const rawList = await this.prisma.extended.order.findMany({
      where,
      include: orderInclude,
      orderBy: [{ createdAt: sortDir }, { id: sortDir }],
      skip,
      take: itemPerPage,
    });

    const list =
      isCourierUser && user?.userID
        ? rawList.map((o) => this.sanitizeOrderForCourier(o, user.userID))
        : rawList;

    // Danh sách chỉ đọc dữ liệu. Việc phân công nhân sự được thực hiện khi tạo đơn, đổi trạng thái
    // hoặc qua POST /orders/admin/auto-assign-all, không thực hiện trong thao tác GET.
    return {
      ...formatPaginatedList(list, totalItems, { page, itemPerPage }),
      countsByStatus,
    };
  }

  async getById(id: string, user: UserInfo) {
    let order = await this.prisma.extended.order.findUnique({
      where: { id },
      include: orderInclude,
    });
    if (!order) throw new NotFoundException('Đơn hàng không tồn tại');

    await this.assertCanView(order, user);

    // Tự động phân công bưu tá nếu chưa có (chỉ sau khi xác thực quyền xem)
    if (!order.shipments?.some((s) => Boolean(s.carrierId))) {
      try {
        const shipper = await this.findBestShipperEmployee();
        if (shipper) {
          if (order.shipments && order.shipments.length > 0) {
            await this.prisma.extended.shipment.updateMany({
              where: { orderId: order.id, carrierId: null },
              data: {
                carrierId: shipper.id,
                carrierType: 'employee',
                status: ShipmentStatus.assigned,
                notes: `[Tự động phân công] Bưu tá [${shipper.fullName} / ${shipper.employeeCode}] (Phòng Vận chuyển & Giao nhận) phụ trách giao kiện`,
                updatedAt: new Date(),
              },
            });
          } else {
            await this.createShipmentWithInitialEvent(
              this.prisma.extended as unknown as Prisma.TransactionClient,
              {
                orderId: order.id,
                carrierId: shipper.id,
                status: ShipmentStatus.assigned,
                shippingAddress: order.shippingAddress,
                receiverName: order.receiverName,
                receiverPhone: order.receiverPhone,
                notes: `[Tự động phân công] Bưu tá [${shipper.fullName} / ${shipper.employeeCode}] (Phòng Vận chuyển & Giao nhận) phụ trách giao nhận`,
              },
            );
          }

          await this.prisma.extended.orderStatusHistory.create({
            data: {
              orderId: order.id,
              employeeId: shipper.id,
              fromStatus: order.status,
              toStatus: order.status,
              note: `[Tự động phân công] Bưu tá [${shipper.fullName} / ${shipper.employeeCode}] (Phòng Vận chuyển & Giao nhận) phụ trách giao nhận đơn`,
            },
          });

          order = await this.prisma.extended.order.findUniqueOrThrow({
            where: { id },
            include: orderInclude,
          });
        }
      } catch {
        // ignore
      }
    }

    if (user.role === 'vendor') {
      return this.sanitizeOrderForVendor(order, user.userID);
    }
    if (user.role === 'employee') {
      const emp = await this.prisma.extended.employee.findUnique({
        where: { id: user.userID },
        select: { department: true, assignedOrderScope: true },
      });
      if (
        emp &&
        emp.assignedOrderScope !== 'all_orders' &&
        this.isShippingDepartment(emp.department)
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
      totalAmount: vendorSubtotal,
      ...(order.vendorOrders !== undefined && {
        vendorOrders: myVendorOrder ? [myVendorOrder] : [],
      }),
      ...(shipments !== undefined && { shipments }),
      vendorOrder: myVendorOrder || null,
    };
  }

  async updateStatus(id: string, dto: UpdateOrderStatusDto, user: UserInfo) {
    const current = await this.getById(id, user);

    let cachedEmp: {
      department: string | null;
      permissions: Prisma.JsonValue | null;
      assignedOrderScope: string;
    } | null = null;
    if (user.role === 'employee') {
      cachedEmp = await this.prisma.extended.employee.findUnique({
        where: { id: user.userID },
        select: { department: true, permissions: true, assignedOrderScope: true },
      });
      const isManager = cachedEmp?.assignedOrderScope === 'all_orders';
      const isCourier =
        cachedEmp && !isManager && this.isShippingDepartment(cachedEmp.department);
      const isAssigned = isCourier
        ? (current.shipments || []).some(
            (s: any) => s.carrierId === user.userID,
          )
        : (current.shipments || []).some(
            (s: any) => s.carrierId === user.userID,
          ) ||
          (current.statusHistory || []).some(
            (h: any) => h.employeeId === user.userID,
          );
      if (!isManager && !isAssigned) {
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
      const perms = (emp?.permissions as any) || {};

      if (dto.status === OrderStatus.confirmed) {
        const canConfirm =
          emp?.department?.includes(DEPARTMENT_KEYWORDS.VENDOR_COORDINATION) ||
          perms.orders?.canConfirmOrder ||
          perms.orders?.canTransferToVendor;
        if (!canConfirm) {
          throw new ForbiddenException(
            'Chỉ nhân viên thuộc Bộ phận Điều phối & Liên kết Vendor mới có quyền xác nhận và chuyển đơn cho Vendor',
          );
        }
      } else if (dto.status === OrderStatus.cancelled) {
        const canCancel =
          emp?.department?.includes(DEPARTMENT_KEYWORDS.EXCEPTION) ||
          perms.orders?.canHandleExceptions ||
          perms.orders?.canRejectUnconfirmed;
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
        await tx.payment.update({
          where: { orderId: id },
          data: {
            status:
              current.payment?.status === PaymentStatus.paid
                ? PaymentStatus.refunded
                : PaymentStatus.cancelled,
          },
        });

        await tx.vendorOrder.updateMany({
          where: { orderId: id, status: { not: 'delivered' } },
          data: { status: 'cancelled' },
        });

        await tx.shipment.updateMany({
          where: { orderId: id, status: { not: ShipmentStatus.delivered } },
          data: {
            status: ShipmentStatus.returned,
            failedReason: dto.note || 'Đơn hàng bị hủy, hoàn hàng về kho',
            notes: dto.note
              ? `Hủy đơn: ${dto.note}`
              : 'Đơn hàng bị hủy, hoàn hàng về kho',
          },
        });
        if (current.shipments.length)
          await tx.shipmentEvent.createMany({
            data: current.shipments
              .filter(
                (shipment) =>
                  ![ShipmentStatus.returned, ShipmentStatus.delivered].includes(
                    shipment.status as any,
                  ),
              )
              .map((shipment) => ({
                shipmentId: shipment.id,
                status: ShipmentStatus.returned,
                actorRole: user.role,
                actorId: user.userID,
                description: dto.note || 'Đơn hàng bị hủy, hoàn hàng về kho',
              })),
          });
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

          for (const d of vendorDetails) {
            await tx.orderDetail.update({
              where: { id: d.id },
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

        // Tạo thông báo thực tế cho Vendor và Admin khi nhân viên xử lý / báo cáo sự cố
        const employee = await tx.employee.findUnique({
          where: { id: user.userID },
          select: { id: true, fullName: true, employeeCode: true },
        });
        const empName = employee
          ? `${employee.fullName} (${employee.employeeCode || 'NV'})`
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
          const adminTitle =
            dto.title || `[Báo cáo sự cố] Đơn hàng #${orderCodeStr}`;
          for (const adm of admins) {
            await tx.notification.create({
              data: {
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
              },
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
          const vendorTitle =
            dto.title || `[Thông báo sự cố đơn hàng] #${orderCodeStr}`;
          for (const vId of vendorIds) {
            await tx.notification.create({
              data: {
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
              },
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

    for (const h of statusHistory || []) {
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
    const history = [...(order.statusHistory || [])].reverse();
    const found = history.find(
      (h) =>
        h.employee &&
        (h.employee.department?.toLowerCase().includes('điều phối') ||
          h.employee.department?.toLowerCase().includes('vendor')),
    );
    return found?.employee?.id || found?.employeeId || null;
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

    const updated = await this.prisma.extendedTransaction(async (tx) => {
      await tx.orderStatusHistory.create({
        data: {
          orderId: current.id,
          clientId: user.userID,
          fromStatus: current.status,
          toStatus: current.status,
          note: `[YÊU CẦU HỦY & HOÀN TIỀN] ${reason?.trim() || 'Khách hàng yêu cầu hủy đơn đã thanh toán trước'}`,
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
    }

    return {
      requested: true,
      type: 'cancel_refund',
      message:
        'Đã gửi yêu cầu hủy đơn & hoàn tiền tới nhân viên điều phối phụ trách.',
      order: updated,
    };
  }

  async requestRefund(
    id: string,
    reason: string | undefined,
    user: UserInfo,
  ) {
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

    const updated = await this.prisma.extendedTransaction(async (tx) => {
      await tx.orderStatusHistory.create({
        data: {
          orderId: id,
          clientId: user.userID,
          fromStatus: OrderStatus.completed,
          toStatus: OrderStatus.completed,
          note: `[YÊU CẦU HOÀN TIỀN] ${reason?.trim() || 'Khách hàng yêu cầu hoàn tiền sau khi nhận hàng'}`,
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
    }

    return {
      requested: true,
      type: 'refund',
      message:
        'Đã gửi yêu cầu hoàn tiền tới nhân viên điều phối phụ trách.',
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
      const perms = (emp?.permissions as any) || {};
      const isCoordinator =
        emp?.department?.includes(DEPARTMENT_KEYWORDS.VENDOR_COORDINATION) ||
        perms.orders?.canConfirmOrder ||
        perms.orders?.canTransferToVendor;
      if (!isCoordinator) {
        throw new ForbiddenException(
          'Chỉ nhân viên thuộc Bộ phận Điều phối & Liên kết Vendor mới có quyền duyệt yêu cầu hoàn tiền / hủy đơn',
        );
      }
    }

    const current = await this.prisma.extended.order.findUnique({
      where: { id },
      include: orderInclude,
    });
    if (!current) {
      throw new NotFoundException('Đơn hàng không tồn tại');
    }

    const req = this.extractCancelRefundRequest(current.statusHistory);
    if (!req || req.status !== 'pending') {
      throw new BadRequestException(
        'Đơn hàng không có yêu cầu hủy / hoàn tiền nào đang chờ duyệt',
      );
    }

    const actorData: { adminId?: string; employeeId?: string } =
      user.role === 'admin'
        ? { adminId: user.userID }
        : { employeeId: user.userID };

    const updated = await this.prisma.extendedTransaction(async (tx) => {
      if (dto.action === 'approve') {
        if (
          req.type === 'cancel_refund' &&
          (current.status === OrderStatus.pending ||
            current.status === OrderStatus.confirmed ||
            current.status === OrderStatus.processing)
        ) {
          await tx.order.update({
            where: { id },
            data: { status: OrderStatus.cancelled, cancelledAt: new Date() },
          });

          const cancelledParcels = new Set(
            current.vendorOrders
              .filter((parcel) => parcel.status === VendorOrderStatus.cancelled)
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

          if (current.payment) {
            await tx.payment.update({
              where: { orderId: id },
              data: { status: PaymentStatus.refunded },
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
              notes: dto.note || 'Điều phối viên chấp thuận hủy đơn & hoàn tiền',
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
        } else {
          if (current.payment) {
            await tx.payment.update({
              where: { orderId: id },
              data: { status: PaymentStatus.refunded },
            });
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
    });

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
    const client = tx || (this.prisma.extended as unknown as Prisma.TransactionClient);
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
    const client = tx || (this.prisma.extended as unknown as Prisma.TransactionClient);
    const candidates = await client.employee.findMany({
      where: {
        status: 'active',
        deletedAt: null,
        OR: [
          {
            department: {
              contains: DEPARTMENT_KEYWORDS.SHIPPING,
              mode: 'insensitive',
            },
          },
          {
            department: {
              contains: DEPARTMENT_KEYWORDS.DELIVERY,
              mode: 'insensitive',
            },
          },
        ],
        ...(excludeEmployeeId ? { id: { not: excludeEmployeeId } } : {}),
      },
      select: {
        id: true,
        fullName: true,
        employeeCode: true,
        department: true,
        phone: true,
        assignedOrderScope: true,
        assignedShipments: {
          where: {
            status: {
              in: [
                ShipmentStatus.assigned,
                ShipmentStatus.picking_up,
                ShipmentStatus.in_transit,
                ShipmentStatus.out_for_delivery,
              ],
            },
          },
          select: { id: true },
        },
      },
    });

    if (!candidates.length) return null;
    const scopedCouriers = candidates.filter(
      (c) => c.assignedOrderScope !== 'all_orders',
    );
    const rolePool = scopedCouriers.length > 0 ? scopedCouriers : candidates;
    const unpickedInBatch = preferExcludeIds?.length
      ? rolePool.filter((c) => !preferExcludeIds.includes(c.id))
      : rolePool;
    const pool = unpickedInBatch.length > 0 ? unpickedInBatch : rolePool;

    const getLoad = (c: (typeof pool)[number]) =>
      (c.assignedShipments?.length || 0) + (extraLoadMap?.get(c.id) || 0);

    const sorted = [...pool].sort((a, b) => getLoad(a) - getLoad(b));
    const minLoad = getLoad(sorted[0]);
    const leastBusy = sorted.filter((c) => getLoad(c) === minLoad);
    return leastBusy[Math.floor(Math.random() * leastBusy.length)];
  }

  private isShippingDepartment(department?: string | null): boolean {
    if (!department) return false;
    return (
      department.includes(DEPARTMENT_KEYWORDS.SHIPPING) ||
      department.includes(DEPARTMENT_KEYWORDS.DELIVERY)
    );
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
            (d: any) => !d.vendorOrderId || myVendorOrderIds.has(d.vendorOrderId),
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
    const order = await this.prisma.extended.order.findUnique({
      where: { id },
      include: { shipments: true, vendorOrders: true },
    });
    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng');
    }
    if (
      order.status === OrderStatus.completed ||
      order.status === OrderStatus.cancelled
    ) {
      throw new BadRequestException('Không thể phân công đơn hàng đã kết thúc');
    }

    const employee = await this.prisma.extended.employee.findUnique({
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
    });
    if (!employee) {
      throw new NotFoundException('Không tìm thấy nhân viên được chỉ định');
    }
    if (employee.status !== 'active' || employee.deletedAt) {
      throw new BadRequestException(
        'Nhân viên được chỉ định không còn hoạt động',
      );
    }

    const dept = (employee.department || '').toLowerCase();
    const isShipper = dept.includes('vận chuyển') || dept.includes('giao nhận');
    const isHandling = dept.includes('điều phối') || dept.includes('vendor');
    const isException = dept.includes('sự cố') || dept.includes('ngoại lệ');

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
      const siblingIds = targetOrders.map((t) => t.id).filter((sid) => sid !== id);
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
    // 1. Find all shipments without carrier assigned
    const unassignedShipments = await this.prisma.extended.shipment.findMany({
      where: {
        carrierId: null,
        order: {
          status: { notIn: [OrderStatus.completed, OrderStatus.cancelled] },
        },
      },
      include: { order: true },
    });

    let count = 0;
    for (const shipment of unassignedShipments) {
      const bestEmp = await this.findBestShipperEmployee();
      if (!bestEmp) break;

      await this.prisma.extendedTransaction(async (tx) => {
        await tx.shipment.update({
          where: { id: shipment.id },
          data: {
            carrierId: bestEmp.id,
            carrierType: 'employee',
            status: ShipmentStatus.assigned,
            notes: `Hệ thống tự động phân công cho ${bestEmp.fullName} (${bestEmp.employeeCode}) - Phòng Vận chuyển & Giao nhận`,
          },
        });

        await tx.shipmentEvent.create({
          data: {
            shipmentId: shipment.id,
            status: ShipmentStatus.assigned,
            location: 'Trung tâm phân phối MIVA Hub',
            description: `Hệ thống tự động phân công kiện hàng cho nhân sự ${bestEmp.fullName} (${bestEmp.employeeCode}) (Phòng Vận chuyển & Giao nhận)`,
            actorRole: user.role,
            actorId: user.userID,
          },
        });

        await tx.orderStatusHistory.create({
          data: {
            orderId: shipment.orderId,
            employeeId: bestEmp.id,
            fromStatus: shipment.order.status,
            toStatus: shipment.order.status,
            note: `[Tự động phân công] Hệ thống phân công bưu tá [${bestEmp.fullName} / ${bestEmp.employeeCode}] (Phòng Vận chuyển & Giao nhận) phụ trách kiện ${shipment.trackingNumber}`,
          },
        });
      });
      const payload = {
        shipmentId: shipment.id,
        orderId: shipment.orderId,
        status: ShipmentStatus.assigned,
      };
      this.realtime.emitToAdmins('shipment:updated', payload);
      this.realtime.emitToEmployees('shipment:updated', payload);
      this.realtime.emitToUser(bestEmp.id, 'shipment:updated', payload);
      count++;
    }

    // 2. Also check active orders without any shipments
    const ordersWithoutShipment = await this.prisma.extended.order.findMany({
      where: {
        shipments: { none: {} },
        status: { notIn: [OrderStatus.completed, OrderStatus.cancelled] },
      },
    });

    for (const order of ordersWithoutShipment) {
      const bestEmp = await this.findBestShipperEmployee();
      if (!bestEmp) break;

      await this.prisma.extendedTransaction(async (tx) => {
        await this.createShipmentWithInitialEvent(tx, {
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
        });

        await tx.orderStatusHistory.create({
          data: {
            orderId: order.id,
            employeeId: bestEmp.id,
            fromStatus: order.status,
            toStatus: order.status,
            note: `[Tự động phân công] Hệ thống phân công bưu tá [${bestEmp.fullName} / ${bestEmp.employeeCode}] (Phòng Vận chuyển & Giao nhận) phụ trách giao nhận đơn hàng`,
          },
        });
      });
      count++;
    }

    return {
      success: true,
      message: `Đã tự động phân công bưu tá thành công cho ${count} đơn / kiện hàng`,
      assignedCount: count,
    };
  }

  private async assertCanView(order: any, user: UserInfo) {
    if (user.role === 'admin' || order.clientId === user.userID) return;

    if (user.role === 'employee') {
      const emp = await this.prisma.extended.employee.findUnique({
        where: { id: user.userID },
        select: { department: true, assignedOrderScope: true },
      });

      if (emp?.assignedOrderScope === 'all_orders') return;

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

      const isAssigned =
        (order.shipments || []).some((s: any) => s.carrierId === user.userID) ||
        (order.statusHistory || []).some(
          (h: any) => h.employeeId === user.userID,
        );
      if (isAssigned) return;

      throw new ForbiddenException(
        'Bạn không được phân công phụ trách đơn hàng này',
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
        .filter((entry): entry is readonly [string, { id: string; vendorId: string | null }] => Boolean(entry)),
    ).values()) {
      if (product.id)
        this.realtime.emitProductUpdated(product.id, product.vendorId);
    }
  }
}
