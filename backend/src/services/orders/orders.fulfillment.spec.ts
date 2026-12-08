import { OrderStatus, VendorOrderStatus } from '@prisma/client';
import { OrdersService } from './orders.service';

const vendorId = '11111111-1111-4111-8111-111111111111';
const orderId = '33333333-3333-4333-8333-333333333333';
type TestUser = Parameters<OrdersService['updateStatus']>[2];
const user = { userID: vendorId, role: 'vendor' } as unknown as TestUser;

function setup(
  fulfillmentStatus: VendorOrderStatus = 'confirmed',
  parentStatus: OrderStatus = 'confirmed',
) {
  const shipment = {
    id: 'shipment',
    carrierId: null,
    notes: null,
    trackingNumber: 'SHIP-1',
  };
  const parent = {
    id: orderId,
    orderCode: 'TEST-FULFILLMENT',
    clientId: 'client',
    vendorId,
    status: parentStatus,
    fulfillmentStatus,
    vendorNotes: null as string | null,
    shipments: [shipment],
    details: [
      {
        id: 'detail',
        price: 100,
        quantity: 1,
        productVariant: {
          productColor: { product: { id: 'product', vendorId } },
        },
      },
    ],
  };
  const tx = {
    order: {
      update: jest
        .fn()
        .mockImplementation(({ data }) => ({ ...parent, ...data })),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUniqueOrThrow: jest.fn().mockResolvedValue(parent),
    },
    shipment: {
      update: jest.fn(),
      findFirst: jest.fn().mockResolvedValue(shipment),
      create: jest.fn(),
    },
    shipmentEvent: { create: jest.fn() },
    orderStatusHistory: { create: jest.fn() },
    orderDetail: { update: jest.fn(), updateMany: jest.fn() },
    productVariant: { update: jest.fn() },
    employee: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const prisma = {
    order: {
      findFirst: jest.fn().mockResolvedValue(parent),
      findUnique: jest.fn().mockResolvedValue(parent),
    },
    $transaction: jest.fn((callback) => callback(tx)),
  };
  Object.assign(prisma, {
    extended: prisma,
    extendedTransaction: prisma.$transaction,
  });
  const realtime = {
    emitToUser: jest.fn(),
    emitToAdmins: jest.fn(),
    emitToEmployees: jest.fn(),
    emitToVendor: jest.fn(),
    emitProductUpdated: jest.fn(),
  };
  const service = new OrdersService(
    prisma as any,
    {} as any,
    realtime as any,
    { emitNotifications: jest.fn() } as any,
  );
  return { service, tx, prisma, realtime, parent };
}

describe('Vendor fulfillment synchronization', () => {
  it.each([
    ['pending', 'confirmed', 'confirmed'],
    ['confirmed', 'processing', 'processing'],
    ['processing', 'processing', 'processing'],
  ] as const)(
    'synchronizes fulfillmentStatus on an existing pending order when operations updates %s -> %s',
    async (parentStatus, nextStatus, expectedFulfillment) => {
      const { service, parent, tx } = setup('pending', parentStatus);
      jest.spyOn(service, 'getById').mockResolvedValue(parent as any);
      await service.updateStatus(parent.id, { status: nextStatus }, {
        userID: 'admin',
        role: 'admin',
      } as unknown as TestUser);
      expect(tx.order.updateMany).toHaveBeenCalledWith({
        where: { id: parent.id, status: parentStatus },
        data: expect.objectContaining({
          status: nextStatus,
          fulfillmentStatus: expectedFulfillment,
        }),
      });
      expect(tx.shipment.create).not.toHaveBeenCalled();
    },
  );

  it.each(['confirmed', 'pending'] as const)(
    'starts packaging for a %s fulfillmentStatus on a confirmed order',
    async (fulfillmentStatus) => {
      const { service, tx, realtime, parent } = setup(fulfillmentStatus);
      await service.updateVendorOrderStatus(
        orderId,
        { status: 'processing' },
        user,
      );
      expect(tx.order.update).toHaveBeenCalledWith({
        where: { id: parent.id },
        data: expect.objectContaining({
          fulfillmentStatus: 'processing',
          status: 'processing',
        }),
      });
      expect(realtime.emitToVendor).toHaveBeenCalledWith(
        vendorId,
        'order:updated',
        expect.objectContaining({ orderId: parent.id }),
      );
      expect(realtime.emitToUser).toHaveBeenCalled();
      expect(realtime.emitToAdmins).toHaveBeenCalled();
      expect(realtime.emitToEmployees).toHaveBeenCalled();
    },
  );

  it('waits for operations confirmation before packaging', async () => {
    const { service, prisma } = setup('pending', 'pending');
    await expect(
      service.updateVendorOrderStatus(orderId, { status: 'processing' }, user),
    ).rejects.toThrow('xác nhận đơn hàng');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it.each(['cancelled', 'completed'] as const)(
    'does not package a %s order',
    async (status) => {
      const { service, prisma } = setup('confirmed', status);
      await expect(
        service.updateVendorOrderStatus(
          orderId,
          { status: 'processing' },
          user,
        ),
      ).rejects.toThrow('đã kết thúc');
      expect(prisma.$transaction).not.toHaveBeenCalled();
    },
  );

  it('keeps the order status processing while the packed order awaits pickup', async () => {
    const { service, tx, parent } = setup('processing', 'processing');
    await service.updateVendorOrderStatus(
      orderId,
      { status: 'ready_for_pickup' },
      user,
    );
    expect(tx.shipment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'picking_up' }),
      }),
    );
    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: parent.id },
      data: expect.objectContaining({
        fulfillmentStatus: 'ready_for_pickup',
        status: 'processing',
      }),
    });
    expect(tx.orderStatusHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ toStatus: 'processing' }),
      }),
    );
  });

  it('moves the order and shipment to shipping on courier handover', async () => {
    const { service, tx, parent } = setup('ready_for_pickup', 'processing');
    await service.updateVendorOrderStatus(
      orderId,
      { status: 'shipping' },
      user,
    );
    expect(tx.shipment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'in_transit' }),
      }),
    );
    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: parent.id },
      data: expect.objectContaining({
        fulfillmentStatus: 'shipping',
        status: 'shipping',
      }),
    });
  });

  it('ignores a repeated status without duplicating stock or shipment events', async () => {
    const { service, prisma } = setup('cancelled', 'cancelled');
    const result = await service.updateVendorOrderStatus(
      orderId,
      { status: 'cancelled' },
      user,
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(result.vendorOrder).not.toHaveProperty('order');
  });

  it('does not skip packaging steps', async () => {
    const { service, prisma } = setup();
    await expect(
      service.updateVendorOrderStatus(
        orderId,
        { status: 'ready_for_pickup' },
        user,
      ),
    ).rejects.toThrow('Không thể chuyển kiện hàng');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('only looks up orders owned by the signed-in vendor', async () => {
    const { service, prisma } = setup();
    prisma.order.findFirst.mockResolvedValue(null as any);
    await expect(
      service.updateVendorOrderStatus(orderId, { status: 'processing' }, user),
    ).rejects.toThrow('Không tìm thấy kiện hàng');
    expect(prisma.order.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ vendorId }) }),
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
