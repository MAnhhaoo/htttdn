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

  getAdmins = async (req: AppRequest, res: Response) => {
    const result = await this.adminsService.getAdmins(
      req.validatedQuery as GetAdminsPaginationDto,
    );
    res.status(200).json(result);
  };

  getProfile = async (req: AppRequest, res: Response) => {
    const result = await this.adminsService.getAdmin({ id: req.user!.userID });
    res.status(200).json(result);
  };

  updateProfile = async (req: AppRequest, res: Response) => {
    const result = await this.adminsService.updateAdmin({
      where: { id: req.user!.userID },
      data: req.body as UpdateAdminProfileDto,
      currentUser: req.user!,
    });
    res.status(200).json(result);
  };

  getAdmin = async (req: AppRequest, res: Response) => {
    const result = await this.adminsService.getAdmin({
      id: String(req.params.id),
    });
    res.status(200).json(result);
  };

  updateAdmin = async (req: AppRequest, res: Response) => {
    const result = await this.adminsService.updateAdmin({
      where: { id: String(req.params.id) },
      data: req.body as UpdateAdminDto,
      currentUser: req.user!,
    });
    res.status(200).json(result);
  };

  deleteAdmin = async (req: AppRequest, res: Response) => {
    const result = await this.adminsService.deleteAdmin(
      { id: String(req.params.id) },
      req.user,
    );
    res.status(200).json(result);
  };
}
