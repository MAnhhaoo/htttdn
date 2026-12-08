import { NotFoundException } from '../../errors/http.error';
import { PrismaBaseService } from '../../models/base.model';
import { PrismaService } from '../../config/database.config';
import {
  CreateAddressDto,
  UpdateAddressDto,
} from '../../validators/address.validator';

// Service xử lý nghiệp vụ quản lý sổ địa chỉ giao hàng của khách hàng
export class AddressesService extends PrismaBaseService<'clientAddress'> {
  constructor(prismaService: PrismaService) {
    super(prismaService, 'clientAddress');
  }

  // Tạo địa chỉ giao hàng mới cho khách hàng
  async createAddress(clientId: string, data: CreateAddressDto) {
    // Nếu địa chỉ mới được đặt làm mặc định thì bỏ cờ mặc định của các địa chỉ cũ
    if (data.isDefault) {
      await this.extended.updateMany({
        where: { clientId, deletedAt: null },
        data: { isDefault: false },
      });
    }

    // Trả về bản ghi địa chỉ vừa tạo trong cơ sở dữ liệu
    return this.extended.create({
      data: {
        ...data,
        clientId,
      },
    });
  }

  // Lấy toàn bộ danh sách địa chỉ của khách hàng (ưu tiên địa chỉ mặc định và mới nhất lên đầu)
  async getUserAddresses(clientId: string) {
    // Trả về mảng danh sách địa chỉ giao hàng của khách hàng
    return this.extended.findMany({
      where: { clientId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
  }

  // Lấy chi tiết một địa chỉ theo id và kiểm tra đúng chủ sở hữu
  async getAddress(clientId: string, id: string) {
    const address = await this.extended.findFirst({
      where: { id, clientId },
    });

    if (!address) {
      throw new NotFoundException('Address not found');
    }

    // Trả về thông tin chi tiết địa chỉ tìm thấy
    return address;
  }

  // Cập nhật thông tin một địa chỉ giao hàng của khách hàng
  async updateAddress(clientId: string, id: string, data: UpdateAddressDto) {
    // Kiểm tra địa chỉ tồn tại và thuộc về khách hàng trước khi sửa
    await this.getAddress(clientId, id);

    // Nếu cập nhật thành địa chỉ mặc định thì gỡ cờ mặc định khỏi các địa chỉ khác
    if (data.isDefault) {
      await this.extended.updateMany({
        where: { clientId, deletedAt: null, id: { not: id } },
        data: { isDefault: false },
      });
    }

    // Trả về bản ghi địa chỉ sau khi đã cập nhật
    return this.extended.update({
      where: { id },
      data,
    });
  }

  // Xóa mềm một địa chỉ giao hàng bằng cách ghi nhận thời điểm deletedAt
  async deleteAddress(clientId: string, id: string) {
    // Kiểm tra quyền sở hữu địa chỉ trước khi xóa
    await this.getAddress(clientId, id);

    // Trả về bản ghi địa chỉ đã được đánh dấu xóa mềm
    return this.extended.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
