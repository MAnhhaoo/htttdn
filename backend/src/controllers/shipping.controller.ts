import type { Response } from 'express';
import { ShippingService } from '../services/shipping/shipping.service';
import type { AppRequest } from '../types/auth.types';
import type {
  AssignCarrierDto,
  GetShipmentsQueryDto,
  UpdateShipmentStatusDto,
} from '../validators/shipping.validator';

export class ShippingController {
  constructor(private readonly shippingService: ShippingService) {}

  listShipments = async (req: AppRequest, res: Response) => {
    const result = await this.shippingService.listShipments(
      req.validatedQuery as GetShipmentsQueryDto,
      req.user,
    );
    res.status(200).json(result);
  };

  getShipment = async (req: AppRequest, res: Response) => {
    const result = await this.shippingService.getShipmentById(
      String(req.params.id),
      req.user,
    );
    res.status(200).json(result);
  };

  updateStatus = async (req: AppRequest, res: Response) => {
    const result = await this.shippingService.updateShipmentStatus(
      String(req.params.id),
      req.body as UpdateShipmentStatusDto,
      req.user!,
    );
    res.status(200).json(result);
  };

  assignCarrier = async (req: AppRequest, res: Response) => {
    const result = await this.shippingService.assignCarrier(
      String(req.params.id),
      req.body as AssignCarrierDto,
      req.user!,
    );
    res.status(200).json(result);
  };

  randomAssignCarrier = async (req: AppRequest, res: Response) => {
    const result = await this.shippingService.randomAssignCarrier(
      String(req.params.id),
      req.user!,
    );
    res.status(201).json(result);
  };

  randomAssignAll = async (req: AppRequest, res: Response) => {
    const result = await this.shippingService.randomAssignAll(req.user!);
    res.status(201).json(result);
  };
}
