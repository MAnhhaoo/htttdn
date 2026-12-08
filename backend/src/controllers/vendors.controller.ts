import type { Response } from 'express';
import { VendorsService } from '../services/vendors/vendors.service';
import type { AppRequest } from '../types/auth.types';
import type {
  ApproveRegistrationDto,
  GetVendorsPaginationDto,
  RejectRegistrationDto,
  RenewSubscriptionDto,
  UpdateVendorDto,
  UpdateVendorProfileDto,
} from '../validators/vendor.validator';

export class VendorsController {
  constructor(private readonly vendorsService: VendorsService) {}

  // Admin lấy danh sách toàn bộ gian hàng (Vendor) có phân trang và lọc trạng thái
  getVendors = async (req: AppRequest, res: Response) => {
    const result = await this.vendorsService.getVendors(
      req.validatedQuery as GetVendorsPaginationDto,
    );
    // Trả về mã 200 kèm danh sách gian hàng phân trang
    res.status(200).json(result);
  };

  // Vendor lấy hồ sơ gian hàng của chính mình (che thông tin PII khách hàng nếu có)
  getProfile = async (req: AppRequest, res: Response) => {
    const result = await this.vendorsService.getVendor(
      { id: req.user!.userID },
      { maskCustomerPii: true },
    );
    // Trả về mã 200 kèm hồ sơ gian hàng hiện tại
    res.status(200).json(result);
  };

  // Vendor tự cập nhật thông tin cửa hàng (tên shop, địa chỉ, mã số thuế, ảnh đại diện)
  updateProfile = async (req: AppRequest, res: Response) => {
    const result = await this.vendorsService.updateVendor({
      where: { id: req.user!.userID },
      data: req.body as UpdateVendorProfileDto,
    });
    // Trả về mã 200 kèm thông tin gian hàng sau khi cập nhật
    res.status(200).json(result);
  };

  // Vendor xem thông tin gói đăng ký kinh doanh và ngày hết hạn của gian hàng
  getSubscriptionMe = async (req: AppRequest, res: Response) => {
    const result = await this.vendorsService.getSubscriptionMe(
      req.user!.userID,
    );
    // Trả về mã 200 kèm trạng thái gói dịch vụ và số ngày còn lại
    res.status(200).json(result);
  };

  // Vendor gửi yêu cầu gia hạn gói kinh doanh (1 năm hoặc 2 năm) chờ Admin duyệt
  renewSubscription = async (req: AppRequest, res: Response) => {
    const body = req.body as RenewSubscriptionDto;
    const result = await this.vendorsService.renewSubscription(
      req.user!.userID,
      body?.plan || '1_year',
    );
    // Trả về mã 201 kèm trạng thái yêu cầu gia hạn vừa ghi nhận
    res.status(201).json(result);
  };

  // Admin/Nhân viên xem danh sách hồ sơ đăng ký mở gian hàng và yêu cầu gia hạn
  getRegistrations = async (req: AppRequest, res: Response) => {
    const query = req.query as {
      page?: number;
      itemPerPage?: number;
      tab?: string;
      search?: string;
    };
    const result = await this.vendorsService.getRegistrations(query, req.user);
    // Trả về mã 200 kèm danh sách hồ sơ đăng ký/gia hạn phân trang
    res.status(200).json(result);
  };

  // Admin/Nhân viên phê duyệt hồ sơ đăng ký mới hoặc gia hạn gói của Vendor
  approveRegistration = async (req: AppRequest, res: Response) => {
    const body = req.body as ApproveRegistrationDto;
    const result = await this.vendorsService.approveRegistration(
      String(req.params.id),
      req.user!,
      {
        ...body,
        note: body?.note ?? undefined,
      },
    );
    // Trả về mã 200 kèm thông tin gian hàng đã được phê duyệt
    res.status(200).json(result);
  };

  // Admin/Nhân viên từ chối hồ sơ đăng ký mới hoặc yêu cầu gia hạn kèm lý do
  rejectRegistration = async (req: AppRequest, res: Response) => {
    const body = req.body as RejectRegistrationDto;
    const result = await this.vendorsService.rejectRegistration(
      String(req.params.id),
      req.user!,
      body?.reason || '',
    );
    // Trả về mã 200 kèm thông tin gian hàng đã cập nhật trạng thái từ chối
    res.status(200).json(result);
  };

  // Lấy trang thông tin công khai của gian hàng cho khách mua sắm xem
  getPublicVendorProfile = async (req: AppRequest, res: Response) => {
    const result = await this.vendorsService.getPublicVendorProfile(
      String(req.params.id),
    );
    // Trả về mã 200 kèm thông tin shop, số lượng sản phẩm và đánh giá trung bình
    res.status(200).json(result);
  };

  // Admin xem chi tiết một gian hàng theo ID
  getVendor = async (req: AppRequest, res: Response) => {
    const result = await this.vendorsService.getVendor({
      id: String(req.params.id),
    });
    // Trả về mã 200 kèm thông tin chi tiết gian hàng
    res.status(200).json(result);
  };

  // Admin cập nhật thông tin hoặc khóa/mở khóa gian hàng theo ID
  updateVendor = async (req: AppRequest, res: Response) => {
    const result = await this.vendorsService.updateVendor({
      where: { id: String(req.params.id) },
      data: req.body as UpdateVendorDto,
    });
    // Trả về mã 200 kèm gian hàng sau khi cập nhật
    res.status(200).json(result);
  };

  // Admin khóa tài khoản gian hàng theo ID
  deleteVendor = async (req: AppRequest, res: Response) => {
    const result = await this.vendorsService.deleteVendor({
      id: String(req.params.id),
    });
    // Trả về mã 200 kèm kết quả khóa gian hàng
    res.status(200).json(result);
  };
}
