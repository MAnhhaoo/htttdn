import type { Response } from 'express';
import { BadRequestException } from '../errors/http.error';
import { ExcelService } from '../services/excel/excel.service';
import type { AppRequest } from '../types/auth.types';
import type { GetPromotionsQueryDto } from '../validators/promotion.validator';
import type { AnalyticsReportQueryDto } from '../validators/report.validator';

const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export class ExcelController {
  constructor(private readonly excelService: ExcelService) {}

  // Hàm dùng chung gắn header tải file .xlsx và gửi buffer nhị phân về trình duyệt
  private sendWorkbook(res: Response, buffer: Buffer, filename: string) {
    res.setHeader('Content-Type', XLSX_MIME);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    // Trả về mã 200 kèm dữ liệu nhị phân của file Excel
    res.status(200).send(buffer);
  }

  // Admin xuất file Excel báo cáo thống kê doanh thu/quý/năm
  exportAnalytics = async (req: AppRequest, res: Response) => {
    const query = req.validatedQuery as AnalyticsReportQueryDto;
    const buffer = await this.excelService.exportAnalytics(query);
    const year = query.year || new Date().getFullYear();
    this.sendWorkbook(res, buffer, `MIVA_ThongKe_${year}.xlsx`);
  };

  // Admin hoặc Vendor xuất file Excel danh sách hóa đơn chi tiết theo bộ lọc
  exportOrders = async (req: AppRequest, res: Response) => {
    const { status, fromDate, toDate, paymentMethod } = req.query as Record<
      string,
      string | undefined
    >;
    const buffer = await this.excelService.exportOrders(req.user!, {
      status,
      fromDate,
      toDate,
      paymentMethod,
    });
    this.sendWorkbook(res, buffer, 'MIVA_HoaDon_ChiTiet.xlsx');
  };

  // Admin hoặc Vendor xuất file Excel danh sách sản phẩm và số lượng tồn kho
  exportProducts = async (req: AppRequest, res: Response) => {
    const buffer = await this.excelService.exportProducts(req.user!);
    this.sendWorkbook(res, buffer, 'MIVA_SanPham_TonKho.xlsx');
  };

  // Admin xuất file Excel danh sách chiến dịch khuyến mãi 3 tầng
  exportPromotions = async (req: AppRequest, res: Response) => {
    const query = req.validatedQuery as GetPromotionsQueryDto;
    const buffer = await this.excelService.exportPromotions(query);
    this.sendWorkbook(res, buffer, 'MIVA_KhuyenMai.xlsx');
  };

  // Tải file Excel mẫu chứa sẵn mã biến thể để Admin/Vendor điền số lượng nhập kho
  downloadStockTemplate = async (req: AppRequest, res: Response) => {
    const buffer = await this.excelService.exportStockTemplate(req.user!);
    this.sendWorkbook(res, buffer, 'MIVA_Mau_NhapKho.xlsx');
  };

  // Nhập tồn kho hàng loạt từ file Excel (.xlsx), kiểm tra chữ ký ZIP để chặn file giả mạo
  importStock = async (req: AppRequest, res: Response) => {
    const file = req.file;
    if (!file?.buffer || file.buffer.length < 4) {
      throw new BadRequestException(
        'Vui lòng chọn file Excel (.xlsx) để nhập kho',
      );
    }
    // Kiểm tra 4 byte đầu của định dạng ZIP/XLSX (50 4B 03 04)
    const isZipMagic =
      file.buffer[0] === 0x50 &&
      file.buffer[1] === 0x4b &&
      file.buffer[2] === 0x03 &&
      file.buffer[3] === 0x04;
    if (!isZipMagic) {
      throw new BadRequestException(
        'File tải lên không phải định dạng Excel (.xlsx) hợp lệ',
      );
    }
    const result = await this.excelService.importStockFromExcel(
      file.buffer,
      req.user!,
    );
    // Trả về mã 201 kèm kết quả tổng số dòng nhập kho thành công và lỗi (nếu có)
    res.status(201).json(result);
  };
}
