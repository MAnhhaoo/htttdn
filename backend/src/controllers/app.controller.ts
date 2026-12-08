import type { Response } from 'express';
import { AppService } from '../services/app.service';
import type { AppRequest } from '../types/auth.types';

export class AppController {
  constructor(private readonly appService: AppService) {}

  getHealth = async (_req: AppRequest, res: Response) => {
    const result = await this.appService.getHealth();
    res.status(200).json(result);
  };

  getHello = (_req: AppRequest, res: Response) => {
    res.status(200).send(this.appService.getHello());
  };
}
