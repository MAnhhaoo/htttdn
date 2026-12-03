import {
  OrderStatus,
  Prisma,
  ShipmentStatus,
  VendorOrderStatus,
} from '@prisma/client';
import { randomBytes } from 'crypto';
import type { PrismaService } from 'src/common/prisma/prisma.service';
import {
  CARRIER_SUMMARY_SELECT,
  EMPLOYEE_ACTOR_SELECT,
  PRODUCT_VARIANT_SUMMARY_SELECT,
  VENDOR_SUMMARY_SELECT,
} from 'src/common/prisma/prisma-selects.const';
import type { NotificationsService } from 'src/app/notifications/notifications.service';
import type { RealtimeService } from 'src/app/realtime/realtime.service';
import type { SurveysService } from 'src/app/surveys/surveys.service';
import type { VouchersService } from 'src/app/vouchers/vouchers.service';

export const uniqueCodeSuffix = () =>
  randomBytes(4).toString('hex').toUpperCase();

export const getYearMonth = (date = new Date()) =>
  `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}`;

export const orderInclude = {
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
} satisfies Prisma.OrderInclude;

export const orderListInclude = {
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
} satisfies Prisma.OrderInclude;

export const surveyPromptSelect = {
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

export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: [OrderStatus.confirmed, OrderStatus.cancelled],
  confirmed: [OrderStatus.processing, OrderStatus.cancelled],
  processing: [OrderStatus.shipping, OrderStatus.cancelled],
  shipping: [OrderStatus.completed, OrderStatus.cancelled],
  completed: [],
  cancelled: [],
};

export const VENDOR_ORDER_TRANSITIONS: Record<
  VendorOrderStatus,
  VendorOrderStatus[]
> = {
  pending: [VendorOrderStatus.confirmed, VendorOrderStatus.cancelled],
  confirmed: [VendorOrderStatus.processing, VendorOrderStatus.cancelled],
  processing: [
    VendorOrderStatus.ready_for_pickup,
    VendorOrderStatus.shipping,
    VendorOrderStatus.cancelled,
  ],
  ready_for_pickup: [VendorOrderStatus.shipping, VendorOrderStatus.cancelled],
  shipping: [VendorOrderStatus.delivered],
  delivered: [],
  cancelled: [],
};

export type OrderWithRelations = Prisma.OrderGetPayload<{
  include: typeof orderInclude;
}>;

export type OrderListRow = Prisma.OrderGetPayload<{
  include: typeof orderListInclude;
}>;

export interface OrdersDeps {
  prisma: PrismaService;
  vouchersService: VouchersService;
  realtime: RealtimeService;
  surveysService: SurveysService;
  notifications?: NotificationsService;
}

export interface OrderPermissionFlags {
  orders?: {
    canConfirmOrder?: boolean;
    canTransferToVendor?: boolean;
    canHandleExceptions?: boolean;
    canRejectUnconfirmed?: boolean;
  };
  shipping?: {
    canManageShipments?: boolean;
  };
  orders_confirm?: boolean;
  orders_dispatch?: boolean;
  orders_issue_handle?: boolean;
  orders_reject?: boolean;
  shipping_manage?: boolean;
}

export type OrderDetailLike = {
  price: Prisma.Decimal | number | string;
  quantity: number;
  vendorOrderId?: string | null;
  productVariant?: {
    productColor?: {
      product?: {
        id?: string;
        vendorId?: string | null;
      };
    };
  };
};

export type OrderShipmentLike = {
  id?: string;
  carrierId?: string | null;
  vendorOrderId?: string | null;
  trackingNumber?: string;
  status?: ShipmentStatus;
  receiverName?: string | null;
  receiverPhone?: string | null;
  shippingAddress?: string | null;
};

export type OrderVendorParcelLike = {
  id: string;
  vendorId: string;
  status?: VendorOrderStatus;
};

export type OrderHistoryLike = {
  employeeId?: string | null;
  note?: string | null;
  createdAt?: Date | string;
  employee?: {
    id: string;
    department?: string | null;
  } | null;
};

export type SanitizableOrder = {
  id: string;
  clientId: string;
  assignedEmployeeId?: string | null;
  assignedEmployee?: { department?: string | null } | null;
  subtotalAmount?: Prisma.Decimal | number | string;
  discountAmount?: Prisma.Decimal | number | string;
  details?: OrderDetailLike[];
  vendorOrders?: OrderVendorParcelLike[];
  shipments?: OrderShipmentLike[];
  statusHistory?: OrderHistoryLike[];
  [key: string]: unknown;
};

export interface CreateShipmentParams {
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
}

export * from './orders-sanitizer.helper';
