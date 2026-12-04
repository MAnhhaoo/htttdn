import { Injectable, Optional } from '@nestjs/common';
import { Prisma, SurveyTriggerType } from '@prisma/client';
import type { UserInfo } from 'src/common/decorators/user.decorator';
import { PrismaService } from 'src/common/prisma/prisma.service';
import { NotificationsService } from 'src/app/notifications/notifications.service';
import { PromotionsService } from 'src/app/promotions/promotions.service';
import { RealtimeService } from 'src/app/realtime/realtime.service';
import { SurveysService } from 'src/app/surveys/surveys.service';
import { VouchersService } from 'src/app/vouchers/vouchers.service';
import { AssignOrderDto } from './dto/assign-order.dto';
import { CheckoutDto, PreviewCheckoutDto } from './dto/checkout.dto';
import { GetOrdersPaginationDto } from './dto/get-order.dto';
import {
  UpdateOrderStatusDto,
  UpdateVendorOrderStatusDto,
} from './dto/update-order-status.dto';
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

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vouchersService: VouchersService,
    private readonly realtime: RealtimeService,
    private readonly surveysService: SurveysService,
    @Optional() private readonly notifications?: NotificationsService,
    @Optional() private readonly promotionsService?: PromotionsService,
  ) {}

  private get deps(): OrdersDeps {
    return {
      prisma: this.prisma,
      vouchersService: this.vouchersService,
      realtime: this.realtime,
      surveysService: this.surveysService,
      notifications: this.notifications,
      promotionsService: this.promotionsService,
    };
  }

  previewCheckout(clientId: string, dto: PreviewCheckoutDto) {
    return previewCheckoutOrder(this.deps, clientId, dto);
  }

  checkout(clientId: string, dto: CheckoutDto) {
    return executeCheckout(this.deps, clientId, dto);
  }

  reorder(clientId: string, rawOrderIds: string[]) {
    return executeReorder(this.deps, clientId, rawOrderIds);
  }

  listMine(clientId: string) {
    return listClientOrders(this.prisma, clientId);
  }

  listForVendor(vendorId: string) {
    return listVendorScopedOrders(this.prisma, vendorId);
  }

  listVendorOrders(vendorId: string) {
    return listVendorParcels(this.prisma, vendorId);
  }

  updateVendorOrderStatus(
    id: string,
    dto: UpdateVendorOrderStatusDto,
    user: UserInfo,
  ) {
    return executeUpdateVendorOrderStatus(this.deps, id, dto, user);
  }

  listAll(query: GetOrdersPaginationDto, user?: UserInfo) {
    return listAllOrders(this.prisma, query, user);
  }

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
    return getOrderById(this.prisma, id, user, prefetchedEmployee);
  }

  updateStatus(
    id: string,
    dto: UpdateOrderStatusDto,
    user: UserInfo,
    options?: { allowCourierReturn?: boolean },
  ) {
    return executeUpdateOrderStatus(this.deps, id, dto, user, options);
  }

  requestRefund(id: string, reason: string | undefined, user: UserInfo) {
    return requestOrderRefund(this.deps, id, reason, user);
  }

  decideRefundRequest(
    id: string,
    dto: { action: 'approve' | 'reject'; note?: string },
    user: UserInfo,
  ) {
    return decideOrderRefundRequest(this.deps, id, dto, user);
  }

  deliverOrderCompletedSurveys(tx: Prisma.TransactionClient, orderId: string) {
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

  findBestHandlingEmployee(
    tx?: Prisma.TransactionClient,
    excludeEmployeeId?: string,
  ) {
    return findBestHandlingEmployee(this.prisma, tx, excludeEmployeeId);
  }

  findBestExceptionEmployee(tx?: Prisma.TransactionClient) {
    return findBestExceptionEmployee(this.prisma, tx);
  }

  findBestShipperEmployee(
    tx?: Prisma.TransactionClient,
    excludeEmployeeId?: string,
    preferExcludeIds?: string[],
    extraLoadMap?: Map<string, number>,
  ) {
    return findBestShipperEmployee(
      this.prisma,
      tx,
      excludeEmployeeId,
      preferExcludeIds,
      extraLoadMap,
    );
  }

  assignOrder(id: string, dto: AssignOrderDto, user: UserInfo) {
    return assignOrderToEmployee(this.deps, id, dto, user);
  }

  autoAssignOrder(
    id: string,
    user: UserInfo,
    departmentType?: 'handling' | 'shipping' | 'exception',
  ) {
    return autoAssignSingleOrder(this.deps, id, user, departmentType);
  }

  autoAssignAll(user: UserInfo) {
    return autoAssignAllOrders(this.deps, user);
  }
}
