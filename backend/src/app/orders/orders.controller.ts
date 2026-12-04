import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';

import { User } from 'src/common/decorators/user.decorator';
import type { UserInfo } from 'src/common/decorators/user.decorator';
import { Roles } from 'src/common/guards/access-control/roles.decorator';
import { ParseParamsPaginationPipe } from 'src/common/pipes/parse-params-pagination.pipe';
import { CheckoutDto, PreviewCheckoutDto } from './dto/checkout.dto';
import { ReorderDto } from './dto/reorder.dto';
import {
  UpdateOrderStatusDto,
  UpdateVendorOrderStatusDto,
} from './dto/update-order-status.dto';
import { AssignOrderDto } from './dto/assign-order.dto';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

class RefundRequestDto extends createZodDto(
  z
    .object({
      reason: z.string().trim().max(500).optional(),
    })
    .strict(),
) {}

class DecideRefundDto extends createZodDto(
  z
    .object({
      action: z.enum(['approve', 'reject']),
      note: z.string().trim().max(500).optional(),
    })
    .strict(),
) {}
import { GetOrdersPaginationDto } from './dto/get-order.dto';
import { OrdersService } from './orders.service';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post('preview')
  @Roles('client')
  preview(@Body() dto: PreviewCheckoutDto, @User() user: UserInfo) {
    return this.ordersService.previewCheckout(user.userID, dto);
  }

  @Post('checkout')
  @Roles('client')
  checkout(@Body() dto: CheckoutDto, @User() user: UserInfo) {
    return this.ordersService.checkout(user.userID, dto);
  }

  @Post('reorder')
  @Roles('client')
  reorder(@Body() dto: ReorderDto, @User() user: UserInfo) {
    return this.ordersService.reorder(user.userID, dto.orderIds);
  }

  @Get('mine')
  @Roles('client')
  mine(@User() user: UserInfo) {
    return this.ordersService.listMine(user.userID);
  }

  @Get('vendor/mine')
  @Roles('vendor')
  vendor(@User() user: UserInfo) {
    return this.ordersService.listForVendor(user.userID);
  }

  @Get('vendor/orders')
  @Roles('vendor')
  vendorOrders(@User() user: UserInfo) {
    return this.ordersService.listVendorOrders(user.userID);
  }

  @Patch('vendor-orders/:id/status')
  @Roles('vendor')
  updateVendorOrderStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVendorOrderStatusDto,
    @User() user: UserInfo,
  ) {
    return this.ordersService.updateVendorOrderStatus(id, dto, user);
  }

  @Get('admin/all')
  @Roles('admin', 'employee')
  all(
    @Query(new ParseParamsPaginationPipe()) query: GetOrdersPaginationDto,
    @User() user: UserInfo,
  ) {
    return this.ordersService.listAll(query, user);
  }

  @Post('admin/auto-assign-all')
  @Roles('admin')
  autoAssignAll(@User() user: UserInfo) {
    return this.ordersService.autoAssignAll(user);
  }

  @Post(':id/auto-assign')
  @Roles('admin')
  autoAssignOrder(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('department')
    department: 'handling' | 'shipping' | 'exception' | undefined,
    @User() user: UserInfo,
  ) {
    return this.ordersService.autoAssignOrder(id, user, department);
  }

  @Patch(':id/assign')
  @Roles('admin')
  assignOrder(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignOrderDto,
    @User() user: UserInfo,
  ) {
    return this.ordersService.assignOrder(id, dto, user);
  }

  @Get(':id')
  @Roles('client', 'vendor', 'admin', 'employee')
  get(@Param('id', ParseUUIDPipe) id: string, @User() user: UserInfo) {
    return this.ordersService.getById(id, user);
  }

  @Patch(':id/status')
  @Roles('client', 'vendor', 'admin', 'employee')
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOrderStatusDto,
    @User() user: UserInfo,
  ) {
    return this.ordersService.updateStatus(id, dto, user);
  }

  @Post(':id/refund-request')
  @Roles('client')
  requestRefund(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RefundRequestDto,
    @User() user: UserInfo,
  ) {
    return this.ordersService.requestRefund(id, body?.reason, user);
  }

  @Post(':id/refund-decision')
  @Roles('employee', 'admin')
  decideRefund(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: DecideRefundDto,
    @User() user: UserInfo,
  ) {
    return this.ordersService.decideRefundRequest(id, body, user);
  }
}
