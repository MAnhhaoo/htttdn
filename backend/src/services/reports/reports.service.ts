import { AppLogger as Logger } from '../../config/logger.config';
import type { UserInfo } from '../../types/auth.types';
import { PrismaService } from '../../config/database.config';
import { AnalyticsReportQueryDto } from '../../validators/report.validator';
import { CustomerReportQueryDto } from '../../validators/report.validator';
import { buildAnalyticsOverview } from './reports-analytics.helper';
import {
  buildCustomerDemographicsAndPreferences,
  buildCustomerReport,
} from './reports-customer.helper';
import {
  buildClientPersonalSpending,
  buildVendorRankings,
} from './reports-rankings.helper';
import {
  getFinanceTierForDate,
  loadFinanceConfigHistory,
  persistNewFinanceConfig,
  type FinanceConfigTier,
} from './reports-finance-config.helper';

export type { FinanceConfigTier };

// Service tổng hợp báo cáo thống kê doanh thu, khách hàng, chi tiêu cá nhân và cấu hình tài chính sàn
export class ReportsService {
  private readonly logger = new Logger(ReportsService.name);
  private financeConfigCache: FinanceConfigTier[] | null = null;

  constructor(private readonly prisma: PrismaService) {}

  // Lấy lịch sử các mốc cấu hình tài chính (phí hoa hồng, phí đăng ký vendor), có bộ nhớ đệm cache
  getFinanceConfigHistory(): FinanceConfigTier[] {
    if (this.financeConfigCache) {
      // Trả về bản sao mảng lịch sử cấu hình từ cache để tránh bị sửa trực tiếp bên ngoài
      return this.financeConfigCache.map((tier) => ({ ...tier }));
    }
    const loaded = loadFinanceConfigHistory(this.logger);
    this.financeConfigCache = loaded;
    // Trả về bản sao danh sách các mốc cấu hình tài chính vừa nạp từ file
    return loaded.map((tier) => ({ ...tier }));
  }

  // Lấy cấu hình tài chính hiện hành (mốc mới nhất trong lịch sử)
  getCurrentFinanceConfig(): FinanceConfigTier {
    const history = this.getFinanceConfigHistory();
    // Trả về bản ghi cấu hình tài chính đang có hiệu lực mới nhất
    return history[history.length - 1];
  }

  // Tra cứu cấu hình tài chính có hiệu lực tại một thời điểm bất kỳ (dùng khi tính doanh thu lịch sử)
  getFinanceTierForDate(
    date: Date | string,
    history: FinanceConfigTier[],
  ): FinanceConfigTier {
    // Trả về mốc cấu hình tài chính áp dụng cho ngày được truyền vào
    return getFinanceTierForDate(date, history);
  }

  // Lưu một mốc cấu hình tài chính mới và cập nhật lại cache trong bộ nhớ
  saveNewFinanceConfig(dto: {
    commissionTaxRate: number;
    vendorRegistrationFee: number;
    note?: string;
  }): { current: FinanceConfigTier; history: FinanceConfigTier[] } {
    const result = persistNewFinanceConfig(this.getFinanceConfigHistory(), dto);
    this.financeConfigCache = result.history.map((tier) => ({ ...tier }));
    // Trả về cấu hình mới nhất (current) và toàn bộ lịch sử cấu hình (history)
    return result;
  }

  // Tạo báo cáo chi tiết hành vi mua sắm và giá trị khách hàng theo vai trò người xem
  customerReport(user: UserInfo, query: CustomerReportQueryDto) {
    // Trả về dữ liệu báo cáo khách hàng theo bộ lọc thời gian và phạm vi quyền
    return buildCustomerReport(this.prisma, user, query);
  }

  // Tổng hợp báo cáo phân tích kinh doanh toàn sàn (doanh thu, lợi nhuận, tăng trưởng, top sản phẩm/shop)
  analyticsOverview(query: AnalyticsReportQueryDto) {
    // Trả về bức tranh tổng quan phân tích doanh thu và hiệu quả vận hành toàn sàn
    return buildAnalyticsOverview(
      this.prisma,
      this.logger,
      this.getFinanceConfigHistory(),
      query,
    );
  }

  // Thống kê nhân khẩu học (độ tuổi, giới tính) và sở thích mua sắm của khách hàng
  customerDemographicsAndPreferences(query: {
    page?: number;
    itemPerPage?: number;
    search?: string;
    ageGroup?: string;
  }) {
    // Trả về thống kê phân bố nhân khẩu học và danh sách khách hàng phân trang theo bộ lọc
    return buildCustomerDemographicsAndPreferences(this.prisma, query);
  }

  // Thống kê lịch sử chi tiêu cá nhân của một khách hàng cụ thể
  clientPersonalSpending(clientId: string) {
    // Trả về tổng chi tiêu, số đơn hàng và phân bổ mua sắm theo danh mục của khách hàng
    return buildClientPersonalSpending(this.prisma, clientId);
  }

  // Thống kê bảng xếp hạng Top 10 sản phẩm bán chạy và Top 10 khách hàng mua nhiều nhất của một gian hàng
  vendorRankings(vendorId: string, query: AnalyticsReportQueryDto) {
    // Trả về danh sách Top sản phẩm và Top khách hàng chỉ thuộc phạm vi đơn hoàn tất của gian hàng đó
    return buildVendorRankings(this.prisma, vendorId, query);
  }
}
