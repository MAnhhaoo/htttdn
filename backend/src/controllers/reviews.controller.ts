import type { Response } from 'express';
import { ReviewsService } from '../services/reviews/reviews.service';
import type { AppRequest } from '../types/auth.types';
import type {
  CreateReviewDto,
  GetReviewsPaginationDto,
  UpdateReviewDto,
} from '../validators/review.validator';

export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  list = async (req: AppRequest, res: Response) => {
    const result = await this.reviewsService.listByProduct(
      String(req.params.productId),
    );
    res.status(200).json(result);
  };

  listForVendor = async (req: AppRequest, res: Response) => {
    const summaryOnly = req.query.summaryOnly === 'true';
    const result = await this.reviewsService.listForVendor(
      req.user!.userID,
      summaryOnly,
    );
    res.status(200).json(result);
  };

  listAll = async (req: AppRequest, res: Response) => {
    const result = await this.reviewsService.listAll(
      req.validatedQuery as GetReviewsPaginationDto,
    );
    res.status(200).json(result);
  };

  create = async (req: AppRequest, res: Response) => {
    const result = await this.reviewsService.create(
      req.user!.userID,
      req.body as CreateReviewDto,
    );
    res.status(201).json(result);
  };

  moderateRemove = async (req: AppRequest, res: Response) => {
    const result = await this.reviewsService.moderateRemove(
      String(req.params.id),
    );
    res.status(200).json(result);
  };

  update = async (req: AppRequest, res: Response) => {
    const result = await this.reviewsService.update(
      req.user!.userID,
      String(req.params.id),
      req.body as UpdateReviewDto,
    );
    res.status(200).json(result);
  };

  remove = async (req: AppRequest, res: Response) => {
    const result = await this.reviewsService.remove(
      req.user!.userID,
      String(req.params.id),
    );
    res.status(200).json(result);
  };
}
