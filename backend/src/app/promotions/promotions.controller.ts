import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { SkipAuth } from 'src/app/auth/auth.decorator';
import {
  User as CurrentUser,
  type UserInfo,
} from 'src/common/decorators/user.decorator';
import { Roles } from 'src/common/guards/access-control/roles.decorator';
import {
  CreatePromotionCampaignDto,
  GetActivePromotionsQueryDto,
  GetPromotionsQueryDto,
  TogglePromotionCampaignDto,
  UpdatePromotionCampaignDto,
} from './dto/promotion.dto';
import { PromotionsService } from './promotions.service';

@Controller('promotions')
export class PromotionsController {
  constructor(private readonly promotionsService: PromotionsService) {}

  @Get('active')
  @SkipAuth()
  getActive(@Query() query: GetActivePromotionsQueryDto) {
    return this.promotionsService.getActiveCatalogPromotions(query.productIds);
  }

  @Get()
  @Roles('admin', 'vendor')
  list(@Query() query: GetPromotionsQueryDto) {
    return this.promotionsService.listCampaigns(query);
  }

  @Get(':id')
  @Roles('admin', 'vendor')
  getById(@Param('id', ParseUUIDPipe) id: string) {
    return this.promotionsService.getCampaignById(id);
  }

  @Post()
  @Roles('admin')
  create(
    @Body() dto: CreatePromotionCampaignDto,
    @CurrentUser() user: UserInfo,
  ) {
    return this.promotionsService.createCampaign(dto, user.userID);
  }

  @Patch(':id')
  @Roles('admin')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePromotionCampaignDto,
  ) {
    return this.promotionsService.updateCampaign(id, dto);
  }

  @Patch(':id/toggle')
  @Roles('admin')
  toggle(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TogglePromotionCampaignDto,
  ) {
    return this.promotionsService.toggleActive(id, dto.isActive);
  }

  @Delete(':id')
  @Roles('admin')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.promotionsService.removeCampaign(id);
  }
}
