import { Injectable, Logger } from '@nestjs/common';
import type { UserInfo } from 'src/common/decorators/user.decorator';
import { PrismaService } from 'src/common/prisma/prisma.service';
import { AnalyticsReportQueryDto } from './dto/analytics-report.dto';
import { CustomerReportQueryDto } from './dto/customer-report.dto';
import { TopProductsPeriodQueryDto } from './dto/top-products-period.dto';
import { buildAnalyticsOverview } from './reports-analytics.helper';
import {
  buildCustomerDemographicsAndPreferences,
  buildCustomerReport,
} from './reports-customer.helper';
import {
  buildClientPersonalSpending,
  buildTopProductsPeriodStats,
} from './reports-rankings.helper';
import {
  getFinanceTierForDate,
  loadFinanceConfigHistory,
  persistNewFinanceConfig,
  type FinanceConfigTier,
} from './reports-finance-config.helper';

export type { FinanceConfigTier };

@Injectable()
export class ReportsService {
  private readonly logger = new Logger(ReportsService.name);
  private financeConfigCache: FinanceConfigTier[] | null = null;

  constructor(private readonly prisma: PrismaService) {}

  getFinanceConfigHistory(): FinanceConfigTier[] {
    if (this.financeConfigCache) {
      return this.financeConfigCache.map((tier) => ({ ...tier }));
    }
    const loaded = loadFinanceConfigHistory(this.logger);
    this.financeConfigCache = loaded;
    return loaded.map((tier) => ({ ...tier }));
  }

  getCurrentFinanceConfig(): FinanceConfigTier {
    const history = this.getFinanceConfigHistory();
    return history[history.length - 1];
  }

  getFinanceTierForDate(
    date: Date | string,
    history: FinanceConfigTier[],
  ): FinanceConfigTier {
    return getFinanceTierForDate(date, history);
  }

  saveNewFinanceConfig(dto: {
    commissionTaxRate: number;
    vendorRegistrationFee: number;
    note?: string;
  }): { current: FinanceConfigTier; history: FinanceConfigTier[] } {
    const result = persistNewFinanceConfig(this.getFinanceConfigHistory(), dto);
    this.financeConfigCache = result.history.map((tier) => ({ ...tier }));
    return result;
  }

  customerReport(user: UserInfo, query: CustomerReportQueryDto) {
    return buildCustomerReport(this.prisma, user, query);
  }

  analyticsOverview(query: AnalyticsReportQueryDto) {
    return buildAnalyticsOverview(
      this.prisma,
      this.logger,
      this.getFinanceConfigHistory(),
      query,
    );
  }

  customerDemographicsAndPreferences(query: {
    page?: number;
    itemPerPage?: number;
    search?: string;
    ageGroup?: string;
  }) {
    return buildCustomerDemographicsAndPreferences(this.prisma, query);
  }

  clientPersonalSpending(clientId: string) {
    return buildClientPersonalSpending(this.prisma, clientId);
  }

  topProductsByPeriod(user: UserInfo, query: TopProductsPeriodQueryDto) {
    return buildTopProductsPeriodStats(this.prisma, {
      granularity: query.granularity,
      year: query.year,
      limit: query.limit,
      vendorId: user.role === 'vendor' ? user.userID : undefined,
    });
  }
}
