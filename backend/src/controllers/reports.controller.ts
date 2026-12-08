import type { Response } from 'express';
import { ReportsService } from '../services/reports/reports.service';
import type { AppRequest } from '../types/auth.types';
import type {
  AnalyticsReportQueryDto,
  CustomerReportQueryDto,
  TopProductsPeriodQueryDto,
  UpdateFinanceConfigDto,
} from '../validators/report.validator';

export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  getFinanceConfig = (_req: AppRequest, res: Response) => {
    res.status(200).json({
      current: this.reportsService.getCurrentFinanceConfig(),
      history: this.reportsService.getFinanceConfigHistory(),
    });
  };

  updateFinanceConfig = (req: AppRequest, res: Response) => {
    const dto = req.body as UpdateFinanceConfigDto;
    const result = this.reportsService.saveNewFinanceConfig({
      ...dto,
      note: dto.note ?? undefined,
    });
    res.status(201).json(result);
  };

  adminAnalytics = async (req: AppRequest, res: Response) => {
    const result = await this.reportsService.analyticsOverview(
      req.validatedQuery as AnalyticsReportQueryDto,
    );
    res.status(200).json(result);
  };

  adminTopProductsPeriod = async (req: AppRequest, res: Response) => {
    const result = await this.reportsService.topProductsByPeriod(
      req.user!,
      req.validatedQuery as TopProductsPeriodQueryDto,
    );
    res.status(200).json(result);
  };

  adminCustomers = async (req: AppRequest, res: Response) => {
    const result = await this.reportsService.customerReport(
      req.user!,
      req.validatedQuery as CustomerReportQueryDto,
    );
    res.status(200).json(result);
  };

  customerAnalytics = async (req: AppRequest, res: Response) => {
    const query = req.query as {
      page?: number;
      itemPerPage?: number;
      search?: string;
      ageGroup?: string;
    };
    const result =
      await this.reportsService.customerDemographicsAndPreferences(query);
    res.status(200).json(result);
  };

  vendorCustomers = async (req: AppRequest, res: Response) => {
    const result = await this.reportsService.customerReport(
      req.user!,
      req.validatedQuery as CustomerReportQueryDto,
    );
    res.status(200).json(result);
  };

  vendorTopProductsPeriod = async (req: AppRequest, res: Response) => {
    const result = await this.reportsService.topProductsByPeriod(
      req.user!,
      req.validatedQuery as TopProductsPeriodQueryDto,
    );
    res.status(200).json(result);
  };

  clientMySpending = async (req: AppRequest, res: Response) => {
    const result = await this.reportsService.clientPersonalSpending(
      req.user!.userID,
    );
    res.status(200).json(result);
  };
}
