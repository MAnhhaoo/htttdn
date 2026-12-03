import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ShipmentStatus,
} from '@prisma/client';
import type { UserInfo } from 'src/common/decorators/user.decorator';
import type { PrismaService } from 'src/common/prisma/prisma.service';
import type { NotificationsService } from '../notifications/notifications.service';
import type { OrdersService } from '../orders/orders.service';
import type { RealtimeService } from '../realtime/realtime.service';
import { ShippingService } from './shipping.service';

describe('ShippingService', () => {
  const adminUser: UserInfo = {
    userID: 'admin-1',
    userEmail: 'admin@miva.vn',
    fullName: 'Admin MIVA',
    phone: null,
    avatar: null,
    gender: null,
    address: null,
    role: 'admin',
  };

  const courierUser: UserInfo = {
    userID: 'courier-1',
    userEmail: 'courier@miva.vn',
    fullName: 'Bưu tá A',
    phone: null,
    avatar: null,
    gender: null,
    address: null,
    role: 'employee',
  };

  function createDeps() {
    const tx = {
      shipment: { update: jest.fn(), count: jest.fn() },
      shipmentEvent: { create: jest.fn() },
      vendorOrder: { update: jest.fn(), updateMany: jest.fn() },
      order: { update: jest.fn(), findUnique: jest.fn() },
      payment: { update: jest.fn() },
      employee: { findUnique: jest.fn() },
      orderStatusHistory: { create: jest.fn() },
      orderDetail: { findMany: jest.fn() },
      productVariant: { update: jest.fn() },
    };

    const extended = {
      employee: { findUnique: jest.fn(), findMany: jest.fn() },
      shipment: {
        groupBy: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        count: jest.fn(),
      },
      order: { findUnique: jest.fn() },
    };

    const prisma = {
      extended,
      extendedTransaction: jest.fn(
        (cb: (client: typeof tx) => Promise<unknown>) => cb(tx),
      ),
    } as unknown as PrismaService;

    const realtimeMock = {
      emitToAdmins: jest.fn(),
      emitToEmployees: jest.fn(),
      emitToUser: jest.fn(),
      emitToVendor: jest.fn(),
    };

    const ordersMock = {
      updateStatus: jest.fn(),
      deliverOrderCompletedSurveys: jest.fn().mockResolvedValue([]),
      emitSurveyNotifications: jest.fn(),
      findBestExceptionEmployee: jest.fn().mockResolvedValue(null),
    };

    const notificationsMock = {
      notifyOrderUpdates: jest.fn().mockResolvedValue(undefined),
    };

    const service = new ShippingService(
      prisma,
      realtimeMock as unknown as RealtimeService,
      ordersMock as unknown as OrdersService,
      notificationsMock as unknown as NotificationsService,
    );
    return {
      service,
      extended,
      tx,
      realtime: realtimeMock,
      orders: ordersMock,
      notifications: notificationsMock,
    };
  }

  it('rejects non-shipping employees when listing shipments', async () => {
    const { service, extended } = createDeps();
    extended.employee.findUnique.mockResolvedValue({
      id: courierUser.userID,
      department: 'Bộ phận Điều phối & Liên kết Vendor',
      assignedOrderScope: 'assigned_orders',
    });

    await expect(
      service.listShipments({ page: 1, itemPerPage: 10 }, courierUser),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('blocks courier from picking up a parcel before vendor marks ready_for_pickup', async () => {
    const { service, extended } = createDeps();
    extended.employee.findUnique.mockResolvedValue({
      id: courierUser.userID,
      department: 'Phòng Vận chuyển & Giao nhận',
      assignedOrderScope: 'assigned_orders',
    });
    extended.shipment.findUnique.mockResolvedValue({
      id: 'ship-1',
      orderId: 'order-1',
      trackingNumber: 'SHIP-202612-AAA1',
      status: ShipmentStatus.assigned,
      carrierId: courierUser.userID,
      order: {
        id: 'order-1',
        orderCode: 'ORD-1',
        status: OrderStatus.confirmed,
      },
      vendorOrder: { id: 'vo-1', vendorId: 'vendor-1', status: 'processing' },
      carrier: null,
    });

    await expect(
      service.updateShipmentStatus(
        'ship-1',
        { status: ShipmentStatus.picking_up },
        courierUser,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('completes parent order, marks COD payment paid, and notifies stakeholders when last shipment is delivered', async () => {
    const { service, extended, tx, notifications, orders } = createDeps();
    extended.shipment.findUnique.mockResolvedValue({
      id: 'ship-1',
      orderId: 'order-1',
      vendorOrderId: 'vo-1',
      trackingNumber: 'SHIP-202612-AAA2',
      status: ShipmentStatus.out_for_delivery,
      carrierId: courierUser.userID,
      notes: null,
      deliveredAt: null,
      order: {
        id: 'order-1',
        orderCode: 'ORD-100',
        clientId: 'client-1',
        assignedEmployeeId: 'coord-1',
        status: OrderStatus.shipping,
        payment: { method: PaymentMethod.cod, status: PaymentStatus.pending },
      },
      vendorOrder: { id: 'vo-1', vendorId: 'vendor-1', status: 'shipping' },
      carrier: {
        id: courierUser.userID,
        fullName: 'Bưu tá A',
        employeeCode: 'EMP-001',
      },
    });
    tx.shipment.update.mockResolvedValue({
      id: 'ship-1',
      orderId: 'order-1',
      status: ShipmentStatus.delivered,
      carrierId: courierUser.userID,
    });
    tx.shipment.count.mockResolvedValue(0);
    extended.order.findUnique.mockResolvedValue({
      clientId: 'client-1',
      vendorOrders: [{ vendorId: 'vendor-1' }],
    });

    const updated = await service.updateShipmentStatus(
      'ship-1',
      { status: ShipmentStatus.delivered },
      adminUser,
    );

    expect(updated.status).toBe(ShipmentStatus.delivered);
    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: 'order-1' },
      data: { status: OrderStatus.completed },
    });
    expect(tx.payment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { orderId: 'order-1' },
        data: expect.objectContaining({ status: PaymentStatus.paid }),
      }),
    );
    expect(orders.deliverOrderCompletedSurveys).toHaveBeenCalledWith(
      tx,
      'order-1',
    );
    expect(notifications.notifyOrderUpdates).toHaveBeenCalledTimes(1);
  });

  it('rejects assignCarrier for non-admin or when shipment is already in transit', async () => {
    const { service, extended } = createDeps();

    await expect(
      service.assignCarrier(
        'ship-1',
        { carrierId: 'emp-1', carrierType: 'employee' },
        courierUser,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    extended.shipment.findUnique.mockResolvedValue({
      id: 'ship-1',
      orderId: 'order-1',
      status: ShipmentStatus.in_transit,
      notes: null,
    });
    extended.employee.findUnique.mockResolvedValue({
      id: 'emp-1',
      fullName: 'Shipper',
      employeeCode: 'EMP-01',
      status: 'active',
      deletedAt: null,
    });

    await expect(
      service.assignCarrier(
        'ship-1',
        { carrierId: 'emp-1', carrierType: 'employee' },
        adminUser,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('throws NotFoundException when getting a nonexistent shipment', async () => {
    const { service, extended } = createDeps();
    extended.shipment.findUnique.mockResolvedValue(null);

    await expect(
      service.getShipmentById('missing-id', adminUser),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
