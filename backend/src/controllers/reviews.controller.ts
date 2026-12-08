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

  // Lấy toàn bộ đánh giá công khai của một sản phẩm theo productId
  list = async (req: AppRequest, res: Response) => {
    const result = await this.reviewsService.listByProduct(
      String(req.params.productId),
    );
    // Trả về mã 200 kèm danh sách đánh giá của sản phẩm
    res.status(200).json(result);
  };

  // Vendor xem danh sách đánh giá (hoặc thống kê tóm tắt) cho các sản phẩm thuộc gian hàng mình
  listForVendor = async (req: AppRequest, res: Response) => {
    const summaryOnly = req.query.summaryOnly === 'true';
    const result = await this.reviewsService.listForVendor(
      req.user!.userID,
      summaryOnly,
    );
    // Trả về mã 200 kèm đánh giá của gian hàng
    res.status(200).json(result);
  };

  // Admin xem toàn bộ đánh giá trên sàn (có phân trang) để kiểm duyệt
  listAll = async (req: AppRequest, res: Response) => {
    const result = await this.reviewsService.listAll(
      req.validatedQuery as GetReviewsPaginationDto,
    );
    // Trả về mã 200 kèm danh sách đánh giá phân trang
    res.status(200).json(result);
  };

  // Khách hàng gửi đánh giá (số sao + nội dung) cho sản phẩm trong đơn đã hoàn tất
  create = async (req: AppRequest, res: Response) => {
    const result = await this.reviewsService.create(
      req.user!.userID,
      req.body as CreateReviewDto,
    );
    // Trả về mã 201 kèm bản ghi đánh giá vừa tạo
    res.status(201).json(result);
  };

  // Admin xóa mềm đánh giá vi phạm quy chuẩn cộng đồng
  moderateRemove = async (req: AppRequest, res: Response) => {
    const result = await this.reviewsService.moderateRemove(
      String(req.params.id),
    );
    // Trả về mã 200 kèm kết quả xác nhận đã gỡ đánh giá
    res.status(200).json(result);
  };

  // Khách hàng chỉnh sửa đánh giá của chính mình
  update = async (req: AppRequest, res: Response) => {
    const result = await this.reviewsService.update(
      req.user!.userID,
      String(req.params.id),
      req.body as UpdateReviewDto,
    );
    // Trả về mã 200 kèm đánh giá sau khi cập nhật
    res.status(200).json(result);
  };

  // Khách hàng xóa đánh giá của chính mình
  remove = async (req: AppRequest, res: Response) => {
    const result = await this.reviewsService.remove(
      req.user!.userID,
      String(req.params.id),
    );
    // Trả về mã 200 kèm kết quả xác nhận đã xóa đánh giá
    res.status(200).json(result);
  };
}
