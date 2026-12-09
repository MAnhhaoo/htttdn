import { useState } from 'react';
import {
  User,
  Mail,
  Phone,
  MapPin,
  Calendar,
  Edit,
  Lock,
  Unlock,
  ArrowUpRight,
  ShoppingBag,
  Star,
  Wallet,
  Building2,
  Briefcase,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { Badge, Button } from '../../components/ui';
import { formatCurrency, formatDate, formatShortOrderCode } from '../../utils/formatHelpers';
import {
  GENDER_LABELS,
  ORDER_STATUS_META,
  ROLE_LABELS,
  formatFullAddress,
  formatUserAccountCode,
  getRoleBadgeClass,
} from './userMeta';

// Panel Sub: hiển thị chi tiết tài khoản đang chọn, thống kê mua hàng, đơn gần đây & sổ địa chỉ
export default function UserSubPanel({
  user,
  detailData,
  loadingDetail,
  onViewModal,
  onEdit,
  onToggleStatus,
}) {
  const [subTab, setSubTab] = useState('orders'); // 'orders' | 'addresses'

  if (!user) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-10 text-center text-xs text-slate-400">
        <User className="w-9 h-9 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
        Chọn một tài khoản bên trái để xem hồ sơ chi tiết, đơn hàng và sổ địa chỉ.
      </div>
    );
  }

  const fullUser = detailData || user;
  const code = formatUserAccountCode(fullUser);
  const isLocked = fullUser.status === 'inactive';
  const isCustomer = fullUser.role === 'customer' || fullUser.role === 'client';
  const stats = detailData?.stats || null;
  const recentOrders = detailData?.recentOrders || [];
  const addresses = detailData?.addresses || [];

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col lg:sticky lg:top-0">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-full bg-[#EEF5F1] dark:bg-[#1A3A2C]/60 text-[#1A3A2C] dark:text-[#DEC47E] flex items-center justify-center font-bold text-base overflow-hidden shrink-0 border border-[#B9D6C6]/70 dark:border-[#2A5C4A]">
            {fullUser.avatarUrl ? (
              <img
                src={fullUser.avatarUrl}
                alt={fullUser.fullName}
                className="w-full h-full object-cover"
              />
            ) : (
              fullUser.fullName?.charAt(0)?.toUpperCase() || '?'
            )}
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {fullUser.fullName || 'Chưa cập nhật tên'}
            </h3>
            <div className="flex items-center gap-1.5 flex-wrap mt-1">
              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                {code}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${getRoleBadgeClass(fullUser.role)}`}
              >
                {ROLE_LABELS[fullUser.role] || fullUser.role}
              </span>
              <Badge variant={isLocked ? 'default' : 'success'} className="!text-[10px] !py-0.5">
                {isLocked ? 'Đã khóa' : 'Hoạt động'}
              </Badge>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onViewModal(fullUser)}
          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
          title="Xem cửa sổ chi tiết"
        >
          Chi tiết
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Body */}
      <div className="p-4 space-y-3.5 text-xs">
        {/* Customer Metrics */}
        {isCustomer && (
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <ShoppingBag className="w-3 h-3" /> Đơn hàng
              </p>
              {loadingDetail && !stats ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400 mt-1.5" />
              ) : (
                <>
                  <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                    {stats?.totalOrders ?? 0}
                  </p>
                  <p className="text-[10px] text-emerald-600 dark:text-emerald-400">
                    {stats?.completedOrders ?? 0} hoàn tất
                  </p>
                </>
              )}
            </div>

            <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Wallet className="w-3 h-3" /> Chi tiêu
              </p>
              {loadingDetail && !stats ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400 mt-1.5" />
              ) : (
                <>
                  <p className="text-sm font-bold text-[#1A3A2C] dark:text-[#DEC47E] mt-0.5 truncate">
                    {formatCurrency(stats?.totalSpent || 0)}
                  </p>
                  <p className="text-[10px] text-slate-400">Đơn hoàn tất</p>
                </>
              )}
            </div>

            <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Star className="w-3 h-3" /> Đánh giá
              </p>
              {loadingDetail && !stats ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400 mt-1.5" />
              ) : (
                <>
                  <p className="text-sm font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                    {stats?.reviewsCount ?? 0}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {stats?.cancelledOrders ? `${stats.cancelledOrders} đơn hủy` : 'Không hủy'}
                  </p>
                </>
              )}
            </div>
          </div>
        )}

        {/* Contact & Profile Info */}
        <div className="rounded-xl border border-slate-100 dark:border-slate-800 p-3 space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Thông tin hồ sơ &amp; liên hệ
          </p>
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
              <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate font-medium">{fullUser.email}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
              <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{fullUser.phone || 'Chưa cập nhật SĐT'}</span>
            </div>
            <div className="flex items-start gap-2 text-slate-600 dark:text-slate-300">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
              <span>{fullUser.address || 'Chưa cập nhật địa chỉ'}</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 pt-1 border-t border-slate-100 dark:border-slate-800/80">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                Tham gia: {formatDate(fullUser.createdAt)}
              </span>
              {fullUser.gender && (
                <span>
                  Giới tính:{' '}
                  <strong className="text-slate-700 dark:text-slate-200">
                    {GENDER_LABELS[fullUser.gender] || fullUser.gender}
                  </strong>
                </span>
              )}
            </div>
            {fullUser.storeName && (
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>
                  Gian hàng: <strong>{fullUser.storeName}</strong>
                  {fullUser.taxId ? ` (MST: ${fullUser.taxId})` : ''}
                </span>
              </div>
            )}
            {fullUser.department && (
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                <Briefcase className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>
                  {fullUser.department}
                  {fullUser.position ? ` • ${fullUser.position}` : ''}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Sub Detail Tabs for Customer: Recent Orders & Saved Addresses */}
        {isCustomer && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setSubTab('orders')}
                className={`flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                  subTab === 'orders'
                    ? 'bg-white dark:bg-slate-900 text-[#1A3A2C] dark:text-[#DEC47E] shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                Đơn hàng gần đây ({recentOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setSubTab('addresses')}
                className={`flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                  subTab === 'addresses'
                    ? 'bg-white dark:bg-slate-900 text-[#1A3A2C] dark:text-[#DEC47E] shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                Sổ địa chỉ ({addresses.length})
              </button>
            </div>

            {loadingDetail && !detailData ? (
              <div className="py-6 text-center text-slate-400 flex items-center justify-center gap-1.5">
                <Loader2 className="w-4 h-4 animate-spin" /> Đang tải dữ liệu chi tiết...
              </div>
            ) : subTab === 'orders' ? (
              recentOrders.length === 0 ? (
                <p className="py-5 text-center text-slate-400 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                  Khách hàng chưa có đơn hàng nào.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-100 dark:border-slate-800 max-h-56 overflow-y-auto custom-scrollbar">
                  {recentOrders.map((o) => {
                    const st = ORDER_STATUS_META[o.status] || {
                      label: o.status,
                      variant: 'default',
                    };
                    return (
                      <li
                        key={o.id}
                        className="px-3 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                              #{formatShortOrderCode(o.orderCode || o.id)}
                            </span>
                            <Badge variant={st.variant} className="!text-[10px] !py-0 !px-1.5">
                              {st.label}
                            </Badge>
                          </div>
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            {formatDate(o.createdAt)} • {o.itemCount} SP
                            {o.paymentMethod ? ` • ${o.paymentMethod.toUpperCase()}` : ''}
                          </p>
                        </div>
                        <span className="font-semibold text-[#1A3A2C] dark:text-[#DEC47E] shrink-0">
                          {formatCurrency(o.totalAmount)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )
            ) : addresses.length === 0 ? (
              <p className="py-5 text-center text-slate-400 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                Khách hàng chưa lưu địa chỉ giao hàng nào.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-100 dark:border-slate-800 max-h-56 overflow-y-auto custom-scrollbar">
                {addresses.map((addr) => (
                  <li key={addr.id} className="p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        {addr.receiverName} • <span className="font-mono">{addr.phone}</span>
                      </span>
                      {addr.isDefault && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                          <CheckCircle2 className="w-3 h-3" /> Mặc định
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      {addr.label ? `[${addr.label}] ` : ''}
                      {formatFullAddress(addr)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          icon={Edit}
          className="bg-[#1A3A2C] hover:bg-[#2A5C4A] text-white"
          onClick={() => onEdit(fullUser)}
        >
          Chỉnh sửa
        </Button>
        <Button
          size="sm"
          variant="outline"
          icon={isLocked ? Unlock : Lock}
          className={
            isLocked
              ? 'border-emerald-200 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'border-amber-200 text-amber-700 bg-amber-50 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
          }
          onClick={() => onToggleStatus(fullUser)}
        >
          {isLocked ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}
        </Button>
      </div>
    </div>
  );
}
