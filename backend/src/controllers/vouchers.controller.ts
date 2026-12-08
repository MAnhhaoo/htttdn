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

  catalog = async (req: AppRequest, res: Response) => {
    const query = req.validatedQuery as CatalogOffersDto;
    const result = await this.vouchersService.catalogOffers(query.productIds);
    res.status(200).json(result);
  };

  create = async (req: AppRequest, res: Response) => {
    const result = await this.vouchersService.create(
      req.body as CreateVoucherDto,
      req.user!,
    );
    res.status(201).json(result);
  };

  preview = async (req: AppRequest, res: Response) => {
    const result = await this.vouchersService.preview(
      req.body as PreviewVoucherDto,
      req.user!.userID,
    );
    res.status(201).json(result);
  };

  getMine = async (req: AppRequest, res: Response) => {
    const result = await this.vouchersService.getMine(req.user!.userID);
    res.status(200).json(result);
  };

  getAll = async (_req: AppRequest, res: Response) => {
    const result = await this.vouchersService.getAll();
    res.status(200).json(result);
  };

  getAvailable = async (_req: AppRequest, res: Response) => {
    const result = await this.vouchersService.getAvailable();
    res.status(200).json(result);
  };

  getUsage = async (req: AppRequest, res: Response) => {
    const result = await this.vouchersService.getUsageDetail(
      String(req.params.id),
      req.user!,
    );
    res.status(200).json(result);
  };

  getById = async (req: AppRequest, res: Response) => {
    const result = await this.vouchersService.getById(
      String(req.params.id),
      req.user!,
    );
    res.status(200).json(result);
  };

  update = async (req: AppRequest, res: Response) => {
    const result = await this.vouchersService.update(
      String(req.params.id),
      req.body as UpdateVoucherDto,
      req.user!,
    );
    res.status(200).json(result);
  };

  extend = async (req: AppRequest, res: Response) => {
    const dto = req.body as ExtendVoucherDto;
    const result = await this.vouchersService.extend(
      String(req.params.id),
      dto.endDate,
      req.user!,
    );
    res.status(200).json(result);
  };

  setStatus = async (req: AppRequest, res: Response) => {
    const dto = req.body as VoucherStatusDto;
    const user = req.user!;
    const result = await this.vouchersService.setStatus(
      String(req.params.id),
      dto.status,
      user,
      user.role === 'admin',
    );
    res.status(200).json(result);
  };

  remove = async (req: AppRequest, res: Response) => {
    const result = await this.vouchersService.remove(
      String(req.params.id),
      req.user!,
    );
    res.status(200).json(result);
  };
}
