import ExcelJS from 'exceljs';

function styleHeaderRow(sheet: ExcelJS.Worksheet) {
  const row = sheet.getRow(1);
  row.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
  row.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1E293B' },
  };
  row.alignment = { vertical: 'middle', horizontal: 'center' };
  row.height = 24;
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
}

function cellDisplayLength(value: ExcelJS.CellValue): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'string') return value.length;
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value).length;
  }
  if (value instanceof Date) return 19;
  if (typeof value === 'object' && 'text' in value) {
    return typeof value.text === 'string' ? value.text.length : 12;
  }
  return 12;
}

function autoFitColumns(sheet: ExcelJS.Worksheet) {
  sheet.columns.forEach((col) => {
    let maxLen = 14;
    col.eachCell?.({ includeEmpty: true }, (cell) => {
      maxLen = Math.max(
        maxLen,
        Math.min(48, cellDisplayLength(cell.value) + 4),
      );
    });
    col.width = maxLen;
  });
}

export async function workbookToBuffer(
  workbook: ExcelJS.Workbook,
): Promise<Buffer> {
  const raw = await workbook.xlsx.writeBuffer();
  return Buffer.from(raw);
}

export interface PeriodStatExportRow {
  label: string;
  totalOrders: number;
  completedOrders: number;
  cancelledOrders?: number;
  subtotalAmount?: number;
  discountAmount?: number;
  totalAmount: number;
}

export interface AnalyticsExportData {
  year: number;
  period: string;
  summary: {
    totalGmv: number;
    totalCustomerSpend?: number;
    totalItemsPurchased?: number;
    totalCashIn: number;
    totalAdminRevenue: number;
    orderTaxRevenue: number;
    vendorFeeRevenue: number;
    totalOrdersCount: number;
    completedOrdersCount: number;
    cancelledOrdersCount: number;
    conversionRate: number;
  };
  statisticsTables?: {
    byMonth?: PeriodStatExportRow[];
    byQuarter?: PeriodStatExportRow[];
    byYear?: PeriodStatExportRow[];
  };
  top5ProductsByQuarter?: {
    year: number;
    products: Array<{
      rank: number;
      productName: string;
      category: string;
      q1: number;
      q2: number;
      q3: number;
      q4: number;
      totalRevenue: number;
      totalQuantity: number;
    }>;
  };
  topCustomersBySpend?: Array<{
    name: string;
    email: string;
    orderCount: number;
    totalItemsPurchased: number;
    totalSpend: number;
  }>;
}

