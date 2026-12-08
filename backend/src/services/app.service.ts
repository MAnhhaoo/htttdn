import { ServiceUnavailableException } from '../errors/http.error';
import { PrismaService } from '../config/database.config';

// Service gốc cung cấp thông tin chào mừng và kiểm tra tình trạng kết nối hệ thống (health check)
export class AppService {
  constructor(private readonly prismaService: PrismaService) {}

  // Hàm kiểm tra phản hồi cơ bản của API gốc
  getHello(): string {
    // Trả về chuỗi chào mặc định
    return 'Hello World!';
  }

  // Kiểm tra sức khỏe server và khả năng kết nối tới cơ sở dữ liệu PostgreSQL
  async getHealth() {
    try {
      // Thực thi câu SQL nhẹ để xác nhận kết nối database còn sống
      await this.prismaService.extended.$queryRaw`SELECT 1`;

      // Trả về trạng thái hệ thống bình thường, database đang hoạt động và thời gian kiểm tra
      return {
        status: 'ok',
        database: 'up',
        timestamp: new Date().toISOString(),
      };
    } catch {
      throw new ServiceUnavailableException('Database is unavailable');
    }
  }
}
