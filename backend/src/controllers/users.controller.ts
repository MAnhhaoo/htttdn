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

  uploadAvatar = (req: AppRequest, res: Response) => {
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (files.length === 0) {
      throw new BadRequestException('Vui lòng chọn một file ảnh');
    }
    assertValidImageMagicBytes(files[0].path);
    const url = `/uploads/avatars/${files[0].filename}`;
    res.status(201).json({
      url,
      urls: [url],
    });
  };

  getUsers = async (req: AppRequest, res: Response) => {
    const result = await this.usersService.getUsers(
      req.validatedQuery as GetUsersPaginationDto,
    );
    res.status(200).json(result);
  };

  createUser = async (req: AppRequest, res: Response) => {
    const result = await this.usersService.createUser(
      req.body as CreateUserDto,
    );
    res.status(201).json(result);
  };

  getProfile = async (req: AppRequest, res: Response) => {
    const result = await this.usersService.getUser(req.user!.userID);
    res.status(200).json(result);
  };

  updateProfile = async (req: AppRequest, res: Response) => {
    const result = await this.usersService.updateUser(
      req.user!.userID,
      req.body as UpdateUserProfileDto,
      req.user,
    );
    res.status(200).json(result);
  };

  getUser = async (req: AppRequest, res: Response) => {
    const result = await this.usersService.getUser(String(req.params.id));
    res.status(200).json(result);
  };

  updateUser = async (req: AppRequest, res: Response) => {
    const result = await this.usersService.updateUser(
      String(req.params.id),
      req.body as UpdateUserDto,
      req.user,
    );
    res.status(200).json(result);
  };

  updateUserStatus = async (req: AppRequest, res: Response) => {
    const body = req.body as UpdateUserStatusDto;
    const result = await this.usersService.updateUserStatus(
      String(req.params.id),
      body.status,
      req.user,
    );
    res.status(200).json(result);
  };

  deleteUser = async (req: AppRequest, res: Response) => {
    const result = await this.usersService.deleteUser(
      String(req.params.id),
      req.user,
    );
    res.status(200).json(result);
  };
}
