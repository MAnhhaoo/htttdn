import { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCheck,
  CheckCircle2,
  ListOrdered,
  Loader2,
  Printer,
  ShieldAlert,
  X,
} from 'lucide-react';
import { Badge, Button, useToast, useConfirm } from '../../components/ui';
import {
  computeBatchOrderFinancials,
  extractOrderEmployees,
  extractOrderVendors,
  formatShortOrderCode,
  formatVendorCode,
  categorizeEmployeesByDepartment,
  getOrderStatusBadgeVariant,
  getOrderStatusLabel,
} from '../../utils/orderHelpers';
import { ordersApi, employeesApi, shippingApi } from '../../api';
import OrderItemsAndTotals from './components/OrderItemsAndTotals';
import OrderFulfillmentControls from './components/OrderFulfillmentControls';
import OrderDetailSummary from './components/OrderDetailSummary';
import OrderTimelinePanel from './components/OrderTimelinePanel';
import OrderAssignStaffModal from './components/OrderAssignStaffModal';

export default function OrderDetailModal({
  isOpen,
  onClose,
  onPrint,
  order: rawOrder,
  onStatusChange,
  onBulkApprove,
  bulkApproving = false,
  onOrderUpdated,
}) {
  const { toast } = useToast();
  const confirm = useConfirm();

  // Assignment Modal State
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [assignMode, setAssignMode] = useState('all'); // 'all' | 'handling' | 'shipping' | 'shipment'
  const [targetShipment, setTargetShipment] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [assignNote, setAssignNote] = useState('');
  const [assigning, setAssigning] = useState(false);

  const [isCancelPromptOpen, setIsCancelPromptOpen] = useState(false);
  const [cancelReasonText, setCancelReasonText] = useState('');
  const [selectedSubIndex, setSelectedSubIndex] = useState(0);
  const [selectedRowKey, setSelectedRowKey] = useState('0-0');
  const [showFullDetails, setShowFullDetails] = useState(false);

  const resetKey = `${rawOrder?.id || ''}|${isOpen}`;
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    setSelectedSubIndex(0);
    setSelectedRowKey('0-0');
    setIsCancelPromptOpen(false);
    setShowFullDetails(false);
  }

  if (!rawOrder) return null;

  const subOrders = rawOrder.subOrders && rawOrder.subOrders.length > 0 ? rawOrder.subOrders : [rawOrder];
  const isMergedGroup = subOrders.length > 1;
  const order = subOrders[selectedSubIndex] || subOrders[0];

  const orderVendors = extractOrderVendors(order);
  const fullOrderCode = order.orderCode || order.id;
  const shortOrderCode = formatShortOrderCode(fullOrderCode);

  const allProductRows = subOrders.flatMap((so, subIdx) => {
    const soVendors = extractOrderVendors(so);
    const soShortCode = formatShortOrderCode(so.orderCode || so.id);
    return (so.details || []).map((od, detailIdx) => {
      const prodVendor = od.productVariant?.productColor?.product?.vendor;
      const prodVendorId = prodVendor?.id || od.productVariant?.productColor?.product?.vendorId;
      const matchedVendor =
        soVendors.find((v) => v.id === prodVendorId) || soVendors[0] || null;
      return {
        ...od,
        rowKey: `${subIdx}-${detailIdx}`,
        subIndex: subIdx,
        subOrderId: so.id,
        subOrderShortCode: soShortCode,
        subOrderStatus: so.status,
        productName: od.productName || od.productVariant?.productColor?.product?.name || 'Sản phẩm',
        colorName: od.colorName || od.productVariant?.productColor?.color || '',
        size: od.sizeName || od.productVariant?.size || '',
        image: od.imageUrl || od.productVariant?.productColor?.imageUrls?.[0] || '',
        vendorName:
          prodVendor?.storeName || prodVendor?.fullName || matchedVendor?.name || 'Hệ thống MIVA',
        vendorCode: prodVendorId
          ? formatVendorCode(prodVendorId, prodVendor?.vendorCode)
          : matchedVendor?.vendorCode || null,
      };
    });
  });

  const selectedProductRow =
    allProductRows.find((r) => r.rowKey === selectedRowKey) ||
    allProductRows.find((r) => r.subIndex === selectedSubIndex) ||
    allProductRows[0] ||
    null;

  const handleSelectProductRow = (row) => {
    setSelectedRowKey(row.rowKey);
    setSelectedSubIndex(row.subIndex);
  };

  const orderItems = allProductRows.filter((r) => r.subIndex === selectedSubIndex);
  const totalQuantity = orderItems.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const appliedVouchers = order.voucherDetails || [];
  const batchFin = computeBatchOrderFinancials(subOrders);

  const escalationLog = (order.statusHistory || []).find(
    (h) =>
      h.note?.includes('[Chuyển tiếp Admin xử lý]') ||
      h.note?.includes('[Xử lý sự cố]') ||
      h.note?.includes('sự cố'),
  );
  const hasFailedShipment = (order.shipments || []).some((s) => s.status === 'failed' || s.status === 'returned');
  const showEscalationAlert =
    (order.status === 'shipping' || order.status === 'pending') && (escalationLog || hasFailedShipment);

  const {
    handlingEmp: assignedHandling,
    shippingEmp: assignedShipper,
    exceptionEmp: assignedException,
  } = extractOrderEmployees(order);

  const shipments = order.shipments || [];
  const isEditable = order.status !== 'completed' && order.status !== 'cancelled';

  const {
    handlingEmployees,
    shippingEmployees,
    exceptionEmployees,
    otherEmployees,
  } = categorizeEmployeesByDepartment(employees);

  const handleOpenAssignModal = async (defaultEmpId, mode = 'all', shipment = null) => {
    setAssignMode(mode);
    setTargetShipment(shipment);
    setIsAssignModalOpen(true);
    setAssignNote('');
    setSelectedEmpId(defaultEmpId || assignedShipper?.id || assignedHandling?.id || assignedException?.id || '');
    if (employees.length === 0) {
      try {
        setLoadingEmployees(true);
        const res = await employeesApi.getEmployees({ itemPerPage: 100 });
        const list = res.list || res.data?.list || (Array.isArray(res) ? res : []);
        setEmployees(list.filter((e) => e.status === 'active'));
      } catch (err) {
        toast.error(err.response?.data?.message || 'Không thể tải danh sách nhân viên');
      } finally {
        setLoadingEmployees(false);
      }
    }
  };

  const handleManualAssign = async (e) => {
    e.preventDefault();
    if (!selectedEmpId) {
      toast.warning('Vui lòng chọn nhân viên phụ trách');
      return;
    }
    try {
      setAssigning(true);
      if (assignMode === 'shipment' && targetShipment) {
        await shippingApi.assignCarrier(targetShipment.id, {
          carrierId: selectedEmpId,
          carrierType: 'employee',
        });
        const refreshed = await ordersApi.getOrder(order.id);
        toast.success('Phân công bưu tá cho kiện hàng thành công!');
        setIsAssignModalOpen(false);
        if (onOrderUpdated) {
          onOrderUpdated(refreshed.data || refreshed, { syncHandlingAllSiblings: false });
        }
        return;
      }

      const chosenEmp = employees.find((emp) => emp.id === selectedEmpId);
      const isHandlingEmp =
        (chosenEmp?.department || '').toLowerCase().includes('điều phối') ||
        (chosenEmp?.department || '').toLowerCase().includes('vendor');
      const res = await ordersApi.assignOrder(order.id, {
        employeeId: selectedEmpId,
        note: assignNote || undefined,
      });
      toast.success('Phân công nhân viên phụ trách đơn hàng thành công!');
      setIsAssignModalOpen(false);
      if (onOrderUpdated) {
        onOrderUpdated(res.data || res, {
          syncHandlingAllSiblings: isHandlingEmp,
        });
      }
    } catch (err) {
      toast.error(`Lỗi phân công: ${err.response?.data?.message || err.message}`);
    } finally {
      setAssigning(false);
    }
  };

  const handleAutoAssign = async (departmentType) => {
    const deptLabels = {
      handling: 'Bộ phận Điều phối & Liên kết Vendor',
      shipping: 'Phòng Vận chuyển & Giao nhận',
      exception: 'Bộ phận Xử lý Sự cố & Ngoại lệ Đơn',
    };
    const confirmMsg = departmentType
      ? `Hệ thống sẽ chọn ngẫu nhiên một nhân viên thuộc [${deptLabels[departmentType]}] để phân công. Bạn có muốn tiếp tục?`
      : 'Hệ thống sẽ tự động phân tích trạng thái đơn và chọn ngẫu nhiên nhân sự đúng phòng ban tương ứng. Bạn có muốn tiếp tục?';
    const ok = await confirm(confirmMsg);
    if (!ok) return;

    try {
      setAssigning(true);
      const res = await ordersApi.autoAssignOrder(order.id, departmentType ? { department: departmentType } : {});
      toast.success('Hệ thống đã tự động phân công ngẫu nhiên nhân viên thành công!');
      setIsAssignModalOpen(false);
      if (onOrderUpdated) {
        onOrderUpdated(res.data || res, {
          syncHandlingAllSiblings: departmentType === 'handling',
        });
      }
    } catch (err) {
      toast.error(`Lỗi tự động phân công: ${err.response?.data?.message || err.message}`);
    } finally {
      setAssigning(false);
    }
  };

  const pendingSubOrders = subOrders.filter((so) => so.status === 'pending');

  const hasFooterActions =
    Boolean(onStatusChange) &&
    (order.status === 'pending' ||
      pendingSubOrders.length > 0 ||
      order.status === 'shipping' ||
      (order.status !== 'completed' && order.status !== 'cancelled'));

  return (
    <>
      <div className="bg-white dark:bg-slate-900 transition-colors rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col lg:sticky lg:top-0 lg:max-h-[calc(100vh-8rem)] overflow-hidden">
        {/* Compact Sticky Subform Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <h2
              className="text-sm font-mono font-bold text-slate-900 dark:text-white truncate"
              title={fullOrderCode}
            >
              #{shortOrderCode}
            </h2>
            <Badge
              variant={getOrderStatusBadgeVariant(order.status)}
              className="text-[11px] shrink-0"
            >
              {getOrderStatusLabel(order.status)}
            </Badge>
            {isMergedGroup && (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 shrink-0">
                #{selectedSubIndex + 1}/{subOrders.length}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onPrint && (
              <button
                type="button"
                onClick={onPrint}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title="In / Xuất PDF hóa đơn"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>In</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowFullDetails((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                showFullDetails
                  ? 'bg-[#1A3A2C] text-white border-[#1A3A2C]'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
              title={showFullDetails ? 'Quay lại danh sách sản phẩm & thanh toán' : 'Xem thông tin khách, điều phối nhân sự & lịch sử'}
            >
              {showFullDetails ? (
                <>
                  <ListOrdered className="w-3.5 h-3.5" />
                  <span>Sản phẩm</span>
                </>
              ) : (
                <>
                  <span>Chi tiết</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                title="Đóng chi tiết đơn hàng"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Subform Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
          {showEscalationAlert && (
            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-xl p-3 text-amber-900 dark:text-amber-200">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <p className="font-semibold">Cảnh báo sự cố vận chuyển cần xử lý</p>
                  {escalationLog ? (
                    <p className="bg-white/70 dark:bg-black/30 p-2 rounded-lg border border-amber-200 dark:border-amber-900 font-mono text-[11px]">
                      {escalationLog.note}
                    </p>
                  ) : (
                    <p>
                      Kiện hàng giao thất bại / hoàn hàng. Admin có thể bấm <strong>Hủy đơn</strong> bên dưới để hoàn kho.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {!showFullDetails ? (
            <OrderItemsAndTotals
              order={order}
              allProductRows={allProductRows}
              selectedProductRow={selectedProductRow}
              onSelectProductRow={handleSelectProductRow}
              totalQuantity={totalQuantity}
              appliedVouchers={appliedVouchers}
              isMergedGroup={isMergedGroup}
              selectedSubIndex={selectedSubIndex}
              subOrdersCount={subOrders.length}
              batchFin={batchFin}
            />
          ) : (
            <div className="space-y-3.5">
              <OrderDetailSummary
                rawOrder={rawOrder}
                order={order}
                orderVendors={orderVendors}
                fullOrderCode={fullOrderCode}
                shortOrderCode={shortOrderCode}
                isMergedGroup={isMergedGroup}
                selectedSubIndex={selectedSubIndex}
                subOrdersCount={subOrders.length}
              />

              <OrderFulfillmentControls
                order={order}
                shipments={shipments}
                isMergedGroup={isMergedGroup}
                selectedSubIndex={selectedSubIndex}
                subOrdersCount={subOrders.length}
                isEditable={isEditable}
                assigning={assigning}
                assignedHandling={assignedHandling}
                assignedShipper={assignedShipper}
                assignedException={assignedException}
                showEscalationAlert={showEscalationAlert}
                onOpenAssignModal={handleOpenAssignModal}
                onAutoAssign={handleAutoAssign}
              />

              <OrderTimelinePanel statusHistory={order.statusHistory} />
            </div>
          )}
        </div>

        {/* Footer Action Bar (only shown when order has actionable transitions) */}
        {hasFooterActions && (
          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex flex-wrap items-center justify-end gap-2 shrink-0">
            {isMergedGroup && pendingSubOrders.length > 1 && onBulkApprove && (
              <Button
                size="sm"
                icon={bulkApproving ? Loader2 : CheckCheck}
                disabled={bulkApproving}
                className={`bg-[#1A3A2C] hover:bg-[#2A5C4A] dark:bg-[#2A5C4A] dark:hover:bg-[#35755B] text-white ${bulkApproving ? '[&_svg]:animate-spin' : ''}`}
                onClick={() => onBulkApprove(pendingSubOrders.map((so) => so.id))}
              >
                {bulkApproving ? 'Đang duyệt...' : `Duyệt cả ${pendingSubOrders.length} đơn`}
              </Button>
            )}
            {order.status === 'pending' && (
              <Button
                size="sm"
                variant={isMergedGroup && pendingSubOrders.length > 1 ? 'outline' : 'primary'}
                disabled={bulkApproving}
                className={
                  isMergedGroup && pendingSubOrders.length > 1
                    ? 'border-[#1A3A2C] text-[#1A3A2C] hover:bg-[#EEF5F1] dark:border-[#DEC47E] dark:text-[#DEC47E] dark:hover:bg-[#1A3A2C]/40'
                    : 'bg-[#1A3A2C] hover:bg-[#2A5C4A] dark:bg-[#2A5C4A] dark:hover:bg-[#35755B] text-white'
                }
                onClick={() => onStatusChange(order.id, 'confirmed')}
              >
                Duyệt đơn {isMergedGroup ? `#${selectedSubIndex + 1}` : ''}
              </Button>
            )}
            {order.status === 'shipping' && (
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                onClick={() =>
                  onStatusChange(order.id, 'completed', 'Admin xác nhận hoàn thành đơn hàng')
                }
              >
                <CheckCircle2 className="w-4 h-4 mr-1 inline" />
                Hoàn thành
              </Button>
            )}
            {order.status !== 'completed' &&
              order.status !== 'cancelled' &&
              (isCancelPromptOpen ? (
                <div className="flex flex-wrap items-center gap-1.5 w-full bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-lg p-2">
                  <input
                    type="text"
                    value={cancelReasonText}
                    onChange={(e) => setCancelReasonText(e.target.value)}
                    placeholder="Nhập lý do hủy đơn & hoàn kho..."
                    className="flex-1 min-w-[160px] text-xs px-2.5 py-1 rounded border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 outline-none"
                  />
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      if (!cancelReasonText.trim()) {
                        toast.warning('Vui lòng nhập lý do hủy đơn hàng');
                        return;
                      }
                      onStatusChange(order.id, 'cancelled', cancelReasonText.trim());
                      setIsCancelPromptOpen(false);
                    }}
                  >
                    Xác nhận
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setIsCancelPromptOpen(false)}
                  >
                    Đóng
                  </Button>
                </div>
              ) : (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    const defaultReason = escalationLog?.note
                      ? `Phê duyệt sự cố từ Shipper: ${escalationLog.note}`
                      : hasFailedShipment
                        ? 'Giao hàng thất bại / Khách từ chối nhận'
                        : 'Admin hủy đơn và hoàn kho';
                    setCancelReasonText(defaultReason);
                    setIsCancelPromptOpen(true);
                  }}
                >
                  <ShieldAlert className="w-4 h-4 mr-1 inline" />
                  Hủy đơn
                </Button>
              ))}
          </div>
        )}
      </div>

      <OrderAssignStaffModal
        isOpen={isAssignModalOpen}
        onClose={() => setIsAssignModalOpen(false)}
        order={order}
        fullOrderCode={fullOrderCode}
        shortOrderCode={shortOrderCode}
        assignMode={assignMode}
        targetShipment={targetShipment}
        isMergedGroup={isMergedGroup}
        subOrdersCount={subOrders.length}
        selectedSubIndex={selectedSubIndex}
        assigning={assigning}
        loadingEmployees={loadingEmployees}
        selectedEmpId={selectedEmpId}
        onSelectEmpId={setSelectedEmpId}
        assignNote={assignNote}
        onAssignNoteChange={setAssignNote}
        handlingEmployees={handlingEmployees}
        shippingEmployees={shippingEmployees}
        exceptionEmployees={exceptionEmployees}
        otherEmployees={otherEmployees}
        onAutoAssign={handleAutoAssign}
        onManualAssign={handleManualAssign}
      />
    </>
  );
}
