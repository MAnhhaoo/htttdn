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

  // Lấy các chương trình khuyến mãi 3 tầng đang kích hoạt cho trang mua sắm (công khai)
  getActive = async (req: AppRequest, res: Response) => {
    const query = req.validatedQuery as GetActivePromotionsQueryDto;
    const result = await this.promotionsService.getActiveCatalogPromotions(
      query.productIds,
    );
    // Trả về mã 200 kèm mức giảm giá sản phẩm và bậc giảm theo hóa đơn đang áp dụng
    res.status(200).json(result);
  };

  // Lấy danh sách đợt khuyến mãi theo năm/trạng thái/từ khóa
  list = async (req: AppRequest, res: Response) => {
    const result = await this.promotionsService.listCampaigns(
      req.validatedQuery as GetPromotionsQueryDto,
    );
    // Trả về mã 200 kèm danh sách các chiến dịch khuyến mãi
    res.status(200).json(result);
  };

  // Xem chi tiết một chiến dịch khuyến mãi theo ID
  getById = async (req: AppRequest, res: Response) => {
    const result = await this.promotionsService.getCampaignById(
      String(req.params.id),
    );
    // Trả về mã 200 kèm chi tiết chiến dịch (giảm giá SP, bậc hóa đơn, voucher liên kết)
    res.status(200).json(result);
  };

  // Admin tạo mới chiến dịch khuyến mãi 3 tầng
  create = async (req: AppRequest, res: Response) => {
    const result = await this.promotionsService.createCampaign(
      req.body as CreatePromotionCampaignDto,
      req.user!.userID,
    );
    // Trả về mã 201 kèm chiến dịch khuyến mãi vừa tạo
    res.status(201).json(result);
  };

  // Admin cập nhật nội dung chiến dịch khuyến mãi theo ID
  update = async (req: AppRequest, res: Response) => {
    const result = await this.promotionsService.updateCampaign(
      String(req.params.id),
      req.body as UpdatePromotionCampaignDto,
    );
    // Trả về mã 200 kèm chiến dịch sau khi cập nhật
    res.status(200).json(result);
  };

  // Admin bật hoặc tắt trạng thái hoạt động (isActive) của chiến dịch khuyến mãi
  toggle = async (req: AppRequest, res: Response) => {
    const dto = req.body as TogglePromotionCampaignDto;
    const result = await this.promotionsService.toggleActive(
      String(req.params.id),
      dto.isActive,
    );
    // Trả về mã 200 kèm chiến dịch với trạng thái bật/tắt mới
    res.status(200).json(result);
  };

  // Admin xóa mềm chiến dịch khuyến mãi theo ID
  remove = async (req: AppRequest, res: Response) => {
    const result = await this.promotionsService.removeCampaign(
      String(req.params.id),
    );
    // Trả về mã 200 kèm kết quả xác nhận đã xóa chiến dịch
    res.status(200).json(result);
  };
}
