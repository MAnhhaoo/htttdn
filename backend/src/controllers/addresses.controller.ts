import type { Response } from 'express';
import { AddressesService } from '../services/addresses/addresses.service';
import type { AppRequest } from '../types/auth.types';
import type {
  CreateAddressDto,
  UpdateAddressDto,
} from '../validators/address.validator';

export class AddressesController {
  constructor(private readonly addressesService: AddressesService) {}

  createAddress = async (req: AppRequest, res: Response) => {
    const result = await this.addressesService.createAddress(
      req.user!.userID,
      req.body as CreateAddressDto,
    );
    res.status(201).json(result);
  };

  getUserAddresses = async (req: AppRequest, res: Response) => {
    const result = await this.addressesService.getUserAddresses(
      req.user!.userID,
    );
    res.status(200).json(result);
  };

  getAddress = async (req: AppRequest, res: Response) => {
    const result = await this.addressesService.getAddress(
      req.user!.userID,
      String(req.params.id),
    );
    res.status(200).json(result);
  };

  updateAddress = async (req: AppRequest, res: Response) => {
    const result = await this.addressesService.updateAddress(
      req.user!.userID,
      String(req.params.id),
      req.body as UpdateAddressDto,
    );
    res.status(200).json(result);
  };

  deleteAddress = async (req: AppRequest, res: Response) => {
    const result = await this.addressesService.deleteAddress(
      req.user!.userID,
      String(req.params.id),
    );
    res.status(200).json(result);
  };
}
