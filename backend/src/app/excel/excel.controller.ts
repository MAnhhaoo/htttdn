import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { User as CurrentUser } from 'src/common/decorators/user.decorator';
import type { UserInfo } from 'src/common/decorators/user.decorator';
import { Roles } from 'src/common/guards/access-control/roles.decorator';
import { GetPromotionsQueryDto } from '../promotions/dto/promotion.dto';
import { AnalyticsReportQueryDto } from '../reports/dto/analytics-report.dto';
import { TopProductsPeriodQueryDto } from '../reports/dto/top-products-period.dto';
import { ExcelService } from './excel.service';

const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

@Controller('excel')
export class ExcelController {
  constructor(private readonly excelService: ExcelService) {}

  private sendWorkbook(res: Response, buffer: Buffer, filename: string) {
    res.setHeader('Content-Type', XLSX_MIME);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  @Get('export/analytics')
  @Roles('admin')
  async exportAnalytics(
    @Query() query: AnalyticsReportQueryDto,
    @Res() res: Response,
  ) {
    const buffer = await this.excelService.exportAnalytics(query);
    const year = query.year || new Date().getFullYear();
    this.sendWorkbook(res, buffer, `MIVA_ThongKe_${year}.xlsx`);
  }

  @Get('export/top-products-period')
  @Roles('admin', 'vendor')
  async exportTopProductsPeriod(
    @Query() query: TopProductsPeriodQueryDto,
    @CurrentUser() user: UserInfo,
    @Res() res: Response,
  ) {
    const buffer = await this.excelService.exportTopProductsPeriod(user, query);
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
  }

  @Get('export/orders')
  @Roles('admin', 'vendor')
  async exportOrders(
    @Query('status') status: string | undefined,
    @Query('fromDate') fromDate: string | undefined,
    @Query('toDate') toDate: string | undefined,
    @Query('paymentMethod') paymentMethod: string | undefined,
    @CurrentUser() user: UserInfo,
    @Res() res: Response,
  ) {
    const buffer = await this.excelService.exportOrders(user, {
      status,
      fromDate,
      toDate,
      paymentMethod,
    });
    this.sendWorkbook(res, buffer, 'MIVA_HoaDon_ChiTiet.xlsx');
  }

  @Get('export/products')
  @Roles('admin', 'vendor')
  async exportProducts(@CurrentUser() user: UserInfo, @Res() res: Response) {
    const buffer = await this.excelService.exportProducts(user);
    this.sendWorkbook(res, buffer, 'MIVA_SanPham_TonKho.xlsx');
  }

  @Get('export/promotions')
  @Roles('admin')
  async exportPromotions(
    @Query() query: GetPromotionsQueryDto,
    @Res() res: Response,
  ) {
    const buffer = await this.excelService.exportPromotions(query);
    this.sendWorkbook(res, buffer, 'MIVA_KhuyenMai.xlsx');
  }

  @Get('template/stock-import')
  @Roles('admin', 'vendor')
  async downloadStockTemplate(
    @CurrentUser() user: UserInfo,
    @Res() res: Response,
  ) {
    const buffer = await this.excelService.exportStockTemplate(user);
    this.sendWorkbook(res, buffer, 'MIVA_Mau_NhapKho.xlsx');
  }

  @Post('import/stock')
  @Roles('admin', 'vendor')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_req, file, callback) => {
        const lower = (file.originalname || '').toLowerCase();
        if (!lower.endsWith('.xlsx')) {
          callback(
            new BadRequestException('Chỉ hỗ trợ file Excel định dạng .xlsx'),
            false,
          );
          return;
        }
        callback(null, true);
      },
    }),
  )
  async importStock(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: UserInfo,
  ) {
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
    return this.excelService.importStockFromExcel(file.buffer, user);
  }
}