export async function buildAnalyticsWorkbook(
  data: AnalyticsExportData,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'MIVA Fashion System';
  wb.created = new Date();

  const overview = wb.addWorksheet('TongQuan');
  overview.columns = [
    { header: 'Chỉ số', key: 'metric' },
    { header: 'Giá trị', key: 'value' },
  ];
  overview.addRows([
    { metric: 'Năm báo cáo', value: data.year },
    { metric: 'Kỳ lọc', value: data.period },
    {
      metric: 'Tổng GMV / Tổng chi tiêu KH (VNĐ)',
      value: data.summary.totalGmv,
    },
    {
      metric: 'Tổng sản phẩm đã mua (SP)',
      value: data.summary.totalItemsPurchased ?? 0,
    },
    {
      metric: 'Tổng dòng tiền thực thu (VNĐ)',
      value: data.summary.totalCashIn,
    },
    {
      metric: 'Tổng doanh thu sàn (VNĐ)',
      value: data.summary.totalAdminRevenue,
    },
    { metric: 'Thuế hoa hồng (VNĐ)', value: data.summary.orderTaxRevenue },
    {
      metric: 'Phí đăng ký Vendor (VNĐ)',
      value: data.summary.vendorFeeRevenue,
    },
    { metric: 'Tổng đơn hàng', value: data.summary.totalOrdersCount },
    { metric: 'Đơn hoàn thành', value: data.summary.completedOrdersCount },
    { metric: 'Đơn hủy', value: data.summary.cancelledOrdersCount },
    { metric: 'Tỉ lệ hoàn thành (%)', value: data.summary.conversionRate },
  ]);
  styleHeaderRow(overview);
  autoFitColumns(overview);

  const addPeriodSheet = (name: string, rows: PeriodStatExportRow[]) => {
    const s = wb.addWorksheet(name);
    s.columns = [
      { header: 'Kỳ thời gian', key: 'label' },
      { header: 'Tổng đơn', key: 'totalOrders' },
      { header: 'Đơn hoàn thành', key: 'completedOrders' },
      { header: 'Đơn hủy', key: 'cancelledOrders' },
      { header: 'Tạm tính (VNĐ)', key: 'subtotalAmount' },
      { header: 'Giảm giá (VNĐ)', key: 'discountAmount' },
      { header: 'Tổng thực thu / Tổng chi (VNĐ)', key: 'totalAmount' },
    ];
    s.addRows(rows);
    styleHeaderRow(s);
    autoFitColumns(s);
  };

  addPeriodSheet('TheoThang', data.statisticsTables?.byMonth ?? []);
  addPeriodSheet('TheoQuy', data.statisticsTables?.byQuarter ?? []);
  addPeriodSheet('TheoNam', data.statisticsTables?.byYear ?? []);

  const top5Sheet = wb.addWorksheet('Top5SP_TheoQuy');
  top5Sheet.columns = [
    { header: 'Hạng', key: 'rank' },
    { header: 'Sản phẩm', key: 'productName' },
    { header: 'Danh mục', key: 'category' },
    { header: `Quý 1/${data.year} (VNĐ)`, key: 'q1' },
    { header: `Quý 2/${data.year} (VNĐ)`, key: 'q2' },
    { header: `Quý 3/${data.year} (VNĐ)`, key: 'q3' },
    { header: `Quý 4/${data.year} (VNĐ)`, key: 'q4' },
    { header: 'Tổng tiền cả năm (VNĐ)', key: 'totalRevenue' },
    { header: 'Tổng SL bán', key: 'totalQuantity' },
  ];
  top5Sheet.addRows(data.top5ProductsByQuarter?.products ?? []);
  styleHeaderRow(top5Sheet);
  autoFitColumns(top5Sheet);

  const custSheet = wb.addWorksheet('TopKhachHang');
  custSheet.columns = [
    { header: 'Hạng', key: 'rank' },
    { header: 'Khách hàng', key: 'name' },
    { header: 'Email', key: 'email' },
    { header: 'Số đơn hoàn thành', key: 'orderCount' },
    { header: 'Tổng SL đã mua', key: 'totalItemsPurchased' },
    { header: 'Tổng chi tiêu (VNĐ)', key: 'totalSpend' },
  ];
  custSheet.addRows(
    (data.topCustomersBySpend ?? []).map((c, idx) => ({
      rank: idx + 1,
      ...c,
    })),
  );
  styleHeaderRow(custSheet);
  autoFitColumns(custSheet);

  return workbookToBuffer(wb);
}

export interface OrderExportRecord {
  orderCode: string;
  createdAt: Date;
  status: string;
  receiverName: string | null;
  receiverPhone: string | null;
  paymentMethod: string;
  paymentStatus: string;
  subtotalAmount: number;
  productPromoDiscount: number;
  invoiceTierDiscount: number;
  voucherDiscount: number;
  discountAmount: number;
  totalAmount: number;
  vendorName: string;
  details: Array<{
    productName: string;
    colorName: string | null;
    sizeName: string | null;
    quantity: number;
    price: number;
  }>;
}

