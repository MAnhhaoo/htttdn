import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, PaymentMethod, PaymentStatus } from '@prisma/client';
import type { UserInfo } from 'src/common/decorators/user.decorator';
import type { PrismaService } from 'src/common/prisma/prisma.service';
import type { RealtimeService } from '../realtime/realtime.service';
import { PaymentsService } from './payments.service';

describe('PaymentsService', () => {
  const clientUser: UserInfo = {
    userID: 'client-1',
    userEmail: 'client@miva.vn',
    fullName: 'Khách hàng',
    phone: null,
    avatar: null,
    gender: null,
    address: null,
    role: 'client',
  };

  const vendorUser: UserInfo = {
    userID: 'vendor-1',
    userEmail: 'vendor@miva.vn',
    fullName: 'Shop A',
    phone: null,
    avatar: null,
    gender: null,
    address: null,
    role: 'vendor',
  };

  function createDeps() {
    const extended = {
      payment: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    };
    const prisma = { extended } as unknown as PrismaService;
    const realtimeMock = {
      emitToUser: jest.fn(),
      emitToAdmins: jest.fn(),
      emitToEmployees: jest.fn(),
      emitToVendor: jest.fn(),
    };
    const service = new PaymentsService(
      prisma,
      realtimeMock as unknown as RealtimeService,
    );
    return { service, extended, realtime: realtimeMock };
  }

  const samplePayment = {
    id: 'pay-1',
    orderId: 'order-1',
    method: PaymentMethod.bank_transfer,
    status: PaymentStatus.pending,
    order: {
      id: 'order-1',
      clientId: 'client-1',
      status: OrderStatus.pending,
      receiverName: 'Nguyễn Thị Secret',
      receiverPhone: '0912345678',
      shippingAddress: '123 Đường Bảo Mật',
      details: [
        {
          id: 'd-1',
          productVariant: {
            productColor: { product: { vendorId: 'vendor-1' } },
          },
        },
        {
          id: 'd-2',
          productVariant: {
            productColor: { product: { vendorId: 'vendor-2' } },
          },
        },
      ],
    },
  };

  it('masks customer PII and filters order details when vendor views payment by order', async () => {
    const { service, extended } = createDeps();
    extended.payment.findUnique.mockResolvedValue(samplePayment);

    const result = await service.getByOrder('order-1', vendorUser);

    expect(result.order.receiverName).toContain('Bảo mật');
    expect(result.order.receiverPhone).toContain('09********');
    expect(result.order.details).toHaveLength(1);
    expect(result.order.details[0].id).toBe('d-1');
  });

  it('forbids unrelated users from viewing order payment', async () => {
    const { service, extended } = createDeps();
    extended.payment.findUnique.mockResolvedValue(samplePayment);

    await expect(
      service.getByOrder('order-1', { ...clientUser, userID: 'other-client' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects demo payment on COD orders and throws NotFoundException for missing payment', async () => {
    const { service, extended } = createDeps();
    extended.payment.findUnique.mockResolvedValueOnce(null);

    await expect(
      service.processDemoPayment('missing', true, clientUser),
    ).rejects.toBeInstanceOf(NotFoundException);

    extended.payment.findUnique.mockResolvedValueOnce({
      ...samplePayment,
      method: PaymentMethod.cod,
    });

    await expect(
      service.processDemoPayment('pay-1', true, clientUser),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('enforces payment transition rules and blocks marking COD paid before shipping', async () => {
    const { service, extended } = createDeps();
    extended.payment.findUnique.mockResolvedValueOnce({
      ...samplePayment,
      status: PaymentStatus.refunded,
    });

    await expect(
      service.updateStatus('pay-1', { status: PaymentStatus.paid }),
    ).rejects.toBeInstanceOf(BadRequestException);

    extended.payment.findUnique.mockResolvedValueOnce({
      ...samplePayment,
      method: PaymentMethod.cod,
      order: { ...samplePayment.order, status: OrderStatus.confirmed },
    });

    await expect(
      service.updateStatus('pay-1', { status: PaymentStatus.paid }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('updates payment status to paid and broadcasts realtime notifications to client, admins, employees, and vendors', async () => {
    const { service, extended, realtime } = createDeps();
    extended.payment.findUnique
      .mockResolvedValueOnce(samplePayment)
      .mockResolvedValueOnce({
        ...samplePayment,
        status: PaymentStatus.paid,
      });
    (extended.payment as Record<string, unknown>).updateMany = jest
      .fn()
      .mockResolvedValue({ count: 1 });

    const updated = await service.updateStatus('pay-1', {
      status: PaymentStatus.paid,
    });

    expect(updated.status).toBe(PaymentStatus.paid);
    expect(realtime.emitToUser).toHaveBeenCalledWith(
      'client-1',
      'payment:updated',
      expect.objectContaining({ status: PaymentStatus.paid }),
    );
    expect(realtime.emitToAdmins).toHaveBeenCalledTimes(1);
    expect(realtime.emitToVendor).toHaveBeenCalledTimes(2);
  });
});
