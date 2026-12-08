import type { Response } from 'express';
import { BadRequestException } from '../errors/http.error';
import { UsersService } from '../services/users/users.service';
import type { AppRequest } from '../types/auth.types';
import { assertValidImageMagicBytes } from '../utils/upload-image.util';
import type {
  CreateUserDto,
  GetUsersPaginationDto,
  UpdateUserDto,
  UpdateUserProfileDto,
  UpdateUserStatusDto,
} from '../validators/user.validator';

export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // Tải ảnh đại diện (avatar) lên máy chủ và kiểm tra magic-bytes đúng chuẩn ảnh
  uploadAvatar = (req: AppRequest, res: Response) => {
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (files.length === 0) {
      throw new BadRequestException('Vui lòng chọn một file ảnh');
    }
    assertValidImageMagicBytes(files[0].path);
    const url = `/uploads/avatars/${files[0].filename}`;
    // Trả về mã 201 kèm đường dẫn ảnh đại diện vừa lưu
    res.status(201).json({
      url,
      urls: [url],
    });
  };

  // Admin lấy danh sách tài khoản tập trung (lọc theo role, status, tìm kiếm, phân trang)
  getUsers = async (req: AppRequest, res: Response) => {
    const result = await this.usersService.getUsers(
      req.validatedQuery as GetUsersPaginationDto,
    );
    // Trả về mã 200 kèm danh sách tài khoản phân trang (đã loại bỏ password)
    res.status(200).json(result);
  };

  // Admin tạo mới một tài khoản theo vai trò được chọn
  createUser = async (req: AppRequest, res: Response) => {
    const result = await this.usersService.createUser(
      req.body as CreateUserDto,
    );
    // Trả về mã 201 kèm thông tin tài khoản vừa tạo
    res.status(201).json(result);
  };

  // Người dùng đang đăng nhập lấy thông tin hồ sơ cá nhân của chính mình
  getProfile = async (req: AppRequest, res: Response) => {
    const result = await this.usersService.getUser(req.user!.userID);
    // Trả về mã 200 kèm thông tin hồ sơ cá nhân
    res.status(200).json(result);
  };

  // Người dùng tự cập nhật thông tin hồ sơ cá nhân (không được tự đổi quyền/trạng thái)
  updateProfile = async (req: AppRequest, res: Response) => {
    const result = await this.usersService.updateUser(
      req.user!.userID,
      req.body as UpdateUserProfileDto,
      req.user,
    );
    // Trả về mã 200 kèm hồ sơ sau khi cập nhật
    res.status(200).json(result);
  };

  // Admin xem chi tiết một tài khoản bất kỳ theo ID
  getUser = async (req: AppRequest, res: Response) => {
    const result = await this.usersService.getUser(String(req.params.id));
    // Trả về mã 200 kèm thông tin chi tiết tài khoản
    res.status(200).json(result);
  };

  // Admin cập nhật thông tin tài khoản theo ID
  updateUser = async (req: AppRequest, res: Response) => {
    const result = await this.usersService.updateUser(
      String(req.params.id),
      req.body as UpdateUserDto,
      req.user,
    );
    // Trả về mã 200 kèm tài khoản đã cập nhật
    res.status(200).json(result);
  };

  // Admin khóa (inactive) hoặc mở khóa (active) tài khoản theo ID
  updateUserStatus = async (req: AppRequest, res: Response) => {
    const body = req.body as UpdateUserStatusDto;
    const result = await this.usersService.updateUserStatus(
      String(req.params.id),
      body.status,
      req.user,
    );
    // Trả về mã 200 kèm tài khoản với trạng thái mới
    res.status(200).json(result);
  };

  // Admin xóa mềm và vô hiệu hóa tài khoản theo ID
  deleteUser = async (req: AppRequest, res: Response) => {
    const result = await this.usersService.deleteUser(
      String(req.params.id),
      req.user,
    );
    // Trả về mã 200 kèm tài khoản đã được đánh dấu vô hiệu hóa
    res.status(200).json(result);
  };
}
