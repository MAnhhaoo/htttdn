import type { Response } from 'express';
import { AppService } from '../services/app.service';
import type { AppRequest } from '../types/auth.types';

export class AppController {
  constructor(private readonly appService: AppService) {}

  // Kiểm tra sức khỏe server và trạng thái kết nối cơ sở dữ liệu PostgreSQL
  getHealth = async (_req: AppRequest, res: Response) => {
    const result = await this.appService.getHealth();
    // Trả về mã 200 kèm { status: 'ok', database: 'up', timestamp }
    res.status(200).json(result);
  };

  // Endpoint kiểm tra phản hồi mặc định của API gốc
  getHello = (_req: AppRequest, res: Response) => {
    // Trả về mã 200 kèm chuỗi lời chào
    res.status(200).send(this.appService.getHello());
  };
}