export async function buildOrdersWorkbook(
  orders: OrderExportRecord[],
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'MIVA Fashion System';

  const mainSheet = wb.addWorksheet('HoaDon');
  mainSheet.columns = [
    { header: 'Mã đơn', key: 'orderCode' },
    { header: 'Ngày tạo', key: 'createdAt' },
    { header: 'Trạng thái', key: 'status' },
    { header: 'Khách hàng', key: 'receiverName' },
    { header: 'Số điện thoại', key: 'receiverPhone' },
    { header: 'Gian hàng', key: 'vendorName' },
    { header: 'Thanh toán', key: 'paymentMethod' },
    { header: 'TT Thanh toán', key: 'paymentStatus' },
    { header: 'Tạm tính (VNĐ)', key: 'subtotalAmount' },
    { header: 'Giảm KM SP (VNĐ)', key: 'productPromoDiscount' },
    { header: 'Giảm Mức HĐ (VNĐ)', key: 'invoiceTierDiscount' },
    { header: 'Giảm Voucher (VNĐ)', key: 'voucherDiscount' },
    { header: 'Tổng giảm (VNĐ)', key: 'discountAmount' },
    { header: 'Tổng thanh toán (VNĐ)', key: 'totalAmount' },
  ];
  for (const o of orders) {
    mainSheet.addRow({
      ...o,
      createdAt: new Date(o.createdAt).toLocaleString('vi-VN'),
    });
  }
  styleHeaderRow(mainSheet);
  autoFitColumns(mainSheet);

  const subSheet = wb.addWorksheet('ChiTietHoaDon');
  subSheet.columns = [
    { header: 'Mã đơn', key: 'orderCode' },
    { header: 'Sản phẩm', key: 'productName' },
    { header: 'Màu sắc', key: 'colorName' },
    { header: 'Kích cỡ', key: 'sizeName' },
    { header: 'Số lượng', key: 'quantity' },
    { header: 'Đơn giá (VNĐ)', key: 'price' },
    { header: 'Thành tiền (VNĐ)', key: 'lineTotal' },
  ];
  for (const o of orders) {
    for (const d of o.details) {
      subSheet.addRow({
        orderCode: o.orderCode,
        productName: d.productName,
        colorName: d.colorName || '',
        sizeName: d.sizeName || '',
        quantity: d.quantity,
        price: d.price,
        lineTotal: d.price * d.quantity,
      });
    }
  }
  styleHeaderRow(subSheet);
  autoFitColumns(subSheet);

  return workbookToBuffer(wb);
}

export interface VariantExportRow {
  variantId: string;
  productName: string;
  categoryName: string;
  vendorName: string;
  color: string;
  size: string;
  price: number;
  stock: number;
  status: string;
}

export async function buildProductsWorkbook(
  rows: VariantExportRow[],
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('SanPham_TonKho');
  sheet.columns = [
    { header: 'Variant ID', key: 'variantId' },
    { header: 'Tên sản phẩm', key: 'productName' },
    { header: 'Danh mục', key: 'categoryName' },
    { header: 'Gian hàng', key: 'vendorName' },
    { header: 'Màu sắc', key: 'color' },
    { header: 'Kích cỡ', key: 'size' },
    { header: 'Giá bán (VNĐ)', key: 'price' },
    { header: 'Tồn kho hiện tại', key: 'stock' },
    { header: 'Trạng thái', key: 'status' },
  ];
  sheet.addRows(rows);
  styleHeaderRow(sheet);
  autoFitColumns(sheet);
  return workbookToBuffer(wb);
}

export async function buildStockTemplateWorkbook(
  rows: VariantExportRow[],
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('NhapKho_Template');
  sheet.columns = [
    { header: 'variantId', key: 'variantId' },
    { header: 'productName', key: 'productName' },
    { header: 'color', key: 'color' },
    { header: 'size', key: 'size' },
    { header: 'currentStock', key: 'currentStock' },
    { header: 'importQuantity', key: 'importQuantity' },
    { header: 'note', key: 'note' },
  ];
  for (const r of rows) {
    sheet.addRow({
      variantId: r.variantId,
      productName: r.productName,
      color: r.color,
      size: r.size,
      currentStock: r.stock,
      importQuantity: 0,
      note: '',
    });
  }
  styleHeaderRow(sheet);
  autoFitColumns(sheet);
  return workbookToBuffer(wb);
}

