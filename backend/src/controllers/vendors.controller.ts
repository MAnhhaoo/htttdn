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

  getVendors = async (req: AppRequest, res: Response) => {
    const result = await this.vendorsService.getVendors(
      req.validatedQuery as GetVendorsPaginationDto,
    );
    res.status(200).json(result);
  };

  getProfile = async (req: AppRequest, res: Response) => {
    const result = await this.vendorsService.getVendor(
      { id: req.user!.userID },
      { maskCustomerPii: true },
    );
    res.status(200).json(result);
  };

  updateProfile = async (req: AppRequest, res: Response) => {
    const result = await this.vendorsService.updateVendor({
      where: { id: req.user!.userID },
      data: req.body as UpdateVendorProfileDto,
    });
    res.status(200).json(result);
  };

  getSubscriptionMe = async (req: AppRequest, res: Response) => {
    const result = await this.vendorsService.getSubscriptionMe(
      req.user!.userID,
    );
    res.status(200).json(result);
  };

  renewSubscription = async (req: AppRequest, res: Response) => {
    const body = req.body as RenewSubscriptionDto;
    const result = await this.vendorsService.renewSubscription(
      req.user!.userID,
      body?.plan || '1_year',
    );
    res.status(201).json(result);
  };

  getRegistrations = async (req: AppRequest, res: Response) => {
    const query = req.query as {
      page?: number;
      itemPerPage?: number;
      tab?: string;
      search?: string;
    };
    const result = await this.vendorsService.getRegistrations(query, req.user);
    res.status(200).json(result);
  };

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
    res.status(200).json(result);
  };

  rejectRegistration = async (req: AppRequest, res: Response) => {
    const body = req.body as RejectRegistrationDto;
    const result = await this.vendorsService.rejectRegistration(
      String(req.params.id),
      req.user!,
      body?.reason || '',
    );
    res.status(200).json(result);
  };

  getPublicVendorProfile = async (req: AppRequest, res: Response) => {
    const result = await this.vendorsService.getPublicVendorProfile(
      String(req.params.id),
    );
    res.status(200).json(result);
  };

  getVendor = async (req: AppRequest, res: Response) => {
    const result = await this.vendorsService.getVendor({
      id: String(req.params.id),
    });
    res.status(200).json(result);
  };

  updateVendor = async (req: AppRequest, res: Response) => {
    const result = await this.vendorsService.updateVendor({
      where: { id: String(req.params.id) },
      data: req.body as UpdateVendorDto,
    });
    res.status(200).json(result);
  };

  deleteVendor = async (req: AppRequest, res: Response) => {
    const result = await this.vendorsService.deleteVendor({
      id: String(req.params.id),
    });
    res.status(200).json(result);
  };
}
