import {
  Coins,
  ShoppingBag,
  Building2,
  CheckCircle2,
  Users,
} from 'lucide-react';
import { formatVND } from '../../../utils/formatHelpers';

export default function AnalyticsKpiGrid({ summary, financeConfig, period }) {
  const kpiCards = [
    {
      title: 'Doanh thu sàn (Admin)',
      value: formatVND(summary.totalAdminRevenue),
      sub:
        summary.vendorFeeRevenue > 0
          ? `Phí ĐK ${formatVND(summary.vendorFeeRevenue)} + Thuế ${financeConfig.commissionTaxRate}% (${formatVND(summary.orderTaxRevenue)})`
          : `Thuế sàn ${financeConfig.commissionTaxRate}% (${formatVND(summary.orderTaxRevenue)}) • ${summary.newVendorsInPeriod || 0} shop mới`,
      icon: Coins,
      highlight: true,
    },
    {
      title: 'Tổng GMV giao dịch',
      value: formatVND(summary.totalGmv),
      sub: `Thực thu Cash-in: ${formatVND(summary.totalCashIn)}`,
      icon: ShoppingBag,
      iconBg: 'bg-[#EEF5F1] dark:bg-[#1A3A2C]/50',
      iconColor: 'text-[#1A3A2C] dark:text-[#6BB392]',
    },
    {
      title: 'Thu nhập Vendor',
      value: formatVND(summary.vendorNetRevenue),
      sub:
        period === 'all'
          ? `GMV trừ thuế ${financeConfig.commissionTaxRate}% • ${summary.activeVendorsCount || 0} shop hoạt động`
          : `GMV trừ thuế ${financeConfig.commissionTaxRate}% • ${summary.newVendorsInPeriod || 0} shop mới`,
      icon: Building2,
      iconBg: 'bg-[#FBF7EC] dark:bg-[#C9A84C]/15',
      iconColor: 'text-[#B08A2E] dark:text-[#DEC47E]',
    },
    {
      title: 'Tổng đơn hàng',
      value: (summary.totalOrdersCount || 0).toLocaleString(),
      sub: `${summary.completedOrdersCount || 0} hoàn tất • ${summary.cancelledOrdersCount || 0} hủy (${summary.conversionRate}%)`,
      icon: CheckCircle2,
      iconBg: 'bg-teal-50 dark:bg-teal-950/50',
      iconColor: 'text-teal-700 dark:text-teal-400',
    },
    {
      title: 'Khách hàng & SP',
      value: `${(summary.activeClientsCount || 0).toLocaleString()} KH`,
      sub: `${(summary.totalProductsCount || 0).toLocaleString()} sản phẩm • ${(summary.totalItemsPurchased || 0).toLocaleString()} SP bán`,
      icon: Users,
      iconBg: 'bg-indigo-50 dark:bg-indigo-950/50',
      iconColor: 'text-indigo-700 dark:text-indigo-400',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
      {kpiCards.map((card, idx) => {
        const Icon = card.icon;
        if (card.highlight) {
          return (
            <div
              key={idx}
              className="rounded-xl p-4 bg-[#E6F4EE] dark:bg-[#143024] border border-[#B5DAC8] dark:border-[#2A5C4A] shadow-2xs flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-semibold text-[#1A3A2C] dark:text-[#AEE0C6]">
                  {card.title}
                </span>
                <div className="w-7 h-7 rounded-lg bg-white/80 dark:bg-[#1A3A2C] flex items-center justify-center shrink-0">
                  <Icon className="w-3.5 h-3.5 text-[#1A3A2C] dark:text-[#DEC47E]" />
                </div>
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-[#12291F] dark:text-white tracking-tight leading-snug">
                  {card.value}
                </h2>
                <p className="text-[11px] text-[#2A5C4A] dark:text-[#8FBFA6] mt-1 leading-snug">
                  {card.sub}
                </p>
              </div>
            </div>
          );
        }

        return (
          <div
            key={idx}
            className="rounded-xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col justify-between transition-colors"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {card.title}
              </span>
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${card.iconBg}`}>
                <Icon className={`w-3.5 h-3.5 ${card.iconColor}`} />
              </div>
            </div>
            <div>
              <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100 leading-snug">
                {card.value}
              </h3>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 leading-snug">
                {card.sub}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
