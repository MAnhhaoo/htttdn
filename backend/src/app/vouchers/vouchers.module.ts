import { Module } from '@nestjs/common';

import { VouchersController } from './vouchers.controller';
import { VouchersService } from './vouchers.service';
import { RealtimeModule } from '../realtime/realtime.module';
import { PromotionsModule } from '../promotions/promotions.module';

@Module({
  imports: [RealtimeModule, PromotionsModule],
  controllers: [VouchersController],
  providers: [VouchersService],
  exports: [VouchersService],
})
export class VouchersModule {}
