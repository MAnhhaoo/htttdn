import type { Response } from 'express';
import { AdminsService } from '../services/admins/admins.service';
import type { AppRequest } from '../types/auth.types';
import type {
  GetAdminsPaginationDto,
  UpdateAdminDto,
  UpdateAdminProfileDto,
} from '../validators/admin.validator';

export class AdminsController {
  constructor(private readonly adminsService: AdminsService) {}

  // Lấy danh sách tài khoản Quản trị viên có phân trang và tìm kiếm
  getAdmins = async (req: AppRequest, res: Response) => {
    const result = await this.adminsService.getAdmins(
      req.validatedQuery as GetAdminsPaginationDto,
    );
    // Trả về mã 200 kèm danh sách Admin phân trang
    res.status(200).json(result);
  };

  // Lấy hồ sơ của Quản trị viên đang đăng nhập
  getProfile = async (req: AppRequest, res: Response) => {
    const result = await this.adminsService.getAdmin({ id: req.user!.userID });
    // Trả về mã 200 kèm thông tin hồ sơ Admin
    res.status(200).json(result);
  };

  // Quản trị viên tự cập nhật hồ sơ cá nhân của mình
  updateProfile = async (req: AppRequest, res: Response) => {
    const result = await this.adminsService.updateAdmin({
      where: { id: req.user!.userID },
      data: req.body as UpdateAdminProfileDto,
      currentUser: req.user!,
    });
    // Trả về mã 200 kèm hồ sơ Admin sau khi cập nhật
    res.status(200).json(result);
  };

  // Xem chi tiết một tài khoản Admin theo ID
  getAdmin = async (req: AppRequest, res: Response) => {
    const result = await this.adminsService.getAdmin({
      id: String(req.params.id),
    });
    // Trả về mã 200 kèm thông tin Admin
    res.status(200).json(result);
  };

  // Cập nhật thông tin hoặc trạng thái một tài khoản Admin theo ID
  updateAdmin = async (req: AppRequest, res: Response) => {
    const result = await this.adminsService.updateAdmin({
      where: { id: String(req.params.id) },
      data: req.body as UpdateAdminDto,
      currentUser: req.user!,
    });
    // Trả về mã 200 kèm bản ghi Admin sau khi cập nhật
    res.status(200).json(result);
  };

  // Khóa tài khoản Admin theo ID (có kiểm tra chống tự khóa / chống khóa Admin cuối cùng)
  deleteAdmin = async (req: AppRequest, res: Response) => {
    const result = await this.adminsService.deleteAdmin(
      { id: String(req.params.id) },
      req.user,
    );
    // Trả về mã 200 kèm kết quả khóa tài khoản Admin
    res.status(200).json(result);
  };
}
