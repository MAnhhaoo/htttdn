import { BadRequestException, ConflictException, ForbiddenException } from '../../errors/http.error';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  ShipmentStatus,
  VendorOrderStatus,
  VoucherScope,
} from '@prisma/client';
import { OrdersService } from './orders.service';
import { ShippingService } from '../shipping/shipping.service';

describe('Orders & Shipping Audit Regression Suite (P0-P3 Fixes)', () => {
  const coordinatorA = '11111111-1111-4111-8111-111111111111';
  const coordinatorB = '22222222-2222-4222-8222-222222222222';
  const exceptionSpec = '33333333-3333-4333-8333-333333333333';
  const courierUser = {
    userID: '44444444-4444-4444-8444-444444444444',
    role: 'employee',
    fullName: 'Bưu tá MIVA',
  } as any;

  it('transfers assignedEmployeeId to Exception Specialist on incident so they do not hit 403', async () => {
    const orderId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    let storedAssignedEmployeeId = coordinatorA;

    const currentOrder = () => ({
      id: orderId,
      orderCode: 'ORD-INC-01',
      clientId: 'client-1',
      status: OrderStatus.confirmed,
      assignedEmployeeId: storedAssignedEmployeeId,
      shippingAddress: '123 Lê Lợi',
      receiverName: 'Khách A',
      receiverPhone: '0901234567',
      details: [],
      shipments: [],
      voucherDetails: [],
      payment: { status: PaymentStatus.pending, method: PaymentMethod.cod },
      statusHistory: [],
    });

    const tx = {
      order: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn().mockImplementation(({ data }) => {
          if (data.assignedEmployeeId) {
            storedAssignedEmployeeId = data.assignedEmployeeId;
          }
          return currentOrder();
        }),
        findUniqueOrThrow: jest.fn().mockImplementation(() => currentOrder()),
      },
      orderStatusHistory: { create: jest.fn().mockResolvedValue({}) },
      shipment: { create: jest.fn().mockResolvedValue({ id: 'ship-inc-01' }) },
      shipmentEvent: { create: jest.fn().mockResolvedValue({}) },
      admin: { findMany: jest.fn().mockResolvedValue([]) },
      notification: { createMany: jest.fn().mockResolvedValue({ count: 0 }) },
      employee: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: exceptionSpec,
            fullName: 'Chuyên viên Sự Cố',
            employeeCode: 'EMP018',
            department: 'Bộ phận Xử lý Sự cố & Ngoại lệ Đơn',
            _count: { orderHistories: 0 },
          },
        ]),
      },
    };

    const prisma = {
      order: {
        findUnique: jest.fn().mockImplementation(() => currentOrder()),
      },
      employee: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.id === coordinatorA) {
            return {
              id: coordinatorA,
              fullName: 'Điều phối A',
              employeeCode: 'EMP001',
              department: 'Bộ phận Điều phối & Liên kết Vendor',
              permissions: {},
              assignedOrderScope: 'assigned_orders',
            };
          }
          return {
            id: exceptionSpec,
            fullName: 'Chuyên viên Sự Cố',
            employeeCode: 'EMP018',
            department: 'Bộ phận Xử lý Sự cố & Ngoại lệ Đơn',
            permissions: {},
            assignedOrderScope: 'assigned_orders',
          };
        }),
      },
      extendedTransaction: jest.fn((fn) => fn(tx)),
    };
    Object.assign(prisma, { extended: prisma });

    const realtime = {
      emitToUser: jest.fn(),
      emitToAdmins: jest.fn(),
      emitToEmployees: jest.fn(),
      emitToVendor: jest.fn(),
      emitProductUpdated: jest.fn(),
    };
    const notifications = {
      notifyOrderUpdates: jest.fn().mockResolvedValue(undefined),
    };

    const service = new OrdersService(
      prisma as any,
      {} as any,
      realtime as any,
      { emitNotifications: jest.fn() } as any,
      notifications as any,
    );

    await service.updateStatus(
      orderId,
      {
        status: OrderStatus.processing,
        note: 'Báo cáo sự cố kho thiếu hàng',
      },
      { userID: coordinatorA, role: 'employee' } as any,
    );

    expect(storedAssignedEmployeeId).toBe(exceptionSpec);

    // Exception specialist can now view the order without 403 Forbidden
    const viewed = await service.getById(orderId, {
      userID: exceptionSpec,
      role: 'employee',
    } as any);
    expect(viewed.assignedEmployeeId).toBe(exceptionSpec);
  });

  it('allows Courier to mark shipment as returned without 403 Forbidden', async () => {
    const orderId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const shipmentId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

    const ordersMock = {
      updateStatus: jest
        .fn()
        .mockResolvedValue({ id: orderId, status: OrderStatus.cancelled }),
    };
    const shipmentRecord = {
      id: shipmentId,
      orderId,
      trackingNumber: 'TRK-001',
      carrierId: courierUser.userID,
      status: ShipmentStatus.failed,
      order: {
        id: orderId,
        orderCode: 'ORD-RET-01',
        clientId: 'client-1',
        vendorId: 'v-1',
        status: OrderStatus.shipping,
        fulfillmentStatus: VendorOrderStatus.shipping,
        payment: { method: PaymentMethod.cod, status: PaymentStatus.pending },
      },
      carrier: {
        id: courierUser.userID,
        fullName: 'Bưu tá MIVA',
        employeeCode: 'EMP012',
      },
    };

    const prisma = {
      shipment: {
        findUnique: jest.fn().mockResolvedValue(shipmentRecord),
        count: jest.fn().mockResolvedValue(0),
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          ...shipmentRecord,
          status: ShipmentStatus.returned,
        }),
      },
      order: {
        findUnique: jest.fn().mockResolvedValue({
          clientId: 'client-1',
          vendorId: 'v-1',
        }),
      },
      employee: {
        findUnique: jest.fn().mockResolvedValue({
          id: courierUser.userID,
          department: 'Phòng Vận chuyển & Giao nhận',
          assignedOrderScope: 'assigned_orders',
        }),
      },
    };
    Object.assign(prisma, { extended: prisma });

    const realtime = {
      emitToAdmins: jest.fn(),
      emitToEmployees: jest.fn(),
      emitToUser: jest.fn(),
      emitToVendor: jest.fn(),
    };

    const shippingService = new ShippingService(
      prisma as any,
      realtime as any,
      ordersMock as any,
      undefined,
    );

    const res = await shippingService.updateShipmentStatus(
      shipmentId,
      {
        status: ShipmentStatus.returned,
        failedReason: 'Khách từ chối nhận',
      },
      courierUser,
    );

    expect(res.status).toBe(ShipmentStatus.returned);
    expect(ordersMock.updateStatus).toHaveBeenCalledWith(
      orderId,
      expect.objectContaining({ status: OrderStatus.cancelled }),
      courierUser,
      { allowCourierReturn: true },
    );
  });

  it('guards decideRefundRequest against reverse-sorted statusHistory, shipping fallthrough, wrong coordinator, and double approval', async () => {
    const orderId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

    const makeOrder = (overrides: Record<string, any> = {}) => ({
      id: orderId,
      orderCode: 'ORD-REF-01',
      clientId: 'client-1',
      status: OrderStatus.shipping,
      assignedEmployeeId: coordinatorA,
      details: [],
      shipments: [],
      voucherDetails: [],
      payment: { status: PaymentStatus.paid, method: PaymentMethod.vnpay },
      statusHistory: [
        // Reverse chronological order (newest first, as returned by DESC queries)
        {
          createdAt: new Date('2026-11-30T10:00:00Z'),
          note: '[YÊU CẦU HỦY & HOÀN TIỀN] Đổi ý',
        },
      ],
      ...overrides,
    });

    let currentMockOrder = makeOrder();

    const tx = {
      order: {
        findUnique: jest.fn().mockImplementation(() => currentMockOrder),
        findUniqueOrThrow: jest.fn().mockImplementation(() => currentMockOrder),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      payment: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      orderStatusHistory: { create: jest.fn() },
    };

    const prisma = {
      employee: {
        findUnique: jest.fn().mockImplementation(({ where }) => ({
          id: where.id,
          department: 'Bộ phận Điều phối & Liên kết Vendor',
          permissions: {},
        })),
      },
      extendedTransaction: jest.fn((fn) => fn(tx)),
    };
    Object.assign(prisma, { extended: prisma });

    const service = new OrdersService(
      prisma as any,
      {} as any,
      {
        emitToUser: jest.fn(),
        emitToAdmins: jest.fn(),
        emitToEmployees: jest.fn(),
        emitToVendor: jest.fn(),
        emitProductUpdated: jest.fn(),
      } as any,
      { notifyOrderUpdates: jest.fn() } as any,
    );

    // 1. Coordinator B cannot approve Coordinator A's assigned order
    await expect(
      service.decideRefundRequest(orderId, { action: 'approve' }, {
        userID: coordinatorB,
        role: 'employee',
      } as any),
    ).rejects.toThrow(ForbiddenException);

    // 2. Free-goods fallthrough blocked: cancel_refund cannot be approved once order is in shipping
    await expect(
      service.decideRefundRequest(orderId, { action: 'approve' }, {
        userID: coordinatorA,
        role: 'employee',
      } as any),
    ).rejects.toThrow(BadRequestException);

    // 3. Reverse-sorted history with newer decision does not re-open as pending
    currentMockOrder = makeOrder({
      status: OrderStatus.completed,
      statusHistory: [
        {
          createdAt: new Date('2026-11-30T12:00:00Z'),
          note: '[TỪ CHỐI YÊU CẦU HOÀN TIỀN] Đã qua hạn',
        },
        {
          createdAt: new Date('2026-11-30T10:00:00Z'),
          note: '[YÊU CẦU HOÀN TIỀN] Muốn trả hàng',
        },
      ],
    });
    await expect(
      service.decideRefundRequest(orderId, { action: 'approve' }, {
        userID: coordinatorA,
        role: 'employee',
      } as any),
    ).rejects.toThrow(BadRequestException);

    // 4. Concurrent double-approval throws ConflictException when atomic payment lock returns count=0
    currentMockOrder = makeOrder({
      status: OrderStatus.completed,
      statusHistory: [
        {
          createdAt: new Date('2026-11-30T13:00:00Z'),
          note: '[YÊU CẦU HOÀN TIỀN] Lỗi sản phẩm',
        },
      ],
    });
    await expect(
      service.decideRefundRequest(orderId, { action: 'approve' }, {
        userID: coordinatorA,
        role: 'employee',
      } as any),
    ).rejects.toThrow(ConflictException);
  });

  it('attaches a platform voucher to only the single best-matching vendor in multi-vendor previewCheckout', async () => {
    const tx = {
      cart: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'cart-1',
          items: [
            {
              id: 'ci-1',
              productVariantId: 'pv-1',
              quantity: 1,
              productVariant: {
                price: new Prisma.Decimal(100000),
                productColor: {
                  product: { id: 'p-1', vendorId: 'vendor-small' },
                },
              },
            },
            {
              id: 'ci-2',
              productVariantId: 'pv-2',
              quantity: 2,
              productVariant: {
                price: new Prisma.Decimal(300000),
                productColor: {
                  product: { id: 'p-2', vendorId: 'vendor-large' },
                },
              },
            },
          ],
        }),
      },
      voucher: {
        findMany: jest.fn().mockResolvedValue([
          {
            code: 'MIVA50K',
            scope: VoucherScope.platform,
            vendorId: null,
            details: [],
          },
        ]),
      },
    };

    const vouchersMock = {
      calculate: jest.fn().mockImplementation((codes: string[]) => ({
        subtotalAmount: new Prisma.Decimal(100000),
        discountAmount: new Prisma.Decimal(codes.length ? 50000 : 0),
        totalAmount: new Prisma.Decimal(codes.length ? 50000 : 100000),
        applications: [],
      })),
    };

    const prisma = {
      extendedTransaction: jest.fn((fn) => fn(tx)),
    };
    Object.assign(prisma, { extended: prisma });

    const service = new OrdersService(
      prisma as any,
      vouchersMock as any,
      {} as any,
      {} as any,
    );

    await service.previewCheckout('client-1', {
      voucherCodes: ['MIVA50K'],
    });

    expect(vouchersMock.calculate).toHaveBeenCalledTimes(2);
    expect(vouchersMock.calculate).toHaveBeenNthCalledWith(
      1,
      [],
      'client-1',
      [{ productVariantId: 'pv-1', quantity: 1 }],
      tx,
      expect.any(Map),
    );
    expect(vouchersMock.calculate).toHaveBeenNthCalledWith(
      2,
      ['MIVA50K'],
      'client-1',
      [{ productVariantId: 'pv-2', quantity: 2 }],
      tx,
      expect.any(Map),
    );
  });

  it('groups sub-orders deterministically by explicit batchCode without merging distinct rapid checkouts', async () => {
    const t0 = new Date('2026-12-02T10:00:00Z');
    const headers = [
      {
        id: 'ord-rapid-2',
        batchCode: 'BATCH-202612-SECOND',
        clientId: 'c1',
        receiverName: 'Khách A',
        receiverPhone: '0901234567',
        shippingAddress: '123 Lê Lợi',
        createdAt: new Date(t0.getTime() + 5000), // 5 seconds later, DIFFERENT checkout
      },
      {
        id: 'ord-batch-1b',
        batchCode: 'BATCH-202612-FIRST',
        clientId: 'c1',
        receiverName: 'Khách A',
        receiverPhone: '0901234567',
        shippingAddress: '123 Lê Lợi',
        createdAt: new Date(t0.getTime() + 500),
      },
      {
        id: 'ord-batch-1a',
        batchCode: 'BATCH-202612-FIRST',
        clientId: 'c1',
        receiverName: 'Khách A',
        receiverPhone: '0901234567',
        shippingAddress: '123 Lê Lợi',
        createdAt: t0,
      },
    ];
    const fullOrders = headers.map((h) => ({
      ...h,
      orderCode: h.id,
      status: OrderStatus.pending,
      details: [],
      shipments: [],
      statusHistory: [],
    }));

    const prisma = {
      order: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce(headers)
          .mockResolvedValueOnce(fullOrders),
        count: jest.fn().mockResolvedValue(3),
        groupBy: jest
          .fn()
          .mockResolvedValue([
            { status: OrderStatus.pending, _count: { _all: 3 } },
          ]),
      },
    };
    Object.assign(prisma, { extended: prisma });

    const service = new OrdersService(
      prisma as any,
      {} as any,
      {} as any,
      {} as any,
    );

    const result = await service.listAll(
      { page: 1, itemPerPage: 10, groupByBatch: true },
      { userID: 'admin-1', role: 'admin' } as any,
    );

    // Must produce 2 distinct batches (BATCH-SECOND alone, and BATCH-FIRST with 2 sub-orders), NOT 1 merged group!
    expect(result.totalItems).toBe(2);
    expect((result as any).rawTotalItems).toBe(3);
  });
});
