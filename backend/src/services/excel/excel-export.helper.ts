import ExcelJS from 'exceljs';

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
};

const VND_FORMAT = '#,##0';

function styleHeaderRow(sheet: ExcelJS.Worksheet, rowNumber = 1) {
  const row = sheet.getRow(rowNumber);
  row.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
  row.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1E293B' },
  };
  row.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  row.height = 24;
  row.eachCell((cell) => {
    cell.border = THIN_BORDER;
  });
  if (rowNumber === 1) {
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
  }
}

function styleTableHeaderRow(row: ExcelJS.Row, colCount: number) {
  row.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10.5 };
  row.height = 24;
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E293B' },
    };
    cell.alignment = {
      vertical: 'middle',
      horizontal: 'center',
      wrapText: true,
    };
    cell.border = THIN_BORDER;
  }
}

function styleSectionTitleRow(
  sheet: ExcelJS.Worksheet,
  rowNumber: number,
  colCount: number,
) {
  sheet.mergeCells(rowNumber, 1, rowNumber, colCount);
  const row = sheet.getRow(rowNumber);
  row.height = 24;
  const cell = row.getCell(1);
  cell.font = { bold: true, size: 11.5, color: { argb: 'FF1A3A2C' } };
  cell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFEEF5F1' },
  };
  cell.alignment = { vertical: 'middle', horizontal: 'left' };
  for (let c = 1; c <= colCount; c++) {
    row.getCell(c).border = {
      bottom: { style: 'medium', color: { argb: 'FF2A5C4A' } },
    };
  }
}

function styleDataRow(
  row: ExcelJS.Row,
  colCount: number,
  numericCols: number[] = [],
  centerCols: number[] = [],
  zebra = false,
) {
  row.height = 20;
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    cell.border = THIN_BORDER;
    if (zebra) {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF8FAFC' },
      };
    }
    if (numericCols.includes(c)) {
      cell.numFmt = VND_FORMAT;
      cell.alignment = { vertical: 'middle', horizontal: 'right' };
    } else if (centerCols.includes(c)) {
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
    } else {
      cell.alignment = { vertical: 'middle', horizontal: 'left' };
    }
  }
}

function styleTotalRow(
  row: ExcelJS.Row,
  colCount: number,
  numericCols: number[] = [],
  centerCols: number[] = [],
) {
  row.font = { bold: true, size: 10.5, color: { argb: 'FF1E293B' } };
  row.height = 23;
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFEEF2FF' },
    };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF6366F1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'medium', color: { argb: 'FF6366F1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
    if (numericCols.includes(c)) {
      cell.numFmt = VND_FORMAT;
      cell.alignment = { vertical: 'middle', horizontal: 'right' };
    } else if (centerCols.includes(c)) {
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
    } else {
      cell.alignment = { vertical: 'middle', horizontal: 'left' };
    }
  }
}

function cellDisplayLength(value: ExcelJS.CellValue): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'string') return value.length;
  if (typeof value === 'number') {
    return Math.round(value).toLocaleString('vi-VN').length;
  }
  if (typeof value === 'boolean') return String(value).length;
  if (value instanceof Date) return 19;
  if (typeof value === 'object' && 'text' in value) {
    return typeof value.text === 'string' ? value.text.length : 12;
  }
  return 12;
}

function autoFitColumns(sheet: ExcelJS.Worksheet, skipMergedRows = false) {
  sheet.columns.forEach((col, colIndex) => {
    let maxLen = 14;
    col.eachCell?.({ includeEmpty: true }, (cell) => {
      if (skipMergedRows && cell.isMerged) return;
      maxLen = Math.max(
        maxLen,
        Math.min(48, cellDisplayLength(cell.value) + 4),
      );
    });
    if (colIndex === 0) maxLen = Math.max(maxLen, 16);
    col.width = maxLen;
  });
}

function formatDateVi(value?: string | Date): string {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime())
    ? String(value)
    : d.toLocaleDateString('vi-VN');
}

function formatAnalyticsPeriodLabel(data: AnalyticsExportData): string {
  if (data.period === 'all') return 'Toàn bộ thời gian';
  if (data.period === 'year') return `Cả năm ${data.year}`;
  if (data.period === 'quarter') {
    if (data.quarter === 'all') return `Cả 4 quý năm ${data.year}`;
    return `Quý ${data.quarter ?? 3}/${data.year}`;
  }
  if (data.period === 'month') {
    return data.month
      ? `Tháng ${data.month}/${data.year}`
      : `Theo tháng (${data.year})`;
  }
  if (data.period === 'week') return `Tuần gần nhất (${data.year})`;
  if (data.period === 'custom' && data.dateRange) {
    return `Từ ${formatDateVi(data.dateRange.startDate)} đến ${formatDateVi(data.dateRange.endDate)}`;
  }
  return data.period;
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
  allOrdersAmount?: number;
  completedAmount?: number;
  totalAmount: number;
}

