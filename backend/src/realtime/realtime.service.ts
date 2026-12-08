import type { Namespace, Server } from 'socket.io';

type EmitterTarget = Server | Namespace;

// Dịch vụ phát sự kiện thời gian thực (Socket.IO) tới từng phòng (user, vendor, admin, employee, catalog)
export class RealtimeService {
  private server?: EmitterTarget;

  // Gắn namespace /realtime của Socket.IO để các service nghiệp vụ có thể emit sự kiện
  bind(server: EmitterTarget) {
    this.server = server;
  }

  // Gửi sự kiện realtime tới riêng 1 người dùng theo userId
  emitToUser(userId: string, event: string, payload: unknown) {
    this.server?.to(`user:${userId}`).emit(event, payload);
  }

  // Gửi sự kiện realtime tới riêng 1 gian hàng (Vendor) theo vendorId
  emitToVendor(vendorId: string, event: string, payload: unknown) {
    this.server?.to(`vendor:${vendorId}`).emit(event, payload);
  }

  // Gửi sự kiện realtime tới tất cả Quản trị viên đang online
  emitToAdmins(event: string, payload: unknown) {
    this.server?.to('admins').emit(event, payload);
  }

  // Gửi sự kiện realtime tới tất cả Nhân viên đang online
  emitToEmployees(event: string, payload: unknown) {
    this.server?.to('employees').emit(event, payload);
  }

  // Gửi sự kiện realtime tới toàn bộ khách xem trang mua sắm (phòng catalog)
  emitToCatalog(event: string, payload: unknown) {
    this.server?.to('catalog').emit(event, payload);
  }

  // Đồng bộ thay đổi sản phẩm/tồn kho đồng thời tới Admin, Vendor sở hữu và khách mua hàng
  emitProductUpdated(productId: string, vendorId: string | null) {
    const payload = { productId, vendorId };
    this.emitToAdmins('product:updated', payload);
    if (vendorId) this.emitToVendor(vendorId, 'product:updated', payload);
    this.emitToCatalog('product:updated', payload);
  }

  // Đồng bộ thay đổi danh mục tới trang mua sắm, Admin và Vendor
  emitCategoryUpdated(categoryId?: string) {
    this.server
      ?.to(['catalog', 'admins', 'vendors'])
      .emit('category:updated', { categoryId });
  }

  // Ngắt kết nối Socket ngay lập tức khi tài khoản bị khóa
  disconnectUser(userId: string) {
    this.server?.in(`user:${userId}`).disconnectSockets(true);
  }
}
