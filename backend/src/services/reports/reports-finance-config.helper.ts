import { AppLogger as Logger } from '../../config/logger.config';
import * as fs from 'fs';
import * as path from 'path';

export interface FinanceConfigTier {
  id: string;
  effectiveFrom: string;
  commissionTaxRate: number;
  vendorRegistrationFee: number;
  note?: string;
}

export interface MonthlyStatRow {
  month: number;
  quarter: number;
  label: string;
  totalOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  subtotalAmount: number;
  discountAmount: number;
  totalAmount: number;
  allOrdersAmount: number;
}

const DEFAULT_FINANCE_TIERS: FinanceConfigTier[] = [
  {
    id: 'init-config-2020',
    effectiveFrom: '2020-01-01T00:00:00.000Z',
    commissionTaxRate: 8,
    vendorRegistrationFee: 2000000,
    note: 'Cấu hình tài chính khởi tạo ban đầu (8% thuế sàn, 2tr phí đăng ký vendor)',
  },
];

export function getFinanceConfigFilePath(): string {
  return path.join(process.cwd(), 'data', 'finance-config.json');
}

export function loadFinanceConfigHistory(logger: Logger): FinanceConfigTier[] {
  try {
    const filePath = getFinanceConfigFilePath();
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw) as { history?: FinanceConfigTier[] };
      if (Array.isArray(parsed?.history) && parsed.history.length > 0) {
        return [...parsed.history]
          .sort(
            (a, b) =>
              new Date(a.effectiveFrom).getTime() -
              new Date(b.effectiveFrom).getTime(),
          )
          .map((tier) => ({ ...tier }));
      }
    }
  } catch (e) {
    logger.warn(
      `Error reading finance config history: ${(e as Error).message}`,
    );
  }
  return DEFAULT_FINANCE_TIERS.map((tier) => ({ ...tier }));
}

export function getFinanceTierForDate(
  date: Date | string,
  history: FinanceConfigTier[],
): FinanceConfigTier {
  const targetTime = new Date(date).getTime();
  for (let i = history.length - 1; i >= 0; i--) {
    if (new Date(history[i].effectiveFrom).getTime() <= targetTime) {
      return history[i];
    }
  }
  return history[0];
}

export function persistNewFinanceConfig(
  history: FinanceConfigTier[],
  dto: {
    commissionTaxRate: number;
    vendorRegistrationFee: number;
    note?: string;
  },
): { current: FinanceConfigTier; history: FinanceConfigTier[] } {
  const current = history[history.length - 1];
  const parsedRate = Number(dto.commissionTaxRate);
  const parsedFee = Number(dto.vendorRegistrationFee);
  const newTier: FinanceConfigTier = {
    id: `config-${Date.now()}`,
    effectiveFrom: new Date().toISOString(),
    commissionTaxRate: Math.max(
      0,
      Math.min(
        100,
        Number.isFinite(parsedRate) ? parsedRate : current.commissionTaxRate,
      ),
    ),
    vendorRegistrationFee: Math.max(
      0,
      Number.isFinite(parsedFee) ? parsedFee : current.vendorRegistrationFee,
    ),
    note:
      dto.note ||
      `Điều chỉnh cấu hình mới: Thuế sàn ${dto.commissionTaxRate}%, Phí đăng ký vendor ${dto.vendorRegistrationFee}đ`,
  };

  const nextHistory = [...history, newTier];
  const filePath = getFinanceConfigFilePath();
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(
    filePath,
    JSON.stringify({ history: nextHistory }, null, 2),
    'utf-8',
  );
  return { current: newTier, history: nextHistory };
}

export function computeOrderNetRatio(
  subtotalAmount: unknown,
  discountAmount: unknown,
): number {
  const orderSubtotal = Number(subtotalAmount || 0);
  const orderDiscount = Number(discountAmount || 0);
  return orderSubtotal > 0 && orderDiscount > 0
    ? Math.max(0, orderSubtotal - orderDiscount) / orderSubtotal
    : 1;
}

export function aggregateQuartersFromMonths(
  months: MonthlyStatRow[],
  targetYear: number,
) {
  return [1, 2, 3, 4].map((q) => {
    const monthsInQ = months.filter((m) => m.quarter === q);
    return {
      quarter: q,
      label: `Quý ${q}/${targetYear} (T${(q - 1) * 3 + 1} - T${q * 3})`,
      totalOrders: monthsInQ.reduce((s, m) => s + m.totalOrders, 0),
      completedOrders: monthsInQ.reduce((s, m) => s + m.completedOrders, 0),
      cancelledOrders: monthsInQ.reduce((s, m) => s + m.cancelledOrders, 0),
      subtotalAmount: monthsInQ.reduce((s, m) => s + m.subtotalAmount, 0),
      discountAmount: monthsInQ.reduce((s, m) => s + m.discountAmount, 0),
      totalAmount: monthsInQ.reduce((s, m) => s + m.totalAmount, 0),
      allOrdersAmount: monthsInQ.reduce((s, m) => s + m.allOrdersAmount, 0),
    };
  });
}
