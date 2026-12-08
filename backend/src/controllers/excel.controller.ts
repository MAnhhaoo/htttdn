import type { Response } from 'express';
import { BadRequestException } from '../errors/http.error';
import { ExcelService } from '../services/excel/excel.service';
import type { AppRequest } from '../types/auth.types';
import type { GetPromotionsQueryDto } from '../validators/promotion.validator';
import type {
  AnalyticsReportQueryDto,
  TopProductsPeriodQueryDto,
} from '../validators/report.validator';

const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export class ExcelController {
  constructor(private readonly excelService: ExcelService) {}

  private sendWorkbook(res: Response, buffer: Buffer, filename: string) {
    res.setHeader('Content-Type', XLSX_MIME);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(buffer);
  }

  exportAnalytics = async (req: AppRequest, res: Response) => {
    const query = req.validatedQuery as AnalyticsReportQueryDto;
    const buffer = await this.excelService.exportAnalytics(query);
    const year = query.year || new Date().getFullYear();
    this.sendWorkbook(res, buffer, `MIVA_ThongKe_${year}.xlsx`);
  };

  exportTopProductsPeriod = async (req: AppRequest, res: Response) => {
    const query = req.validatedQuery as TopProductsPeriodQueryDto;
    const buffer = await this.excelService.exportTopProductsPeriod(
      req.user!,
      query,
    );
    const year = query.year || new Date().getFullYear();
    const granLabel =
      query.granularity === 'month'
        ? `Thang_${year}`
        : query.granularity === 'year'
          ? 'Nam'
          : `Quy_${year}`;
    const limit = query.limit ?? 5;
    this.sendWorkbook(
      res,
      buffer,
      `MIVA_Top${limit}_SanPham_${granLabel}.xlsx`,
    );
  };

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

  exportProducts = async (req: AppRequest, res: Response) => {
    const buffer = await this.excelService.exportProducts(req.user!);
    this.sendWorkbook(res, buffer, 'MIVA_SanPham_TonKho.xlsx');
  };

  exportPromotions = async (req: AppRequest, res: Response) => {
    const query = req.validatedQuery as GetPromotionsQueryDto;
    const buffer = await this.excelService.exportPromotions(query);
    this.sendWorkbook(res, buffer, 'MIVA_KhuyenMai.xlsx');
  };

  downloadStockTemplate = async (req: AppRequest, res: Response) => {
    const buffer = await this.excelService.exportStockTemplate(req.user!);
    this.sendWorkbook(res, buffer, 'MIVA_Mau_NhapKho.xlsx');
  };

  importStock = async (req: AppRequest, res: Response) => {
    const file = req.file;
    if (!file?.buffer || file.buffer.length < 4) {
      throw new BadRequestException(
        'Vui lòng chọn file Excel (.xlsx) để nhập kho',
      );
    }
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
    res.status(201).json(result);
  };
}
