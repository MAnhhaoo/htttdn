import type { Response } from 'express';
import { SurveysService } from '../services/surveys/surveys.service';
import type { AppRequest } from '../types/auth.types';
import type {
  CreateSurveyDto,
  ExtendSurveyDto,
  GetSurveyInboxQueryDto,
  GetSurveyResultsQueryDto,
  GetSurveysQueryDto,
  SubmitSurveyDto,
  SurveyStatusDto,
  UpdateSurveyDto,
} from '../validators/survey.validator';

export class SurveysController {
  constructor(private readonly surveysService: SurveysService) {}

  // Admin hoặc Vendor tạo chiến dịch khảo sát mới kèm bộ câu hỏi và phương án trả lời
  create = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.create(
      req.body as CreateSurveyDto,
      req.user!,
    );
    // Trả về mã 201 kèm thông tin khảo sát vừa tạo
    res.status(201).json(result);
  };

  // Lấy danh sách mẫu câu hỏi khảo sát dựng sẵn theo đối tượng mục tiêu
  getTemplates = (req: AppRequest, res: Response) => {
    const target =
      typeof req.query.target === 'string' ? req.query.target : undefined;
    // Trả về mã 200 kèm mảng mẫu khảo sát gợi ý
    res.status(200).json(this.surveysService.getTemplates(target));
  };

  // Lấy danh sách khảo sát do chính tài khoản Admin/Vendor hiện tại tạo
  listMine = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.listMine(
      req.user!,
      req.validatedQuery as GetSurveysQueryDto,
    );
    // Trả về mã 200 kèm danh sách khảo sát phân trang
    res.status(200).json(result);
  };

  // Admin xem toàn bộ chiến dịch khảo sát trên hệ thống
  listAll = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.listAll(
      req.validatedQuery as GetSurveysQueryDto,
    );
    // Trả về mã 200 kèm danh sách tất cả khảo sát phân trang
    res.status(200).json(result);
  };

  // Khách hàng/Vendor xem hộp thư lời mời làm khảo sát gửi tới mình
  listInbox = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.listInbox(
      req.user!,
      req.validatedQuery as GetSurveyInboxQueryDto,
    );
    // Trả về mã 200 kèm danh sách lời mời khảo sát trong hộp thư
    res.status(200).json(result);
  };

  // Xem chi tiết nội dung câu hỏi của một phiếu khảo sát trong hộp thư
  getInboxDetail = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.getInboxDetail(
      String(req.params.responseId),
      req.user!,
    );
    // Trả về mã 200 kèm chi tiết phiếu khảo sát và các câu hỏi
    res.status(200).json(result);
  };

  // Ghi nhận thời điểm người dùng mở xem phiếu khảo sát (openedAt)
  openResponse = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.openResponse(
      String(req.params.responseId),
      req.user!,
    );
    // Trả về mã 200 kèm phiếu khảo sát đã cập nhật trạng thái mở
    res.status(200).json(result);
  };

  // Nộp câu trả lời cho phiếu khảo sát trong hộp thư
  submitResponse = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.submitResponse(
      String(req.params.responseId),
      req.user!,
      req.body as SubmitSurveyDto,
    );
    // Trả về mã 201 kèm kết quả lưu bài trả lời khảo sát
    res.status(201).json(result);
  };

  // Bỏ qua (skip) một phiếu khảo sát trong hộp thư
  skipResponse = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.skipResponse(
      String(req.params.responseId),
      req.user!,
    );
    // Trả về mã 200 kèm phiếu khảo sát đã chuyển trạng thái skipped
    res.status(200).json(result);
  };

  // Lấy các khảo sát đang chờ trả lời gắn với một đơn hàng vừa đặt/hoàn tất
  listPendingForOrder = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.listPendingForOrder(
      String(req.params.orderId),
      req.user!.userID,
    );
    // Trả về mã 200 kèm danh sách khảo sát chờ điền của đơn hàng
    res.status(200).json(result);
  };

  // Xem chi tiết cấu hình khảo sát ở màn hình quản trị (Admin/Vendor)
  getManagementDetail = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.getManagementDetail(
      String(req.params.id),
      req.user!,
    );
    // Trả về mã 200 kèm cấu trúc câu hỏi và thông số chiến dịch
    res.status(200).json(result);
  };

  // Xem báo cáo thống kê tổng hợp kết quả trả lời của một chiến dịch khảo sát
  getResults = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.getResults(
      String(req.params.id),
      req.user!,
      req.validatedQuery as GetSurveyResultsQueryDto,
    );
    // Trả về mã 200 kèm tỷ lệ phản hồi và thống kê chi tiết từng câu hỏi
    res.status(200).json(result);
  };

  // Khách hàng xem lại phiếu khảo sát của mình gắn với một đơn hàng
  getMyResponse = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.getMyResponse(
      String(req.params.id),
      String(req.params.orderId),
      req.user!.userID,
    );
    // Trả về mã 200 kèm phiếu trả lời của khách hàng
    res.status(200).json(result);
  };

  // Khách hàng nộp bài khảo sát gắn với đơn hàng cụ thể
  submit = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.submit(
      String(req.params.id),
      String(req.params.orderId),
      req.user!.userID,
      req.body as SubmitSurveyDto,
    );
    // Trả về mã 201 kèm phiếu khảo sát đã nộp
    res.status(201).json(result);
  };

  // Khách hàng bỏ qua khảo sát gắn với đơn hàng cụ thể
  skip = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.skip(
      String(req.params.id),
      String(req.params.orderId),
      req.user!.userID,
    );
    // Trả về mã 200 kèm phiếu đã chuyển trạng thái skipped
    res.status(200).json(result);
  };

  // Gia hạn ngày kết thúc của chiến dịch khảo sát
  extend = async (req: AppRequest, res: Response) => {
    const dto = req.body as ExtendSurveyDto;
    const result = await this.surveysService.extend(
      String(req.params.id),
      dto.endDate,
      req.user!,
    );
    // Trả về mã 200 kèm khảo sát sau khi gia hạn
    res.status(200).json(result);
  };

  // Đổi trạng thái chiến dịch khảo sát (active / closed) và tự động phát lời mời khi mở
  changeStatus = async (req: AppRequest, res: Response) => {
    const dto = req.body as SurveyStatusDto;
    const result = await this.surveysService.changeStatus(
      String(req.params.id),
      dto.status,
      req.user!,
    );
    // Trả về mã 200 kèm khảo sát với trạng thái mới
    res.status(200).json(result);
  };

  // Cập nhật tiêu đề, mô tả hoặc danh sách câu hỏi của chiến dịch khảo sát
  update = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.update(
      String(req.params.id),
      req.body as UpdateSurveyDto,
      req.user!,
    );
    // Trả về mã 200 kèm khảo sát sau khi cập nhật
    res.status(200).json(result);
  };

  // Xóa mềm một chiến dịch khảo sát theo ID
  remove = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.remove(
      String(req.params.id),
      req.user!,
    );
    // Trả về mã 200 kèm kết quả xác nhận đã xóa khảo sát
    res.status(200).json(result);
  };
}
