import type { Response } from 'express';
import { AddressesService } from '../services/addresses/addresses.service';
import type { AppRequest } from '../types/auth.types';
import type {
  CreateAddressDto,
  UpdateAddressDto,
} from '../validators/address.validator';

export class AddressesController {
  constructor(private readonly addressesService: AddressesService) {}

  // Tạo địa chỉ giao hàng mới cho người dùng hiện tại
  createAddress = async (req: AppRequest, res: Response) => {
    const result = await this.addressesService.createAddress(
      req.user!.userID,
      req.body as CreateAddressDto,
    );
    // Trả về mã 201 kèm bản ghi địa chỉ vừa tạo
    res.status(201).json(result);
  };

  // Lấy toàn bộ danh sách địa chỉ giao hàng của người dùng
  getUserAddresses = async (req: AppRequest, res: Response) => {
    const result = await this.addressesService.getUserAddresses(
      req.user!.userID,
    );
    // Trả về mã 200 kèm mảng địa chỉ (địa chỉ mặc định nằm đầu danh sách)
    res.status(200).json(result);
  };

  // Xem chi tiết một địa chỉ cụ thể theo ID
  getAddress = async (req: AppRequest, res: Response) => {
    const result = await this.addressesService.getAddress(
      req.user!.userID,
      String(req.params.id),
    );
    // Trả về mã 200 kèm chi tiết địa chỉ tìm được
    res.status(200).json(result);
  };

  // Cập nhật thông tin một địa chỉ nhận hàng theo ID
  updateAddress = async (req: AppRequest, res: Response) => {
    const result = await this.addressesService.updateAddress(
      req.user!.userID,
      String(req.params.id),
      req.body as UpdateAddressDto,
    );
    // Trả về mã 200 kèm bản ghi địa chỉ sau khi cập nhật
    res.status(200).json(result);
  };

  // Xóa mềm một địa chỉ nhận hàng khỏi sổ địa chỉ
  deleteAddress = async (req: AppRequest, res: Response) => {
    const result = await this.addressesService.deleteAddress(
      req.user!.userID,
      String(req.params.id),
    );
    // Trả về mã 200 kèm kết quả xác nhận đã xóa địa chỉ
    res.status(200).json(result);
  };
}
