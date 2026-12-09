import type { Response } from 'express';
import { ReportsService } from '../services/reports/reports.service';
import type { AppRequest } from '../types/auth.types';
import type {
  AnalyticsReportQueryDto,
  CustomerReportQueryDto,
  UpdateFinanceConfigDto,
} from '../validators/report.validator';

export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  // Admin lấy cấu hình tài chính hiện tại (thuế sàn, phí đăng ký vendor) và lịch sử thay đổi
  getFinanceConfig = (_req: AppRequest, res: Response) => {
    // Trả về mã 200 kèm { current, history }
    res.status(200).json({
      current: this.reportsService.getCurrentFinanceConfig(),
      history: this.reportsService.getFinanceConfigHistory(),
    });
  };

  // Admin lưu mốc cấu hình tài chính mới vào file data/finance-config.json
  updateFinanceConfig = (req: AppRequest, res: Response) => {
    const dto = req.body as UpdateFinanceConfigDto;
    const result = this.reportsService.saveNewFinanceConfig({
      ...dto,
      note: dto.note ?? undefined,
    });
    // Trả về mã 201 kèm cấu hình mới và toàn bộ lịch sử
    res.status(201).json(result);
  };

  // Admin lấy báo cáo tổng quan doanh thu, dòng tiền, thuế sàn theo tuần/tháng/quý/năm
  adminAnalytics = async (req: AppRequest, res: Response) => {
    const result = await this.reportsService.analyticsOverview(
      req.validatedQuery as AnalyticsReportQueryDto,
    );
    // Trả về mã 200 kèm số liệu thống kê tổng quan và biểu đồ theo kỳ
    res.status(200).json(result);
  };

  // Admin lấy báo cáo xếp hạng khách hàng mua nhiều nhất trên toàn sàn
  adminCustomers = async (req: AppRequest, res: Response) => {
    const result = await this.reportsService.customerReport(
      req.user!,
      req.validatedQuery as CustomerReportQueryDto,
    );
    // Trả về mã 200 kèm top khách hàng và tổng chi tiêu
    res.status(200).json(result);
  };

  // Admin xem phân tích nhân khẩu học (độ tuổi, giới tính) và sở thích mua sắm của khách hàng
  customerAnalytics = async (req: AppRequest, res: Response) => {
    const query = req.query as {
      page?: number;
      itemPerPage?: number;
      search?: string;
      ageGroup?: string;
    };
    const result =
      await this.reportsService.customerDemographicsAndPreferences(query);
    // Trả về mã 200 kèm thống kê nhóm tuổi và danh sách phân tích khách hàng
    res.status(200).json(result);
  };

  // Vendor xem báo cáo nhóm khách hàng thân thiết mua tại gian hàng của mình
  vendorCustomers = async (req: AppRequest, res: Response) => {
    const result = await this.reportsService.customerReport(
      req.user!,
      req.validatedQuery as CustomerReportQueryDto,
    );
    // Trả về mã 200 kèm top khách hàng của gian hàng
    res.status(200).json(result);
  };

  // Vendor xem bảng xếp hạng Top 5 / Top 10 sản phẩm bán chạy và khách hàng mua nhiều nhất của gian hàng
  vendorRankings = async (req: AppRequest, res: Response) => {
    const result = await this.reportsService.vendorRankings(
      req.user!.userID,
      req.validatedQuery as AnalyticsReportQueryDto,
    );
    // Trả về mã 200 kèm topProductsByQuantity, topProductsByRevenue, topCustomersBySpend, topCustomersByPurchase
    res.status(200).json(result);
  };

  // Khách hàng xem thống kê tổng chi tiêu cá nhân và số đơn đã mua của bản thân
  clientMySpending = async (req: AppRequest, res: Response) => {
    const result = await this.reportsService.clientPersonalSpending(
      req.user!.userID,
    );
    // Trả về mã 200 kèm số liệu tổng chi tiêu của khách hàng
    res.status(200).json(result);
  };
}
