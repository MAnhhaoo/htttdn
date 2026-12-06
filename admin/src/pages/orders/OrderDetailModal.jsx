import { useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert, X } from 'lucide-react';
import { Button, useToast, useConfirm } from '../../components/ui';
import {
  computeBatchOrderFinancials,
  extractOrderEmployees,
  extractOrderVendors,
  formatShortOrderCode,
  formatVendorCode,
  categorizeEmployeesByDepartment,
} from '../../utils/orderHelpers';
import { ordersApi, employeesApi, shippingApi } from '../../api';
import OrderItemsAndTotals from './components/OrderItemsAndTotals';
import OrderFulfillmentControls from './components/OrderFulfillmentControls';
import OrderDetailSummary from './components/OrderDetailSummary';
import OrderTimelinePanel from './components/OrderTimelinePanel';
import OrderAssignStaffModal from './components/OrderAssignStaffModal';

export default function OrderDetailModal({ isOpen, onClose, order: rawOrder, onStatusChange, onOrderUpdated }) {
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

  const resetKey = `${rawOrder?.id || ''}|${isOpen}`;
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    setSelectedSubIndex(0);
    setSelectedRowKey('0-0');
    setIsCancelPromptOpen(false);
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

  const modalTitle = isMergedGroup
    ? `Hóa đơn gộp (${subOrders.length} đơn) • Đơn #${selectedSubIndex + 1}: #${shortOrderCode}`
    : `Chi tiết hóa đơn #${shortOrderCode}`;

  const footerContent = (
    <>
      <Button variant="ghost" size="sm" onClick={onClose}>Đóng</Button>
      {onStatusChange && (
        <div className="flex flex-wrap gap-2 ml-auto">
          {order.status === 'pending' && (
            <Button
              size="sm"
              className="bg-[#1A3A2C] hover:bg-[#2A5C4A] dark:bg-[#2A5C4A] dark:hover:bg-[#35755B] text-white"
              onClick={() => onStatusChange(order.id, 'confirmed')}
            >
              Duyệt đơn {isMergedGroup ? `#${selectedSubIndex + 1}` : ''}
            </Button>
          )}
          {order.status === 'shipping' && (
            <Button
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={() => onStatusChange(order.id, 'completed', 'Admin xác nhận hoàn thành đơn hàng')}
            >
              <CheckCircle2 className="w-4 h-4 mr-1 inline" />
              Hoàn thành
            </Button>
          )}
          {order.status !== 'completed' && order.status !== 'cancelled' && (
            isCancelPromptOpen ? (
              <div className="flex flex-wrap items-center gap-2 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-lg px-2.5 py-1.5">
                <input
                  type="text"
                  value={cancelReasonText}
                  onChange={(e) => setCancelReasonText(e.target.value)}
                  placeholder="Nhập lý do hủy đơn & hoàn kho..."
                  className="text-xs px-2.5 py-1 rounded border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 min-w-[200px] outline-none"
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
                  Xác nhận hủy
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setIsCancelPromptOpen(false)}>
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
            )
          )}
        </div>
      )}
    </>
  );

  return (
    <>
      <div className="bg-white dark:bg-slate-900 transition-colors rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col lg:sticky lg:top-0 lg:max-h-[calc(100vh-8rem)]">
        <div className="flex items-start justify-between gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-white leading-snug">
            {modalTitle}
          </h2>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors shrink-0"
              title="Đóng chi tiết đơn hàng"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <div className="space-y-4">
            {showEscalationAlert && (
              <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-xl p-4 text-amber-900 dark:text-amber-200">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold text-sm">
                      Cảnh báo sự cố vận chuyển cần Admin xem xét phê duyệt:
                    </p>
                    {escalationLog ? (
                      <p className="text-xs bg-white/70 dark:bg-black/30 p-2.5 rounded-lg border border-amber-200 dark:border-amber-900 font-mono">
                        {escalationLog.note}
                      </p>
                    ) : (
                      <p className="text-xs">
                        Kiện hàng đã chuyển sang trạng thái <strong>Giao thất bại / Đã hoàn hàng</strong>. Bạn có thể nhấn <strong>&ldquo;Duyệt hủy đơn &amp; Hoàn kho&rdquo;</strong> bên dưới để hoàn tất quy trình xử lý dừng đơn.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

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

            <div className="pt-2 border-t border-dashed border-slate-200 dark:border-slate-800 space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Thông tin bổ sung &amp; Điều phối
              </p>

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
          </div>
        </div>

        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 rounded-b-xl flex flex-wrap items-center justify-end gap-2 shrink-0">
          {footerContent}
        </div>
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
