import {
  AlertTriangle,
  Truck,
  Package,
  Clock,
  ShieldAlert,
  UserCheck,
  Sparkles,
} from 'lucide-react';
import { Badge } from '../../../components/ui';
import { formatDate } from '../../../utils/formatHelpers';
import {
  getShipmentBadgeVariant,
  getShipmentStatusText,
} from '../../../utils/orderHelpers';

export default function OrderFulfillmentControls({
  order,
  shipments,
  isMergedGroup,
  selectedSubIndex,
  subOrdersCount,
  isEditable,
  assigning,
  assignedHandling,
  assignedShipper,
  assignedException,
  showEscalationAlert,
  onOpenAssignModal,
  onAutoAssign,
}) {
  return (
    <div className="bg-slate-50 dark:bg-slate-900/50 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          <UserCheck className="w-4 h-4 text-blue-600 shrink-0" />
          <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
            Nhân sự &amp; Vận chuyển {isMergedGroup ? `đơn #${selectedSubIndex + 1}` : 'nội bộ'}
          </h4>
          {shipments.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-blue-100/80 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
              {shipments.length} kiện
            </span>
          )}
        </div>
        {isEditable && (
          <button
            type="button"
            onClick={() => onOpenAssignModal()}
            disabled={assigning}
            className="px-2.5 py-1 rounded-lg bg-[#1A3A2C] hover:bg-[#2A5C4A] dark:bg-[#2A5C4A] dark:hover:bg-[#35755B] text-white text-[11px] font-semibold inline-flex items-center gap-1 shadow-xs transition shrink-0"
          >
            <UserCheck className="w-3 h-3" />
            Phân công
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2">
        {/* Ban 1: Điều phối & Liên kết Vendor */}
        <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/80 shadow-xs flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-400 uppercase flex items-center gap-1">
              <Package className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              1. Điều phối &amp; Vendor
            </span>
            {isEditable ? (
              <div className="flex items-center gap-1.5 text-[11px] shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenAssignModal(assignedHandling?.id, 'handling')}
                  disabled={assigning}
                  className="font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 hover:underline"
                  title="Đổi điều phối viên dùng chung cho cả đơn hàng"
                >
                  Đổi
                </button>
                <span className="text-slate-300 dark:text-slate-700">•</span>
                <button
                  type="button"
                  onClick={() => onAutoAssign('handling')}
                  disabled={assigning}
                  className="font-medium text-slate-500 hover:text-indigo-600 dark:text-slate-400 inline-flex items-center gap-0.5"
                  title="Tự động phân công điều phối viên"
                >
                  <Sparkles className="w-3 h-3 text-indigo-500" />
                  Auto
                </button>
              </div>
            ) : (
              assignedHandling && <Badge variant="success" size="sm">Đã giao</Badge>
            )}
          </div>

          {assignedHandling ? (
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 flex items-center justify-center font-bold text-xs shrink-0">
                {assignedHandling.fullName?.charAt(0) || 'Đ'}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-xs text-slate-800 dark:text-slate-100 truncate">
                  {assignedHandling.fullName}
                </p>
                <p className="text-[10px] text-slate-400 font-mono truncate">
                  {assignedHandling.employeeCode}
                  {assignedHandling.phone ? ` • ${assignedHandling.phone}` : ''}
                  {isMergedGroup ? ` • Chung ${subOrdersCount} đơn` : ''}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-400 italic">
              Chưa chỉ định điều phối {isMergedGroup ? `(chung ${subOrdersCount} đơn)` : ''}
            </p>
          )}
        </div>

        {/* Ban 2 + Kiện hàng & Vận chuyển nội bộ */}
        <div className="p-2.5 rounded-xl border border-blue-200/80 dark:border-blue-800/60 bg-white dark:bg-slate-800/80 shadow-xs flex flex-col justify-between gap-2">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] font-bold text-blue-700 dark:text-blue-400 uppercase flex items-center gap-1">
                <Truck className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                2. Bưu tá &amp; Kiện hàng
              </span>
              {isEditable ? (
                <div className="flex items-center gap-1.5 text-[11px] shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenAssignModal(assignedShipper?.id, 'shipping')}
                    disabled={assigning}
                    className="font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 hover:underline"
                    title="Chỉnh lại bưu tá giao nhận phụ trách đơn này"
                  >
                    Đổi
                  </button>
                  <span className="text-slate-300 dark:text-slate-700">•</span>
                  <button
                    type="button"
                    onClick={() => onAutoAssign('shipping')}
                    disabled={assigning}
                    className="font-medium text-slate-500 hover:text-blue-600 dark:text-slate-400 inline-flex items-center gap-0.5"
                    title="Hệ thống tự động phân công bưu tá"
                  >
                    <Sparkles className="w-3 h-3 text-blue-500" />
                    Auto
                  </button>
                </div>
              ) : (
                assignedShipper && <Badge variant="success" size="sm">Đã giao</Badge>
              )}
            </div>

            {assignedShipper ? (
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 flex items-center justify-center font-bold text-xs shrink-0">
                  {assignedShipper.fullName?.charAt(0) || 'S'}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-xs text-slate-800 dark:text-slate-100 truncate">
                    {assignedShipper.fullName}
                  </p>
                  <p className="text-[10px] text-slate-400 font-mono truncate">
                    {assignedShipper.employeeCode}
                    {assignedShipper.phone ? ` • ${assignedShipper.phone}` : ''}
                    {isMergedGroup ? ` • Riêng đơn #${selectedSubIndex + 1}` : ''}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-amber-600 dark:text-amber-400 italic">
                Chưa phân công bưu tá
              </p>
            )}
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-700/70 space-y-1.5">
            {shipments.length > 0 ? (
              shipments.map((shipment) => {
                const hasDifferentCarrier =
                  shipment.carrier &&
                  (!assignedShipper || shipment.carrier.id !== assignedShipper.id);
                return (
                  <div
                    key={shipment.id}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate">
                        {shipment.trackingNumber || `SP-${shipment.id.slice(0, 8)}`}
                      </span>
                      <Badge variant={getShipmentBadgeVariant(shipment.status)}>
                        {getShipmentStatusText(shipment.status)}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 shrink-0" />
                        {formatDate(shipment.updatedAt || shipment.createdAt)}
                      </span>
                      {hasDifferentCarrier && (
                        <span className="font-medium text-slate-600 dark:text-slate-300">
                          {shipment.carrier.fullName}
                        </span>
                      )}
                      {isEditable && (
                        <button
                          type="button"
                          onClick={() => onOpenAssignModal(shipment.carrier?.id || shipment.carrierId, 'shipment', shipment)}
                          disabled={assigning}
                          className="font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5"
                          title="Phân công hoặc đổi bưu tá riêng cho kiện hàng này"
                        >
                          <UserCheck className="w-3 h-3" />
                          {shipment.carrier ? 'Đổi bưu tá kiện này' : 'Phân công bưu tá'}
                        </button>
                      )}
                    </div>
                    {shipment.failedReason && (
                      <p className="text-[11px] text-red-600 dark:text-red-400 font-medium bg-red-50 dark:bg-red-950/30 px-2 py-1 rounded border border-red-200/70 dark:border-red-900/50">
                        Lý do thất bại: {shipment.failedReason}
                      </p>
                    )}
                  </div>
                );
              })
            ) : (
              <p className="text-[11px] text-slate-400 italic">
                Chưa khởi tạo kiện vận chuyển nội bộ
              </p>
            )}
          </div>
        </div>

        {/* Ban 3: Xử lý Sự cố & Ngoại lệ */}
        <div className={`p-2.5 rounded-xl border shadow-xs flex flex-col justify-between gap-2 ${
          assignedException
            ? 'border-amber-300 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20'
            : (showEscalationAlert || order.status === 'cancelled')
              ? 'border-red-300 dark:border-red-800/60 bg-red-50/40 dark:bg-red-950/20'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/80'
        }`}>
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400 uppercase flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              3. Sự cố &amp; Ngoại lệ
            </span>
            {isEditable && (showEscalationAlert || assignedException) ? (
              <div className="flex items-center gap-1.5 text-[11px] shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenAssignModal(assignedException?.id)}
                  disabled={assigning}
                  className="font-semibold text-amber-600 hover:text-amber-700 dark:text-amber-400 hover:underline"
                >
                  Đổi
                </button>
                <span className="text-slate-300 dark:text-slate-700">•</span>
                <button
                  type="button"
                  onClick={() => onAutoAssign('exception')}
                  disabled={assigning}
                  className="font-medium text-slate-500 hover:text-amber-600 dark:text-slate-400 inline-flex items-center gap-0.5"
                >
                  <Sparkles className="w-3 h-3 text-amber-500" />
                  Auto
                </button>
              </div>
            ) : (
              assignedException && <Badge variant="warning" size="sm">Đang xử lý</Badge>
            )}
          </div>

          {assignedException ? (
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 flex items-center justify-center font-bold text-xs shrink-0">
                {assignedException.fullName?.charAt(0) || 'E'}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-xs text-slate-800 dark:text-slate-100 truncate">
                  {assignedException.fullName}
                </p>
                <p className="text-[10px] text-slate-400 font-mono truncate">
                  {assignedException.employeeCode} {assignedException.phone ? `• ${assignedException.phone}` : ''}
                </p>
              </div>
            </div>
          ) : (showEscalationAlert || order.status === 'cancelled') ? (
            <p className="text-xs text-red-600 dark:text-red-400 font-medium flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              Có sự cố (chờ chỉ định)
            </p>
          ) : (
            <p className="text-xs text-slate-400 italic">Không phát sinh sự cố</p>
          )}
        </div>
      </div>
    </div>
  );
}