export interface EmployeeStatExportRow {
  employeeCode: string;
  fullName: string;
  department: string;
  position?: string;
  totalOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  subtotalAmount?: number;
  discountAmount: number;
  totalOrderAmount: number;
  completedAmount: number;
}

export interface ProductStatExportRow {
  productName: string;
  categoryName: string;
  vendorName: string;
  orderCount: number;
  completedOrderCount?: number;
  totalQuantity: number;
  allQuantity?: number;
  unitPrice: number;
  grossAmount?: number;
  netAmount: number;
  allGrossAmount: number;
}

export interface AnalyticsExportData {
  year: number;
  period: string;
  quarter?: number | 'all';
  month?: number;
  dateRange?: {
    startDate: string;
    endDate: string;
  };
  financeConfig?: {
    vendorRegistrationFee: number;
    commissionTaxRate: number;
  };
  summary: {
    totalGmv: number;
    totalCustomerSpend?: number;
    totalItemsPurchased?: number;
    totalCashIn: number;
    totalAdminRevenue: number;
    orderTaxRevenue: number;
    vendorFeeRevenue: number;
    allTimeVendorFeeRevenue?: number;
    newVendorsInPeriod?: number;
    vendorNetRevenue?: number;
    totalOrdersCount: number;
    totalSystemOrdersCount?: number;
    completedOrdersCount: number;
    cancelledOrdersCount: number;
    conversionRate: number;
    activeVendorsCount?: number;
    activeClientsCount?: number;
    totalClientsCount?: number;
    totalProductsCount?: number;
  };
  chartData?: Array<{
    label: string;
    gmv: number;
    cashIn: number;
    adminTax: number;
    orders: number;
    completedOrders: number;
    cancelledOrders: number;
  }>;
  statisticsTables?: {
    byMonth?: PeriodStatExportRow[];
    byQuarter?: PeriodStatExportRow[];
    byYear?: PeriodStatExportRow[];
    byEmployee?: EmployeeStatExportRow[];
    byProduct?: ProductStatExportRow[];
  };
  topVendors?: Array<{
    name: string;
    orderCount: number;
    itemsSold?: number;
    sales: number;
    tax: number;
    netEarnings: number;
  }>;
  topProducts?: Array<{
    name: string;
    category: string;
    quantity: number;
    revenue: number;
  }>;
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

  const periodLabel = formatAnalyticsPeriodLabel(data);
  const exportedAt = new Date().toLocaleString('vi-VN');
  const s = data.summary;
  const taxRate = data.financeConfig?.commissionTaxRate;
  const regFee = data.financeConfig?.vendorRegistrationFee;
  const byMonth = data.statisticsTables?.byMonth ?? [];
  const byQuarter = data.statisticsTables?.byQuarter ?? [];
  const byYear = data.statisticsTables?.byYear ?? [];
  const byEmployee = data.statisticsTables?.byEmployee ?? [];
  const byProduct = data.statisticsTables?.byProduct ?? [];
  const top5Products = data.top5ProductsByQuarter?.products ?? [];
  const topCustomers = (data.topCustomersBySpend ?? []).slice(0, 10);
  const topVendors = (data.topVendors ?? []).slice(0, 10);

  // =========================================================================
  // SHEET 1: TongQuan — Báo cáo tổng hợp đầy đủ tương đương bản In / Xuất PDF
  // =========================================================================
  const overview = wb.addWorksheet('TongQuan', {
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });
  const OVERVIEW_COLS = 7;

  // Banner tiêu đề báo cáo
  overview.addRow(['MIVA FASHION — BÁO CÁO THỐNG KÊ DOANH THU & VẬN HÀNH SÀN']);
  overview.mergeCells(1, 1, 1, OVERVIEW_COLS);
  const titleRow = overview.getRow(1);
  titleRow.height = 30;
  titleRow.getCell(1).font = {
    bold: true,
    size: 14,
    color: { argb: 'FFFFFFFF' },
  };
  titleRow.getCell(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1A3A2C' },
  };
  titleRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

  overview.addRow([
    'Báo cáo tổng hợp doanh thu, tổng chi tiêu, hiệu suất kinh doanh và thống kê đa chiều',
  ]);
  overview.mergeCells(2, 1, 2, OVERVIEW_COLS);
  const subRow = overview.getRow(2);
  subRow.height = 20;
  subRow.getCell(1).font = {
    italic: true,
    size: 10.5,
    color: { argb: 'FF334155' },
  };
  subRow.getCell(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFEEF5F1' },
  };
  subRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

