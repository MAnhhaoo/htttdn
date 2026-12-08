import type { Response } from 'express';
import { VouchersService } from '../services/vouchers/vouchers.service';
import type { AppRequest } from '../types/auth.types';
import type {
  CatalogOffersDto,
  CreateVoucherDto,
  ExtendVoucherDto,
  PreviewVoucherDto,
  UpdateVoucherDto,
  VoucherStatusDto,
} from '../validators/voucher.validator';

export class VouchersController {
  constructor(private readonly vouchersService: VouchersService) {}

  // Lấy danh sách ưu đãi voucher đang áp dụng cho nhóm sản phẩm (hiển thị trên thẻ sản phẩm)
  catalog = async (req: AppRequest, res: Response) => {
    const query = req.validatedQuery as CatalogOffersDto;
    const result = await this.vouchersService.catalogOffers(query.productIds);
    // Trả về mã 200 kèm danh sách voucher khả dụng theo từng sản phẩm
    res.status(200).json(result);
  };

  // Admin (voucher toàn sàn) hoặc Vendor (voucher của shop) tạo mã giảm giá mới
  create = async (req: AppRequest, res: Response) => {
    const result = await this.vouchersService.create(
      req.body as CreateVoucherDto,
      req.user!,
    );
    // Trả về mã 201 kèm thông tin voucher vừa tạo
    res.status(201).json(result);
  };

  // Tính thử số tiền được giảm khi áp dụng tối đa 2 mã voucher (1 shop + 1 sàn)
  preview = async (req: AppRequest, res: Response) => {
    const result = await this.vouchersService.preview(
      req.body as PreviewVoucherDto,
      req.user!.userID,
    );
    // Trả về mã 201 kèm chi tiết mức giảm giá dự kiến
    res.status(201).json(result);
  };

  // Lấy danh sách voucher do chính tài khoản Admin/Vendor hiện tại tạo ra
  getMine = async (req: AppRequest, res: Response) => {
    const result = await this.vouchersService.getMine(req.user!.userID);
    // Trả về mã 200 kèm mảng voucher của người tạo
    res.status(200).json(result);
  };

  // Admin xem toàn bộ danh sách voucher của cả sàn và các shop
  getAll = async (_req: AppRequest, res: Response) => {
    const result = await this.vouchersService.getAll();
    // Trả về mã 200 kèm toàn bộ danh sách voucher
    res.status(200).json(result);
  };

  // Lấy danh sách voucher đang còn hiệu lực để hiển thị trong ví voucher của khách hàng
  getAvailable = async (_req: AppRequest, res: Response) => {
    const result = await this.vouchersService.getAvailable();
    // Trả về mã 200 kèm các voucher có thể sử dụng
    res.status(200).json(result);
  };

  // Xem thống kê chi tiết các lượt đã sử dụng của một mã voucher (ẩn PII khách với Vendor)
  getUsage = async (req: AppRequest, res: Response) => {
    const result = await this.vouchersService.getUsageDetail(
      String(req.params.id),
      req.user!,
    );
    // Trả về mã 200 kèm chi tiết lượt dùng voucher
    res.status(200).json(result);
  };

  // Xem chi tiết thông tin cấu hình của một mã voucher theo ID
  getById = async (req: AppRequest, res: Response) => {
    const result = await this.vouchersService.getById(
      String(req.params.id),
      req.user!,
    );
    // Trả về mã 200 kèm thông tin voucher
    res.status(200).json(result);
  };

  // Cập nhật thông tin mã voucher theo ID
  update = async (req: AppRequest, res: Response) => {
    const result = await this.vouchersService.update(
      String(req.params.id),
      req.body as UpdateVoucherDto,
      req.user!,
    );
    // Trả về mã 200 kèm voucher sau khi cập nhật
    res.status(200).json(result);
  };

  // Gia hạn ngày kết thúc (endDate) cho một mã voucher
  extend = async (req: AppRequest, res: Response) => {
    const dto = req.body as ExtendVoucherDto;
    const result = await this.vouchersService.extend(
      String(req.params.id),
      dto.endDate,
      req.user!,
    );
    // Trả về mã 200 kèm voucher đã được gia hạn
    res.status(200).json(result);
  };

  // Đổi trạng thái kích hoạt/tạm dừng của mã voucher
  setStatus = async (req: AppRequest, res: Response) => {
    const dto = req.body as VoucherStatusDto;
    const user = req.user!;
    const result = await this.vouchersService.setStatus(
      String(req.params.id),
      dto.status,
      user,
      user.role === 'admin',
    );
    // Trả về mã 200 kèm voucher đã đổi trạng thái
    res.status(200).json(result);
  };

  // Xóa mềm một mã voucher theo ID
  remove = async (req: AppRequest, res: Response) => {
    const result = await this.vouchersService.remove(
      String(req.params.id),
      req.user!,
    );
    // Trả về mã 200 kèm kết quả xác nhận đã xóa voucher
    res.status(200).json(result);
  };
}
