import { Body, Controller, Get, Post, Query } from '@nestjs/common';

import { User } from 'src/common/decorators/user.decorator';
import type { UserInfo } from 'src/common/decorators/user.decorator';
import { Roles } from 'src/common/guards/access-control/roles.decorator';
import { CustomerReportQueryDto } from './dto/customer-report.dto';
import { AnalyticsReportQueryDto } from './dto/analytics-report.dto';
import { UpdateFinanceConfigDto } from './dto/finance-config.dto';
import { TopProductsPeriodQueryDto } from './dto/top-products-period.dto';
import { ReportsService } from './reports.service';

@Controller()
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('admin/reports/finance-config')
  @Roles('admin')
  getFinanceConfig() {
    return {
      current: this.reportsService.getCurrentFinanceConfig(),
      history: this.reportsService.getFinanceConfigHistory(),
    };
  }

  @Post('admin/reports/finance-config')
  @Roles('admin')
  updateFinanceConfig(@Body() dto: UpdateFinanceConfigDto) {
    return this.reportsService.saveNewFinanceConfig({
      ...dto,
      // toán tử Nullish coalescing (??) kiểm tra xem note có null or undefine hay k
      note: dto.note ?? undefined,
    });
  }

  @Get('admin/reports/analytics')
  @Roles('admin')
  adminAnalytics(@Query() query: AnalyticsReportQueryDto) {
    return this.reportsService.analyticsOverview(query);
  }

  @Get('admin/reports/top-products-period')
  @Roles('admin')
  adminTopProductsPeriod(
    @Query() query: TopProductsPeriodQueryDto,
    @User() user: UserInfo,
  ) {
    return this.reportsService.topProductsByPeriod(user, query);
  }

  @Get('admin/reports/customers')
  @Roles('admin')
  adminCustomers(
    @Query() query: CustomerReportQueryDto,
    @User() user: UserInfo,
  ) {
    return this.reportsService.customerReport(user, query);
  }

  @Get('admin/reports/customer-analytics')
  @Roles('admin')
  customerAnalytics(
    @Query()
    query: {
      page?: number;
      itemPerPage?: number;
      search?: string;
      ageGroup?: string;
    },
  ) {
    return this.reportsService.customerDemographicsAndPreferences(query);
  }

  @Get('vendor/reports/customers')
  @Roles('vendor')
  vendorCustomers(
    @Query() query: CustomerReportQueryDto,
    @User() user: UserInfo,
  ) {
    return this.reportsService.customerReport(user, query);
  }

  @Get('vendor/reports/top-products-period')
  @Roles('vendor')
  vendorTopProductsPeriod(
    @Query() query: TopProductsPeriodQueryDto,
    @User() user: UserInfo,
  ) {
    return this.reportsService.topProductsByPeriod(user, query);
  }

  @Get('client/reports/my-spending')
  @Roles('client')
  clientMySpending(@User() user: UserInfo) {
    return this.reportsService.clientPersonalSpending(user.userID);
  }
}
