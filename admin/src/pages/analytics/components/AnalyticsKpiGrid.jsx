import {
  ShoppingBag,
  Users,
  Package,
  Percent,
  Building2,
  Store,
  Coins,
  Wallet,
  CheckCircle2,
} from 'lucide-react';
import { Badge } from '../../../components/ui';
import { formatVND } from '../../../utils/formatHelpers';

export default function AnalyticsKpiGrid({ summary, financeConfig, period }) {
  const kpiCards = [
    {
      title: 'Thu Nhập Vendor',
      value: formatVND(summary.vendorNetRevenue),
      sub: 'GMV trừ thuế sàn',
      icon: Building2,
      color: 'text-[#1A3A2C] dark:text-[#6BB392]',
      bg: 'bg-[#EEF5F1] dark:bg-[#1A3A2C]/50',
    },
    {
      title: 'Tổng Sản Phẩm',
      value: (summary.totalProductsCount || 0).toLocaleString(),
      sub: 'Đang lưu hành trên sàn',
      icon: Package,
      color: 'text-[#B08A2E] dark:text-[#DEC47E]',
      bg: 'bg-[#FBF7EC] dark:bg-[#C9A84C]/15',
    },
    {
      title: 'Tổng Đơn Hàng',
      value: (summary.totalOrdersCount || 0).toLocaleString(),
      sub:
        summary.totalSystemOrdersCount && summary.totalOrdersCount !== summary.totalSystemOrdersCount
          ? `${summary.completedOrdersCount} hoàn tất / ${summary.totalSystemOrdersCount} đơn toàn sàn`
          : `${summary.completedOrdersCount} đơn hoàn tất`,
      icon: ShoppingBag,
      color: 'text-[#2A5C4A] dark:text-[#579678]',
      bg: 'bg-[#EEF5F1] dark:bg-[#2A5C4A]/30',
    },
    {
      title: 'Khách Hàng',
      value: (summary.activeClientsCount || 0).toLocaleString(),
      sub: `${summary.activeClientsCount ?? 0} hoạt động / ${summary.totalClientsCount ?? 0} tài khoản`,
      icon: Users,
      color: 'text-teal-700 dark:text-teal-400',
      bg: 'bg-teal-50 dark:bg-teal-950/60',
    },
    {
      title: 'Tỷ Lệ Hoàn Tất',
      value: `${summary.conversionRate}%`,
      sub: `${summary.cancelledOrdersCount} đơn bị hủy`,
      icon: CheckCircle2,
      color: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-100 dark:bg-amber-950/60',
    },
  ];

  return (
    <>
      {/* Admin Revenue Breakdown Banner */}
      <div className="rounded-2xl p-6 bg-gradient-to-br from-[#08130E] via-[#132A20] to-[#0E2219] text-white shadow-xl relative overflow-hidden border border-[#C9A84C]/25">
        <div className="absolute -right-8 -top-8 w-60 h-60 bg-[#2A5C4A]/25 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -left-8 -bottom-8 w-60 h-60 bg-[#C9A84C]/15 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <div className="flex flex-col md:flex-row md:items-center justify-between pb-6 border-b border-[#1E3B2E] gap-4">
            <div>
              <div className="flex items-center gap-2 text-[#DEC47E] text-sm font-semibold mb-1">
                <Coins className="w-4 h-4 text-[#C9A84C]" />
                <span>DOANH THU THỰC TẾ CỦA ADMIN SÀN (PLATFORM REVENUE)</span>
              </div>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
                {formatVND(summary.totalAdminRevenue)}
              </h2>
              <p className="text-xs text-[#A3B8AE] mt-1">
                {summary.vendorFeeRevenue > 0
                  ? `Doanh thu nền tảng = Phí ĐK vendor (${formatVND(summary.vendorFeeRevenue)}) + Thuế sàn ${financeConfig.commissionTaxRate}% (${formatVND(summary.orderTaxRevenue)})`
                  : `Doanh thu sàn trong kỳ = Thuế sàn ${financeConfig.commissionTaxRate}% trên đơn hoàn tất (${formatVND(summary.orderTaxRevenue)}) • Lũy kế phí ĐK toàn sàn: ${formatVND(summary.allTimeVendorFeeRevenue ?? 0)}`}
              </p>
            </div>
          </div>

          {/* 4 Pillars Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-6">
            <div className="bg-white/5 backdrop-blur rounded-xl p-4 border border-white/10">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-[#C5D6CE] flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-[#C9A84C]" />
                  Phí Đăng Ký Kinh Doanh
                </span>
                <Badge variant="outline" className="border-[#C9A84C]/40 text-[#DEC47E] text-[10px] bg-[#C9A84C]/15">
                  {formatVND(financeConfig.vendorRegistrationFee)} / shop
                </Badge>
              </div>
              <p className="text-xl font-bold text-white">{formatVND(summary.vendorFeeRevenue)}</p>
              <p className="text-xs text-[#8AA398] mt-1">
                {period === 'all'
                  ? `${summary.activeVendorsCount} vendor hoạt động đã nộp phí`
                  : `${summary.newVendorsInPeriod || 0} vendor mới trong kỳ (Lũy kế: ${summary.activeVendorsCount} shop)`}
              </p>
            </div>

            <div className="bg-white/5 backdrop-blur rounded-xl p-4 border border-white/10">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-[#C5D6CE] flex items-center gap-1.5">
                  <Percent className="w-3.5 h-3.5 text-emerald-400" />
                  Thuế / Hoa Hồng Sàn
                </span>
                <Badge variant="outline" className="border-emerald-400/40 text-emerald-300 text-[10px] bg-emerald-500/10">
                  {financeConfig.commissionTaxRate}% mỗi đơn
                </Badge>
              </div>
              <p className="text-xl font-bold text-white">{formatVND(summary.orderTaxRevenue)}</p>
              <p className="text-xs text-[#8AA398] mt-1">
                Trích từ {summary.completedOrdersCount} đơn hoàn tất trong kỳ
              </p>
            </div>

            <div className="bg-white/5 backdrop-blur rounded-xl p-4 border border-white/10">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-[#C5D6CE] flex items-center gap-1.5">
                  <ShoppingBag className="w-3.5 h-3.5 text-teal-400" />
                  Tổng GMV Giao Dịch
                </span>
                <Badge variant="outline" className="border-teal-400/40 text-teal-300 text-[10px] bg-teal-500/10">
                  Hàng hóa
                </Badge>
              </div>
              <p className="text-xl font-bold text-white">{formatVND(summary.totalGmv)}</p>
              <p className="text-xs text-[#8AA398] mt-1">
                Tổng giá trị đơn hàng hoàn tất trong kỳ
              </p>
            </div>

            <div className="bg-white/5 backdrop-blur rounded-xl p-4 border border-white/10">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-[#C5D6CE] flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5 text-[#DEC47E]" />
                  Thực Thu Sàn (Cash-in)
                </span>
                <Badge variant="outline" className="border-[#C9A84C]/40 text-[#DEC47E] text-[10px] bg-[#C9A84C]/15">
                  Tiền về ví sàn
                </Badge>
              </div>
              <p className="text-xl font-bold text-white">{formatVND(summary.totalCashIn)}</p>
              <p className="text-xs text-[#8AA398] mt-1">
                Online đã thanh toán + COD giao thành công
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Cards (5 Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {kpiCards.map((card, idx) => (
          <div key={idx} className="bg-white dark:bg-slate-900 transition-colors p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {card.title}
              </span>
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${card.bg}`}>
                <card.icon className={`w-4 h-4 ${card.color}`} />
              </div>
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 leading-snug">{card.value}</h3>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">{card.sub}</p>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
