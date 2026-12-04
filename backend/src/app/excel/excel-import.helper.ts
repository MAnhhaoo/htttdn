import ExcelJS from 'exceljs';
import { z } from 'zod';

const StockImportRowSchema = z.object({
  variantId: z.uuid('variantId không đúng định dạng UUID'),
  importQuantity: z.coerce
    .number()
    .int('Số lượng nhập phải là số nguyên')
    .min(0, 'Số lượng nhập không được âm')
    .max(100_000, 'Số lượng nhập quá lớn'),
  note: z.string().trim().max(500).optional(),
});

export interface ParsedStockImportRow {
  rowNumber: number;
  variantId: string;
  importQuantity: number;
  note?: string;
}

export interface StockImportRowError {
  rowNumber: number;
  message: string;
}

function primitiveToString(val: unknown): string {
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  return '';
}

function cellToString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object' && 'text' in value) {
    return primitiveToString(value.text);
  }
  if (typeof value === 'object' && 'result' in value) {
    return primitiveToString(value.result);
  }
  return primitiveToString(value);
}

export async function parseStockImportExcel(buffer: Buffer): Promise<{
  validRows: ParsedStockImportRow[];
  skippedZeroCount: number;
  errors: StockImportRowError[];
}> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  const sheet = wb.worksheets[0];
  if (!sheet) {
    return {
      validRows: [],
      skippedZeroCount: 0,
      errors: [{ rowNumber: 1, message: 'File Excel không có sheet dữ liệu' }],
    };
  }

  const headerMap = new Map<string, number>();
  const headerRow = sheet.getRow(1);
  headerRow.eachCell((cell, colNumber) => {
    const key = cellToString(cell.value).toLowerCase();
    if (key) headerMap.set(key, colNumber);
  });

  const variantCol = headerMap.get('variantid') ?? 1;
  const qtyCol =
    headerMap.get('importquantity') ??
    headerMap.get('quantity') ??
    headerMap.get('soluongnhap') ??
    6;
  const noteCol = headerMap.get('note') ?? headerMap.get('ghichu') ?? 7;

  const validRows: ParsedStockImportRow[] = [];
  const errors: StockImportRowError[] = [];
  let skippedZeroCount = 0;

  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const rawVariantId = cellToString(row.getCell(variantCol).value);
    const rawQty = cellToString(row.getCell(qtyCol).value);
    const rawNote = cellToString(row.getCell(noteCol).value);

    if (!rawVariantId && !rawQty) return;

    const parsed = StockImportRowSchema.safeParse({
      variantId: rawVariantId,
      importQuantity: rawQty === '' ? 0 : Number(rawQty),
      note: rawNote || undefined,
    });

    if (!parsed.success) {
      errors.push({
        rowNumber,
        message: parsed.error.issues.map((i) => i.message).join('; '),
      });
      return;
    }

    if (parsed.data.importQuantity === 0) {
      skippedZeroCount += 1;
      return;
    }

    validRows.push({
      rowNumber,
      variantId: parsed.data.variantId,
      importQuantity: parsed.data.importQuantity,
      note: parsed.data.note,
    });
  });

  return { validRows, skippedZeroCount, errors };
}
