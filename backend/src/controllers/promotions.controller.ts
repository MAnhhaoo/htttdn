import type { Response } from 'express';
import { PromotionsService } from '../services/promotions/promotions.service';
import type { AppRequest } from '../types/auth.types';
import type {
  CreatePromotionCampaignDto,
  GetActivePromotionsQueryDto,
  GetPromotionsQueryDto,
  TogglePromotionCampaignDto,
  UpdatePromotionCampaignDto,
} from '../validators/promotion.validator';

export class PromotionsController {
  constructor(private readonly promotionsService: PromotionsService) {}

  getActive = async (req: AppRequest, res: Response) => {
    const query = req.validatedQuery as GetActivePromotionsQueryDto;
    const result = await this.promotionsService.getActiveCatalogPromotions(
      query.productIds,
    );
    res.status(200).json(result);
  };

  list = async (req: AppRequest, res: Response) => {
    const result = await this.promotionsService.listCampaigns(
      req.validatedQuery as GetPromotionsQueryDto,
    );
    res.status(200).json(result);
  };

  getById = async (req: AppRequest, res: Response) => {
    const result = await this.promotionsService.getCampaignById(
      String(req.params.id),
    );
    res.status(200).json(result);
  };

  create = async (req: AppRequest, res: Response) => {
    const result = await this.promotionsService.createCampaign(
      req.body as CreatePromotionCampaignDto,
      req.user!.userID,
    );
    res.status(201).json(result);
  };

  update = async (req: AppRequest, res: Response) => {
    const result = await this.promotionsService.updateCampaign(
      String(req.params.id),
      req.body as UpdatePromotionCampaignDto,
    );
    res.status(200).json(result);
  };

  toggle = async (req: AppRequest, res: Response) => {
    const dto = req.body as TogglePromotionCampaignDto;
    const result = await this.promotionsService.toggleActive(
      String(req.params.id),
      dto.isActive,
    );
    res.status(200).json(result);
  };

  remove = async (req: AppRequest, res: Response) => {
    const result = await this.promotionsService.removeCampaign(
      String(req.params.id),
    );
    res.status(200).json(result);
  };
}
