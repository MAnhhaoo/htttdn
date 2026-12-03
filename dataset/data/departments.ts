/**
 * Master catalog of organizational departments and position definitions for MIVA Marketplace.
 * Simplified strictly to 3 core operational departments as required:
 *  1. Bộ phận Điều phối & Liên kết Vendor (Tiếp nhận & chuyển đơn cho Vendor)
 *  2. Phòng Vận chuyển & Giao nhận (Nhận đơn từ Vendor & đi giao hàng)
 *  3. Bộ phận Xử lý Sự cố & Ngoại lệ Đơn (Quản lý các đơn hàng có sự cố, tranh chấp)
 */

export interface PositionSpec {
  title: string;
  assignedOrderScope: string;
  isManager?: boolean;
  isShipping?: boolean;
}

export interface DepartmentDefinition {
  id: string;
  name: string;
  code: string;
  description: string;
  positions: PositionSpec[];
}

export const DEPARTMENTS: DepartmentDefinition[] = [
  // 1. Ban Điều phối & Liên kết Vendor
  {
    id: 'dept-vendor-link',
    name: 'Bộ phận Điều phối & Liên kết Vendor',
    code: 'VENDOR_LINK',
    description: 'Chịu trách nhiệm tiếp nhận đơn hàng mới từ người mua, kiểm duyệt tính hợp lệ, xác nhận đơn và điều phối chuyển đơn cho đối tác Vendor đóng gói.',
    positions: [
      {
        title: 'Trưởng nhóm Điều phối & Liên kết Vendor',
        assignedOrderScope: 'all_orders',
        isManager: true,
      },
      {
        title: 'Chuyên viên Điều phối Đơn cho Vendor',
        assignedOrderScope: 'assigned_orders',
      },
      {
        title: 'Nhân viên Tiếp nhận & Xác nhận Đơn hàng',
        assignedOrderScope: 'assigned_orders',
      },
      {
        title: 'Nhân viên Giám sát Tiến độ Đóng gói Vendor',
        assignedOrderScope: 'assigned_orders',
      },
    ],
  },

  // 2. Ban Giao hàng (Phòng Vận chuyển & Giao nhận)
  {
    id: 'dept-shipping',
    name: 'Phòng Vận chuyển & Giao nhận',
    code: 'SHIPPING',
    description: 'Tiếp nhận kiện hàng từ Vendor sau khi đóng gói hoàn tất, tiến hành luân chuyển qua Hub logistics MIVA Express và đi giao hàng tận nơi cho người mua, cập nhật tiến độ vận đơn.',
    positions: [
      {
        title: 'Trưởng nhóm Điều phối Vận chuyển',
        assignedOrderScope: 'all_orders',
        isManager: true,
        isShipping: true,
      },
      {
        title: 'Nhân viên Giao hàng Nội bộ (Shipper Hà Nội)',
        assignedOrderScope: 'assigned_orders',
        isShipping: true,
      },
      {
        title: 'Nhân viên Giao hàng Nội bộ (Shipper TP.HCM)',
        assignedOrderScope: 'assigned_orders',
        isShipping: true,
      },
      {
        title: 'Nhân viên Giao hàng Nội bộ (Shipper Đà Nẵng)',
        assignedOrderScope: 'assigned_orders',
        isShipping: true,
      },
      {
        title: 'Bưu tá Giao hàng Nhanh MIVA Express',
        assignedOrderScope: 'assigned_orders',
        isShipping: true,
      },
    ],
  },

  // 3. Ban Quản lý Sự cố (Bộ phận Xử lý Sự cố & Ngoại lệ Đơn)
  {
    id: 'dept-exceptions',
    name: 'Bộ phận Xử lý Sự cố & Ngoại lệ Đơn',
    code: 'EXCEPTIONS',
    description: 'Quản lý và giải quyết toàn bộ các tình huống phát sinh sự cố, khiếu nại khách hàng, bom hàng, lỗi giao nhận, hoàn trả hàng và chuyển tiếp hồ sơ lên Admin khi cần thiết.',
    positions: [
      {
        title: 'Trưởng bộ phận Xử lý Sự cố Đơn hàng',
        assignedOrderScope: 'all_orders',
        isManager: true,
      },
      {
        title: 'Chuyên viên Xử lý Tranh chấp & Bom hàng',
        assignedOrderScope: 'assigned_orders',
      },
      {
        title: 'Chuyên viên Đối soát Hoàn hàng & Bồi hoàn',
        assignedOrderScope: 'assigned_orders',
      },
      {
        title: 'Nhân viên Tiếp nhận Khiếu nại & Sự cố Vận đơn',
        assignedOrderScope: 'assigned_orders',
      },
    ],
  },
];