export interface CampaignExportRecord {
  code: string;
  name: string;
  year: number;
  season: string | null;
  isActive: boolean;
  status: string;
  startDate: Date;
  endDate: Date;
  productDiscounts: Array<{
    productName: string;
    categoryName: string;
    discountType: string;
    discountValue: number;
    maxDiscountAmount: number | null;
    originalPrice: number;
    salePrice: number;
  }>;
  invoiceTiers: Array<{
    tierName: string;
    invoiceType: string;
    minOrderAmount: number;
    maxOrderAmount: number | null;
    discountType: string;
    discountValue: number;
    maxDiscountAmount: number | null;
  }>;
}

export async function buildPromotionsWorkbook(
  campaigns: CampaignExportRecord[],
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();

  const s1 = wb.addWorksheet('ChuongTrinhKM');
  s1.columns = [
    { header: 'Mã CT', key: 'code' },
    { header: 'Tên chương trình', key: 'name' },
    { header: 'Năm', key: 'year' },
    { header: 'Mùa/Đợt', key: 'season' },
    { header: 'Kích hoạt', key: 'isActive' },
    { header: 'Trạng thái', key: 'status' },
    { header: 'Bắt đầu', key: 'startDate' },
    { header: 'Kết thúc', key: 'endDate' },
    { header: 'Số SP KM', key: 'productCount' },
    { header: 'Số bậc HĐ', key: 'tierCount' },
  ];
  for (const c of campaigns) {
    s1.addRow({
      code: c.code,
      name: c.name,
      year: c.year,
      season: c.season || '',
      isActive: c.isActive ? 'Đang kích hoạt' : 'Tắt',
      status: c.status,
      startDate: new Date(c.startDate).toLocaleDateString('vi-VN'),
      endDate: new Date(c.endDate).toLocaleDateString('vi-VN'),
      productCount: c.productDiscounts.length,
      tierCount: c.invoiceTiers.length,
    });
  }
  styleHeaderRow(s1);
  autoFitColumns(s1);

  const s2 = wb.addWorksheet('KM_SanPham');
  s2.columns = [
    { header: 'Mã CT', key: 'campaignCode' },
    { header: 'Tên sản phẩm', key: 'productName' },
    { header: 'Danh mục', key: 'categoryName' },
    { header: 'Loại giảm', key: 'discountType' },
    { header: 'Giá trị giảm', key: 'discountValue' },
    { header: 'Giảm tối đa (VNĐ)', key: 'maxDiscountAmount' },
    { header: 'Giá gốc (VNĐ)', key: 'originalPrice' },
    { header: 'Giá sau KM (VNĐ)', key: 'salePrice' },
  ];
  for (const c of campaigns) {
    for (const pd of c.productDiscounts) {
      s2.addRow({ campaignCode: c.code, ...pd });
    }
  }
  styleHeaderRow(s2);
  autoFitColumns(s2);

  const s3 = wb.addWorksheet('MucTien_HoaDon');
  s3.columns = [
    { header: 'Mã CT', key: 'campaignCode' },
    { header: 'Tên bậc', key: 'tierName' },
    { header: 'Loại hóa đơn', key: 'invoiceType' },
    { header: 'Mức tối thiểu (VNĐ)', key: 'minOrderAmount' },
    { header: 'Mức tối đa (VNĐ)', key: 'maxOrderAmount' },
    { header: 'Loại giảm', key: 'discountType' },
    { header: 'Giá trị giảm', key: 'discountValue' },
    { header: 'Giảm tối đa (VNĐ)', key: 'maxDiscountAmount' },
  ];
  for (const c of campaigns) {
    for (const t of c.invoiceTiers) {
      s3.addRow({ campaignCode: c.code, ...t });
    }
  }
  styleHeaderRow(s3);
  autoFitColumns(s3);

  return workbookToBuffer(wb);
}

export interface TopProductsPeriodExportReport {
  granularity: 'month' | 'quarter' | 'year';
  year: number;
  limit: number;
  buckets: Array<{ key: string; label: string }>;
  products: Array<{
    rank: number;
    productId: string;
    productName: string;
    category: string;
    totalQuantity: number;
    totalRevenue: number;
    revenueByBucket: Record<string, number>;
    quantityByBucket: Record<string, number>;
  }>;
}