  const metaRow = overview.addRow([
    `Báo cáo năm: ${data.year}`,
    '',
    `Kỳ lọc: ${periodLabel}`,
    '',
    '',
    `Ngày xuất: ${exportedAt}`,
    '',
  ]);
  overview.mergeCells(3, 1, 3, 2);
  overview.mergeCells(3, 3, 3, 5);
  overview.mergeCells(3, 6, 3, 7);
  metaRow.height = 22;
  metaRow.font = { bold: true, size: 10, color: { argb: 'FF1E293B' } };
  for (let c = 1; c <= OVERVIEW_COLS; c++) {
    metaRow.getCell(c).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFF8FAFC' },
    };
    metaRow.getCell(c).border = THIN_BORDER;
    metaRow.getCell(c).alignment = { vertical: 'middle', horizontal: 'left' };
  }

  overview.addRow([]);

  // Mục 1: Tổng quan Tài chính & KPI
  const sec1Row = overview.addRow([
    '1. TỔNG QUAN TÀI CHÍNH & HIỆU SUẤT VẬN HÀNH SÀN',
  ]);
  styleSectionTitleRow(overview, sec1Row.number, OVERVIEW_COLS);

  const kpiHead = overview.addRow([
    'Chỉ số thống kê',
    '',
    'Giá trị',
    '',
    'Diễn giải / Ghi chú',
    '',
    '',
  ]);
  overview.mergeCells(kpiHead.number, 1, kpiHead.number, 2);
  overview.mergeCells(kpiHead.number, 3, kpiHead.number, 4);
  overview.mergeCells(kpiHead.number, 5, kpiHead.number, 7);
  styleTableHeaderRow(kpiHead, OVERVIEW_COLS);

  const kpiEntries: Array<{
    metric: string;
    value: number | string;
    note: string;
    isPercent?: boolean;
  }> = [
    {
      metric: 'Doanh thu thực tế của Admin sàn (VNĐ)',
      value: s.totalAdminRevenue,
      note: 'Phí đăng ký Vendor + Thuế hoa hồng sàn trên đơn hoàn tất',
    },
    {
      metric: 'Phí đăng ký kinh doanh Vendor (VNĐ)',
      value: s.vendorFeeRevenue,
      note:
        regFee !== undefined
          ? `${regFee.toLocaleString('vi-VN')} đ/shop • ${s.newVendorsInPeriod ?? 0} vendor mới trong kỳ`
          : `${s.newVendorsInPeriod ?? 0} vendor mới trong kỳ`,
    },
    {
      metric: 'Thuế / Hoa hồng sàn (VNĐ)',
      value: s.orderTaxRevenue,
      note:
        taxRate !== undefined
          ? `Thuế sàn ${taxRate}% trên ${s.completedOrdersCount} đơn hoàn tất`
          : `Trích từ ${s.completedOrdersCount} đơn hoàn tất`,
    },
    {
      metric: 'Tổng GMV giao dịch / Tổng chi KH (VNĐ)',
      value: s.totalGmv,
      note: 'Tổng giá trị đơn hàng hoàn tất trong kỳ (loại trừ đơn hoàn tiền)',
    },
    {
      metric: 'Thực thu sàn — Cash-in (VNĐ)',
      value: s.totalCashIn,
      note: 'Đơn thanh toán online đã trả + đơn COD giao thành công',
    },
    {
      metric: 'Thu nhập ròng Vendor (VNĐ)',
      value: s.vendorNetRevenue ?? Math.max(0, s.totalGmv - s.orderTaxRevenue),
      note: 'Tổng GMV trừ thuế / hoa hồng sàn',
    },
    {
      metric: 'Tổng số lượng sản phẩm đã mua (SP)',
      value: s.totalItemsPurchased ?? 0,
      note: 'Tổng số sản phẩm thuộc các đơn hoàn tất trong kỳ',
    },
    {
      metric: 'Tổng đơn hàng trong kỳ (đơn)',
      value: s.totalOrdersCount,
      note:
        s.totalSystemOrdersCount !== undefined
          ? `${s.completedOrdersCount} hoàn tất • ${s.cancelledOrdersCount} đã hủy • ${s.totalSystemOrdersCount} đơn toàn sàn`
          : `${s.completedOrdersCount} hoàn tất • ${s.cancelledOrdersCount} đã hủy`,
    },
    {
      metric: 'Đơn hoàn thành (đơn)',
      value: s.completedOrdersCount,
      note: 'Đơn giao thành công và không bị hoàn tiền',
    },
    {
      metric: 'Đơn bị hủy (đơn)',
      value: s.cancelledOrdersCount,
      note: 'Đơn hàng hủy trong kỳ lọc',
    },
    {
      metric: 'Tỉ lệ hoàn thành đơn (%)',
      value: s.conversionRate,
      note: 'Tỷ lệ đơn hoàn tất trên tổng số đơn trong kỳ',
      isPercent: true,
    },
    ...(s.activeVendorsCount !== undefined
      ? [
          {
            metric: 'Gian hàng (Vendor) đang hoạt động',
            value: s.activeVendorsCount,
            note: 'Tổng số đối tác bán hàng đang hoạt động trên sàn',
          },
        ]
      : []),
    ...(s.activeClientsCount !== undefined
      ? [
          {
            metric: 'Khách hàng đang hoạt động',
            value: s.activeClientsCount,
            note: `Trên tổng số ${s.totalClientsCount ?? s.activeClientsCount} tài khoản khách hàng`,
          },
        ]
      : []),
    ...(s.totalProductsCount !== undefined
      ? [
          {
            metric: 'Tổng sản phẩm đang lưu hành',
            value: s.totalProductsCount,
            note: 'Tổng số sản phẩm đang kinh doanh trên sàn',
          },
        ]
      : []),
  ];

  kpiEntries.forEach((entry, idx) => {
    const r = overview.addRow([
      entry.metric,
      '',
      entry.value,
      '',
      entry.note,
      '',
      '',
    ]);
    overview.mergeCells(r.number, 1, r.number, 2);
    overview.mergeCells(r.number, 3, r.number, 4);
    overview.mergeCells(r.number, 5, r.number, 7);
    styleDataRow(r, OVERVIEW_COLS, [], [], idx % 2 === 1);
    r.getCell(1).font = { bold: idx === 0 || idx === 3, size: 10.5 };
    r.getCell(3).font = { bold: true, size: 10.5 };
    r.getCell(3).alignment = { vertical: 'middle', horizontal: 'right' };
    if (typeof entry.value === 'number') {
      r.getCell(3).numFmt = entry.isPercent ? '0.0"%"' : VND_FORMAT;
    }
  });

  overview.addRow([]);

  // Mục 2: Thống kê theo Quý năm <year> (tương đương Bảng 1 trong In PDF)
  const sec2Row = overview.addRow([`2. THỐNG KÊ THEO QUÝ NĂM ${data.year}`]);
  styleSectionTitleRow(overview, sec2Row.number, OVERVIEW_COLS);

  const qHead = overview.addRow([
    'Quý',
    'Tổng đơn',
    'Hoàn thành',
    'Đã hủy',
    'Tổng giảm giá (VNĐ)',
    'Tổng tiền tất cả HĐ (VNĐ)',
    'Tổng doanh thu / Tổng chi (VNĐ)',
  ]);
  styleTableHeaderRow(qHead, OVERVIEW_COLS);

  if (byQuarter.length === 0) {
    const emptyR = overview.addRow(['Chưa có dữ liệu thống kê theo quý']);
    overview.mergeCells(emptyR.number, 1, emptyR.number, OVERVIEW_COLS);
    styleDataRow(emptyR, OVERVIEW_COLS, [], [1]);
  } else {
    byQuarter.forEach((r, idx) => {
      const row = overview.addRow([
        r.label,
        r.totalOrders ?? 0,
        r.completedOrders ?? 0,
        r.cancelledOrders ?? 0,
        r.discountAmount ?? 0,
        r.allOrdersAmount ?? r.totalAmount ?? 0,
        r.completedAmount ?? r.totalAmount ?? 0,
      ]);
      styleDataRow(row, OVERVIEW_COLS, [5, 6, 7], [2, 3, 4], idx % 2 === 1);
    });
    const qTotalRow = overview.addRow([
      `TỔNG CỘNG 4 QUÝ (${data.year})`,
      byQuarter.reduce((sum, r) => sum + Number(r.totalOrders || 0), 0),
      byQuarter.reduce((sum, r) => sum + Number(r.completedOrders || 0), 0),
      byQuarter.reduce((sum, r) => sum + Number(r.cancelledOrders || 0), 0),
      byQuarter.reduce((sum, r) => sum + Number(r.discountAmount || 0), 0),
      byQuarter.reduce(
        (sum, r) => sum + Number(r.allOrdersAmount ?? r.totalAmount ?? 0),
        0,
      ),
      byQuarter.reduce(
        (sum, r) => sum + Number(r.completedAmount ?? r.totalAmount ?? 0),
        0,
      ),
    ]);
    styleTotalRow(qTotalRow, OVERVIEW_COLS, [5, 6, 7], [2, 3, 4]);
  }

  overview.addRow([]);

  // Mục 3: Top 5 Sản phẩm — Tổng tiền theo Quý (tương đương Bảng 2 trong In PDF)
  const sec3Row = overview.addRow([
    `3. TOP 5 SẢN PHẨM — TỔNG TIỀN THEO QUÝ NĂM ${data.year}`,
  ]);
  styleSectionTitleRow(overview, sec3Row.number, OVERVIEW_COLS);

  const top5Head = overview.addRow([
    'Hạng',
    'Sản phẩm',
    `Quý 1/${data.year} (VNĐ)`,
    `Quý 2/${data.year} (VNĐ)`,
    `Quý 3/${data.year} (VNĐ)`,
    `Quý 4/${data.year} (VNĐ)`,
    'Tổng năm (VNĐ)',
  ]);
  styleTableHeaderRow(top5Head, OVERVIEW_COLS);

  if (top5Products.length === 0) {
    const emptyR = overview.addRow(['Chưa có dữ liệu Top 5 sản phẩm theo quý']);
    overview.mergeCells(emptyR.number, 1, emptyR.number, OVERVIEW_COLS);
    styleDataRow(emptyR, OVERVIEW_COLS, [], [1]);
  } else {
    top5Products.forEach((p, idx) => {
      const row = overview.addRow([
        `#${p.rank}`,
        p.productName,
        p.q1,
        p.q2,
        p.q3,
        p.q4,
        p.totalRevenue,
      ]);
      styleDataRow(row, OVERVIEW_COLS, [3, 4, 5, 6, 7], [1], idx % 2 === 1);
      row.getCell(7).font = { bold: true };
    });
    const top5Total = overview.addRow([
      'TỔNG',
      `Top ${top5Products.length} sản phẩm`,
      top5Products.reduce((sum, p) => sum + Number(p.q1 || 0), 0),
      top5Products.reduce((sum, p) => sum + Number(p.q2 || 0), 0),
      top5Products.reduce((sum, p) => sum + Number(p.q3 || 0), 0),
      top5Products.reduce((sum, p) => sum + Number(p.q4 || 0), 0),
      top5Products.reduce((sum, p) => sum + Number(p.totalRevenue || 0), 0),
    ]);
    styleTotalRow(top5Total, OVERVIEW_COLS, [3, 4, 5, 6, 7], [1]);
  }

  overview.addRow([]);

  // Mục 4: Top 10 Khách hàng theo Tổng chi tiêu & Tổng mua (tương đương Bảng 3 trong In PDF)
  const sec4Row = overview.addRow([
    '4. TOP 10 KHÁCH HÀNG THEO TỔNG CHI TIÊU & TỔNG MUA',
  ]);
  styleSectionTitleRow(overview, sec4Row.number, OVERVIEW_COLS);

  const custHead = overview.addRow([
    'Hạng',
    'Khách hàng',
    'Email',
    '',
    'Số đơn',
    'Tổng mua (SP)',
    'Tổng chi tiêu (VNĐ)',
  ]);
  overview.mergeCells(custHead.number, 3, custHead.number, 4);
  styleTableHeaderRow(custHead, OVERVIEW_COLS);

  if (topCustomers.length === 0) {
    const emptyR = overview.addRow(['Chưa có dữ liệu khách hàng trong kỳ']);
    overview.mergeCells(emptyR.number, 1, emptyR.number, OVERVIEW_COLS);
    styleDataRow(emptyR, OVERVIEW_COLS, [], [1]);
  } else {
    topCustomers.forEach((c, idx) => {
      const row = overview.addRow([
        `#${idx + 1}`,
        c.name,
        c.email,
        '',
        c.orderCount ?? 0,
        c.totalItemsPurchased ?? 0,
        c.totalSpend ?? 0,
      ]);
      overview.mergeCells(row.number, 3, row.number, 4);
      styleDataRow(row, OVERVIEW_COLS, [7], [1, 5, 6], idx % 2 === 1);
      row.getCell(7).font = { bold: true };
    });
    const custTotal = overview.addRow([
      'TỔNG',
      `Top ${topCustomers.length} khách hàng`,
      '',
      '',
      topCustomers.reduce((sum, c) => sum + Number(c.orderCount || 0), 0),
      topCustomers.reduce(
        (sum, c) => sum + Number(c.totalItemsPurchased || 0),
        0,
      ),
      topCustomers.reduce((sum, c) => sum + Number(c.totalSpend || 0), 0),
    ]);
    overview.mergeCells(custTotal.number, 3, custTotal.number, 4);
    styleTotalRow(custTotal, OVERVIEW_COLS, [7], [1, 5, 6]);
  }

  if (topVendors.length > 0) {
    overview.addRow([]);

    // Mục 5: Top Gian hàng đạt doanh số cao nhất
    const sec5Row = overview.addRow(['5. TOP GIAN HÀNG ĐẠT DOANH SỐ CAO NHẤT']);
    styleSectionTitleRow(overview, sec5Row.number, OVERVIEW_COLS);

    const vendorHead = overview.addRow([
      'Hạng',
      'Gian hàng (Vendor)',
      'Đơn hàng',
      'SL bán (SP)',
      'Doanh số GMV (VNĐ)',
      'Thuế nộp sàn (VNĐ)',
      'Thực nhận Vendor (VNĐ)',
    ]);
    styleTableHeaderRow(vendorHead, OVERVIEW_COLS);

    topVendors.forEach((v, idx) => {
      const row = overview.addRow([
        `#${idx + 1}`,
        v.name,
        v.orderCount ?? 0,
        v.itemsSold ?? 0,
        v.sales ?? 0,
        v.tax ?? 0,
        v.netEarnings ?? 0,
      ]);
      styleDataRow(row, OVERVIEW_COLS, [5, 6, 7], [1, 3, 4], idx % 2 === 1);
    });
    const vendorTotal = overview.addRow([
      'TỔNG',
      `Top ${topVendors.length} gian hàng`,
      topVendors.reduce((sum, v) => sum + Number(v.orderCount || 0), 0),
      topVendors.reduce((sum, v) => sum + Number(v.itemsSold || 0), 0),
      topVendors.reduce((sum, v) => sum + Number(v.sales || 0), 0),
      topVendors.reduce((sum, v) => sum + Number(v.tax || 0), 0),
      topVendors.reduce((sum, v) => sum + Number(v.netEarnings || 0), 0),
    ]);
    styleTotalRow(vendorTotal, OVERVIEW_COLS, [5, 6, 7], [1, 3, 4]);
  }

  overview.addRow([]);
  const footerRow = overview.addRow([
    'Hệ thống MIVA Fashion — Báo cáo tự động',
    '',
    '',
    '',
    'Người lập báo cáo: Quản trị viên',
    '',
    '',
  ]);
  overview.mergeCells(footerRow.number, 1, footerRow.number, 4);
  overview.mergeCells(footerRow.number, 5, footerRow.number, 7);
  footerRow.font = { italic: true, size: 9.5, color: { argb: 'FF64748B' } };
  footerRow.getCell(5).alignment = { horizontal: 'right' };

  overview.columns = [
    { width: 16 },
    { width: 32 },
    { width: 18 },
    { width: 18 },
    { width: 20 },
    { width: 22 },
    { width: 24 },
  ];

  // =========================================================================
  // SHEETS CHI TIẾT: TheoThang, TheoQuy, TheoNam, Top5SP_TheoQuy, TopKhachHang,
  // TheoNhanVien, TheoSanPham, TopGianHang
  // =========================================================================
  const addPeriodSheet = (
    name: string,
    totalLabel: string,
    rows: PeriodStatExportRow[],
  ) => {
    const sheet = wb.addWorksheet(name);
    sheet.columns = [
      { header: 'Kỳ thời gian', key: 'label' },
      { header: 'Tổng đơn', key: 'totalOrders' },
      { header: 'Đơn hoàn thành', key: 'completedOrders' },
      { header: 'Đơn hủy', key: 'cancelledOrders' },
      { header: 'Tổng tạm tính (VNĐ)', key: 'subtotalAmount' },
      { header: 'Giảm giá KM / Voucher (VNĐ)', key: 'discountAmount' },
      { header: 'Tổng tiền tất cả HĐ (VNĐ)', key: 'allOrdersAmount' },
      { header: 'Tổng tiền HĐ hoàn tất (VNĐ)', key: 'totalAmount' },
    ];
    styleHeaderRow(sheet);
    rows.forEach((r, idx) => {
      const row = sheet.addRow({
        label: r.label,
        totalOrders: r.totalOrders ?? 0,
        completedOrders: r.completedOrders ?? 0,
        cancelledOrders: r.cancelledOrders ?? 0,
        subtotalAmount: r.subtotalAmount ?? 0,
        discountAmount: r.discountAmount ?? 0,
        allOrdersAmount: r.allOrdersAmount ?? r.totalAmount ?? 0,
        totalAmount: r.completedAmount ?? r.totalAmount ?? 0,
      });
      styleDataRow(row, 8, [5, 6, 7, 8], [2, 3, 4], idx % 2 === 1);
    });
    if (rows.length > 0) {
      const totalRow = sheet.addRow({
        label: totalLabel,
        totalOrders: rows.reduce(
          (acc, r) => acc + Number(r.totalOrders || 0),
          0,
        ),
        completedOrders: rows.reduce(
          (acc, r) => acc + Number(r.completedOrders || 0),
          0,
        ),
        cancelledOrders: rows.reduce(
          (acc, r) => acc + Number(r.cancelledOrders || 0),
          0,
        ),
        subtotalAmount: rows.reduce(
          (acc, r) => acc + Number(r.subtotalAmount || 0),
          0,
        ),
        discountAmount: rows.reduce(
          (acc, r) => acc + Number(r.discountAmount || 0),
          0,
        ),
        allOrdersAmount: rows.reduce(
          (acc, r) => acc + Number(r.allOrdersAmount ?? r.totalAmount ?? 0),
          0,
        ),
        totalAmount: rows.reduce(
          (acc, r) => acc + Number(r.completedAmount ?? r.totalAmount ?? 0),
          0,
        ),
      });
      styleTotalRow(totalRow, 8, [5, 6, 7, 8], [2, 3, 4]);
    }
    autoFitColumns(sheet);
  };

  addPeriodSheet('TheoThang', `TỔNG CỘNG 12 THÁNG (${data.year})`, byMonth);
  addPeriodSheet('TheoQuy', `TỔNG CỘNG 4 QUÝ (${data.year})`, byQuarter);
  addPeriodSheet('TheoNam', 'TỔNG CỘNG TẤT CẢ CÁC NĂM', byYear);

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
  styleHeaderRow(top5Sheet);
  top5Products.forEach((p, idx) => {
    const row = top5Sheet.addRow(p);
    styleDataRow(row, 9, [4, 5, 6, 7, 8], [1, 9], idx % 2 === 1);
  });
  if (top5Products.length > 0) {
    const totalRow = top5Sheet.addRow({
      rank: 'TỔNG',
      productName: `Top ${top5Products.length} sản phẩm`,
      category: '',
      q1: top5Products.reduce((sum, p) => sum + Number(p.q1 || 0), 0),
      q2: top5Products.reduce((sum, p) => sum + Number(p.q2 || 0), 0),
      q3: top5Products.reduce((sum, p) => sum + Number(p.q3 || 0), 0),
      q4: top5Products.reduce((sum, p) => sum + Number(p.q4 || 0), 0),
      totalRevenue: top5Products.reduce(
        (sum, p) => sum + Number(p.totalRevenue || 0),
        0,
      ),
      totalQuantity: top5Products.reduce(
        (sum, p) => sum + Number(p.totalQuantity || 0),
        0,
      ),
    });
    styleTotalRow(totalRow, 9, [4, 5, 6, 7, 8], [1, 9]);
  }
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
  styleHeaderRow(custSheet);
  topCustomers.forEach((c, idx) => {
    const row = custSheet.addRow({ rank: idx + 1, ...c });
    styleDataRow(row, 6, [6], [1, 4, 5], idx % 2 === 1);
  });
  if (topCustomers.length > 0) {
    const totalRow = custSheet.addRow({
      rank: 'TỔNG',
      name: `Top ${topCustomers.length} khách hàng`,
      email: '',
      orderCount: topCustomers.reduce(
        (sum, c) => sum + Number(c.orderCount || 0),
        0,
      ),
      totalItemsPurchased: topCustomers.reduce(
        (sum, c) => sum + Number(c.totalItemsPurchased || 0),
        0,
      ),
      totalSpend: topCustomers.reduce(
        (sum, c) => sum + Number(c.totalSpend || 0),
        0,
      ),
    });
    styleTotalRow(totalRow, 6, [6], [1, 4, 5]);
  }
  autoFitColumns(custSheet);

  const vendorSheet = wb.addWorksheet('TopGianHang');
  vendorSheet.columns = [
    { header: 'Hạng', key: 'rank' },
    { header: 'Gian hàng (Vendor)', key: 'name' },
    { header: 'Số đơn hàng', key: 'orderCount' },
    { header: 'Tổng SL bán', key: 'itemsSold' },
    { header: 'Doanh số GMV (VNĐ)', key: 'sales' },
    { header: 'Thuế nộp sàn (VNĐ)', key: 'tax' },
    { header: 'Thực nhận Vendor (VNĐ)', key: 'netEarnings' },
  ];
  styleHeaderRow(vendorSheet);
  topVendors.forEach((v, idx) => {
    const row = vendorSheet.addRow({
      rank: idx + 1,
      name: v.name,
      orderCount: v.orderCount ?? 0,
      itemsSold: v.itemsSold ?? 0,
      sales: v.sales ?? 0,
      tax: v.tax ?? 0,
      netEarnings: v.netEarnings ?? 0,
    });
    styleDataRow(row, 7, [5, 6, 7], [1, 3, 4], idx % 2 === 1);
  });
  if (topVendors.length > 0) {
    const totalRow = vendorSheet.addRow({
      rank: 'TỔNG',
      name: `Top ${topVendors.length} gian hàng`,
      orderCount: topVendors.reduce(
        (sum, v) => sum + Number(v.orderCount || 0),
        0,
      ),
      itemsSold: topVendors.reduce(
        (sum, v) => sum + Number(v.itemsSold || 0),
        0,
      ),
      sales: topVendors.reduce((sum, v) => sum + Number(v.sales || 0), 0),
      tax: topVendors.reduce((sum, v) => sum + Number(v.tax || 0), 0),
      netEarnings: topVendors.reduce(
        (sum, v) => sum + Number(v.netEarnings || 0),
        0,
      ),
    });
    styleTotalRow(totalRow, 7, [5, 6, 7], [1, 3, 4]);
  }
  autoFitColumns(vendorSheet);

  const empSheet = wb.addWorksheet('TheoNhanVien');
  empSheet.columns = [
    { header: 'STT', key: 'stt' },
    { header: 'Mã NV', key: 'employeeCode' },
    { header: 'Nhân viên phụ trách', key: 'fullName' },
    { header: 'Phòng ban', key: 'department' },
    { header: 'Số HĐ phụ trách', key: 'totalOrders' },
    { header: 'HĐ Hoàn tất', key: 'completedOrders' },
    { header: 'HĐ Đã hủy', key: 'cancelledOrders' },
    { header: 'Tổng KM trên HĐ (VNĐ)', key: 'discountAmount' },
    { header: 'Tổng tiền tất cả HĐ (VNĐ)', key: 'totalOrderAmount' },
    { header: 'Tổng tiền HĐ hoàn tất (VNĐ)', key: 'completedAmount' },
  ];
  styleHeaderRow(empSheet);
  byEmployee.forEach((e, idx) => {
    const row = empSheet.addRow({
      stt: idx + 1,
      employeeCode: e.employeeCode,
      fullName: e.fullName,
      department: e.department,
      totalOrders: e.totalOrders ?? 0,
      completedOrders: e.completedOrders ?? 0,
      cancelledOrders: e.cancelledOrders ?? 0,
      discountAmount: e.discountAmount ?? 0,
      totalOrderAmount: e.totalOrderAmount ?? 0,
      completedAmount: e.completedAmount ?? 0,
    });
    styleDataRow(row, 10, [8, 9, 10], [1, 5, 6, 7], idx % 2 === 1);
  });
  if (byEmployee.length > 0) {
    const totalRow = empSheet.addRow({
      stt: 'TỔNG',
      employeeCode: '',
      fullName: `${byEmployee.length} nhân viên`,
      department: '',
      totalOrders: byEmployee.reduce(
        (sum, e) => sum + Number(e.totalOrders || 0),
        0,
      ),
      completedOrders: byEmployee.reduce(
        (sum, e) => sum + Number(e.completedOrders || 0),
        0,
      ),
      cancelledOrders: byEmployee.reduce(
        (sum, e) => sum + Number(e.cancelledOrders || 0),
        0,
      ),
      discountAmount: byEmployee.reduce(
        (sum, e) => sum + Number(e.discountAmount || 0),
        0,
      ),
      totalOrderAmount: byEmployee.reduce(
        (sum, e) => sum + Number(e.totalOrderAmount || 0),
        0,
      ),
      completedAmount: byEmployee.reduce(
        (sum, e) => sum + Number(e.completedAmount || 0),
        0,
      ),
    });
    styleTotalRow(totalRow, 10, [8, 9, 10], [1, 5, 6, 7]);
  }
  autoFitColumns(empSheet);

  const prodSheet = wb.addWorksheet('TheoSanPham');
  prodSheet.columns = [
    { header: 'STT', key: 'stt' },
    { header: 'Sản phẩm', key: 'productName' },
    { header: 'Loại sản phẩm', key: 'categoryName' },
    { header: 'Gian hàng (Vendor)', key: 'vendorName' },
    { header: 'Số HĐ chứa SP', key: 'orderCount' },
    { header: 'Tổng SL bán', key: 'totalQuantity' },
    { header: 'Đơn giá TB (VNĐ)', key: 'unitPrice' },
    { header: 'Tổng tiền tất cả HĐ (VNĐ)', key: 'allGrossAmount' },
    { header: 'Tổng tiền HĐ hoàn tất (VNĐ)', key: 'netAmount' },
  ];
  styleHeaderRow(prodSheet);
  byProduct.forEach((p, idx) => {
    const row = prodSheet.addRow({
      stt: idx + 1,
      productName: p.productName,
      categoryName: p.categoryName,
      vendorName: p.vendorName,
      orderCount: p.orderCount ?? 0,
      totalQuantity: p.totalQuantity ?? p.allQuantity ?? 0,
      unitPrice: p.unitPrice ?? 0,
      allGrossAmount: p.allGrossAmount ?? 0,
      netAmount: p.netAmount ?? p.grossAmount ?? 0,
    });
    styleDataRow(row, 9, [7, 8, 9], [1, 5, 6], idx % 2 === 1);
  });
  if (byProduct.length > 0) {
    const totalRow = prodSheet.addRow({
      stt: 'TỔNG',
      productName: `${byProduct.length} sản phẩm`,
      categoryName: '',
      vendorName: '',
      orderCount: byProduct.reduce(
        (sum, p) => sum + Number(p.orderCount || 0),
        0,
      ),
      totalQuantity: byProduct.reduce(
        (sum, p) => sum + Number(p.totalQuantity ?? p.allQuantity ?? 0),
        0,
      ),
      unitPrice: '',
      allGrossAmount: byProduct.reduce(
        (sum, p) => sum + Number(p.allGrossAmount || 0),
        0,
      ),
      netAmount: byProduct.reduce(
        (sum, p) => sum + Number(p.netAmount ?? p.grossAmount ?? 0),
        0,
      ),
    });
    styleTotalRow(totalRow, 9, [8, 9], [1, 5, 6]);
  }
  autoFitColumns(prodSheet);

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
