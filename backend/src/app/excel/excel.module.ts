import { Module } from '@nestjs/common';
import { PromotionsModule } from '../promotions/promotions.module';
import { ReportsModule } from '../reports/reports.module';
import { ExcelController } from './excel.controller';
import { ExcelService } from './excel.service';

@Module({
  imports: [ReportsModule, PromotionsModule],
  controllers: [ExcelController],
  providers: [ExcelService],
  exports: [ExcelService],
})
export class ExcelModule {}