export async function buildTopProductsPeriodWorkbook(
  report: TopProductsPeriodExportReport,
  productId?: string,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'MIVA Fashion System';
  wb.created = new Date();

  const rows =
    productId && productId !== 'all'
      ? report.products.filter((p) => p.productId === productId)
      : report.products;

  const revSheet = wb.addWorksheet('DoanhThu_TheoKy');
  revSheet.columns = [
    { header: 'Hạng', key: 'rank' },
    { header: 'Sản phẩm', key: 'productName' },
    { header: 'Loại sản phẩm', key: 'category' },
    { header: 'Đã bán (SP)', key: 'totalQuantity' },
    ...report.buckets.map((b) => ({
      header: `${b.label} (VNĐ)`,
      key: `b_${b.key}`,
    })),
    { header: 'Tổng cộng (VNĐ)', key: 'totalRevenue' },
  ];

  const revTotalRow: Record<string, string | number> = {
    rank: '',
    productName: 'TỔNG CỘNG',
    category: '',
    totalQuantity: 0,
    totalRevenue: 0,
  };
  for (const b of report.buckets) {
    revTotalRow[`b_${b.key}`] = 0;
  }

  for (const p of rows) {
    const rowData: Record<string, string | number> = {
      rank: p.rank,
      productName: p.productName,
      category: p.category,
      totalQuantity: p.totalQuantity,
      totalRevenue: p.totalRevenue,
    };
    revTotalRow.totalQuantity =
      Number(revTotalRow.totalQuantity) + p.totalQuantity;
    revTotalRow.totalRevenue =
      Number(revTotalRow.totalRevenue) + p.totalRevenue;

    for (const b of report.buckets) {
      const val = Number(p.revenueByBucket[b.key] || 0);
      rowData[`b_${b.key}`] = val;
      revTotalRow[`b_${b.key}`] = Number(revTotalRow[`b_${b.key}`]) + val;
    }
    revSheet.addRow(rowData);
  }
  if (rows.length > 0) {
    const summaryRow = revSheet.addRow(revTotalRow);
    summaryRow.font = { bold: true };
  }
  styleHeaderRow(revSheet);
  autoFitColumns(revSheet);

  const qtySheet = wb.addWorksheet('SoLuong_TheoKy');
  qtySheet.columns = [
    { header: 'Hạng', key: 'rank' },
    { header: 'Sản phẩm', key: 'productName' },
    { header: 'Loại sản phẩm', key: 'category' },
    ...report.buckets.map((b) => ({
      header: `${b.label} (SP)`,
      key: `q_${b.key}`,
    })),
    { header: 'Tổng số lượng (SP)', key: 'totalQuantity' },
    { header: 'Tổng doanh thu (VNĐ)', key: 'totalRevenue' },
  ];

  const qtyTotalRow: Record<string, string | number> = {
    rank: '',
    productName: 'TỔNG CỘNG',
    category: '',
    totalQuantity: 0,
    totalRevenue: 0,
  };
  for (const b of report.buckets) {
    qtyTotalRow[`q_${b.key}`] = 0;
  }

  for (const p of rows) {
    const rowData: Record<string, string | number> = {
      rank: p.rank,
      productName: p.productName,
      category: p.category,
      totalQuantity: p.totalQuantity,
      totalRevenue: p.totalRevenue,
    };
    qtyTotalRow.totalQuantity =
      Number(qtyTotalRow.totalQuantity) + p.totalQuantity;
    qtyTotalRow.totalRevenue =
      Number(qtyTotalRow.totalRevenue) + p.totalRevenue;

    for (const b of report.buckets) {
      const val = Number(p.quantityByBucket[b.key] || 0);
      rowData[`q_${b.key}`] = val;
      qtyTotalRow[`q_${b.key}`] = Number(qtyTotalRow[`q_${b.key}`]) + val;
    }
    qtySheet.addRow(rowData);
  }
  if (rows.length > 0) {
    const summaryRow = qtySheet.addRow(qtyTotalRow);
    summaryRow.font = { bold: true };
  }
  styleHeaderRow(qtySheet);
  autoFitColumns(qtySheet);

  return workbookToBuffer(wb);
}
