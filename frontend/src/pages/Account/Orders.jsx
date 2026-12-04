import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Package } from 'lucide-react';
import { useOrders } from '../../hooks/useOrders';
import { orderService } from '../../services/orderService';
import { useToast } from '../../components/common/Toast/Toast';
import { groupOrdersByCheckoutBatch } from '../../utils/orderHelpers';
import Loading from '../../components/common/Loading/Loading';
import EmptyState from '../../components/common/EmptyState/EmptyState';
import OrderReviewModal from './components/OrderReviewModal';
import OrderCancelModal from './components/OrderCancelModal';
import OrderSpendingSummary from './components/OrderSpendingSummary';
import OrderCard from './components/OrderCard';
import { STATUS_TABS, matchesOrderTab } from './components/orderDisplayHelpers';

export default function Orders() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { orders, isLoading, isError, refetch } = useOrders();
  const { data: spendingSummary } = useQuery({
    queryKey: ['client-my-spending'],
    queryFn: () => orderService.getMySpending(),
    staleTime: 60_000,
    retry: false,
  });

  const groupedOrders = useMemo(() => groupOrdersByCheckoutBatch(orders), [orders]);

  const [statusFilter, setStatusFilter] = useState('all');
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const [reviewItem, setReviewItem] = useState(null);
  const [reviewedMap, setReviewedMap] = useState({});
  const [cancelTarget, setCancelTarget] = useState(null);
  const [reorderingKey, setReorderingKey] = useState(null);

  const handleReorder = async (orderIds, key) => {
    if (!orderIds?.length || reorderingKey) return;
    try {
      setReorderingKey(key);
      const res = await orderService.reorder(orderIds);
      const data = res?.data ?? res;

      await queryClient.invalidateQueries({ queryKey: ['cart'] });

      const warnings = data?.warnings || {};
      const notices = [];
      if (warnings.skippedItems?.length) {
        notices.push(
          `${warnings.skippedItems.length} sản phẩm đã hết hàng/ngừng bán và được bỏ qua`,
        );
      }
      if (warnings.adjustedItems?.length) {
        notices.push(
          `${warnings.adjustedItems.length} sản phẩm được điều chỉnh theo tồn kho hiện tại`,
        );
      }
      if (warnings.expiredVoucherCodes?.length) {
        notices.push(
          `Mã ${warnings.expiredVoucherCodes.join(', ')} đã hết hạn/hết lượt nên không áp dụng lại`,
        );
      }
      if (notices.length > 0) {
        toast.warning(notices.join('. '));
      }

      navigate('/checkout', {
        state: {
          cartItemIds: data.cartItemIds,
          voucherSelections: data.voucherSelections || [],
          platformVoucherCode: data.platformVoucherCode || null,
          reorderData: {
            paymentMethod: data.paymentMethod,
            ...data.shippingSnapshot,
          },
        },
      });
    } catch (error) {
      const msg =
        error?.response?.data?.errors?.[0]?.message ||
        error?.response?.data?.message ||
        error?.message ||
        'Không thể mua lại đơn hàng này. Vui lòng thử lại.';
      toast.error(msg);
    } finally {
      setReorderingKey(null);
    }
  };

  const tabCounts = useMemo(() => {
    const counts = {};
    STATUS_TABS.forEach(({ key }) => {
      counts[key] = groupedOrders.filter((o) => matchesOrderTab(o, key)).length;
    });
    return counts;
  }, [groupedOrders]);

  const filteredOrders = useMemo(
    () => groupedOrders.filter((o) => matchesOrderTab(o, statusFilter)),
    [groupedOrders, statusFilter],
  );

  const toggleGroupExpand = (groupId) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }));
  };

  const handleOpenReview = (item, orderId) => {
    setReviewItem({ ...item, orderId });
  };

  const handleReviewSubmitted = (orderDetailId, reviewData) => {
    setReviewedMap((prev) => ({ ...prev, [orderDetailId]: reviewData }));
    refetch?.();
  };

  const handleShippingInfoToast = () => {
    toast.info('Đơn hàng đang vận chuyển, vui lòng thao tác lại sau khi nhận hàng.');
  };

  if (isLoading) {
    return (
      <div className="bg-white dark:bg-dark-card border border-light-border dark:border-dark-border rounded-2xl py-12">
        <Loading text="Đang tải danh sách đơn hàng..." />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="bg-white dark:bg-dark-card border border-rose-200 dark:border-rose-900 rounded-2xl p-8 text-center space-y-3">
        <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">
          Không thể tải danh sách đơn hàng lúc này.
        </p>
        <button
          type="button"
          onClick={() => refetch?.()}
          className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-semibold hover:bg-primary-dark transition cursor-pointer"
        >
          Thử lại
        </button>
      </div>
    );
  }

  if (groupedOrders.length === 0) {
    return (
      <div className="bg-white dark:bg-dark-card border border-light-border dark:border-dark-border rounded-2xl py-10">
        <EmptyState
          icon={Package}
          title="Chưa có đơn hàng nào"
          description="Khi bạn đặt hàng, danh sách đơn hàng sẽ xuất hiện tại đây."
          actionText="Bắt đầu mua sắm"
          onAction={() => navigate('/products')}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Title & Status Filter Tabs */}
      <div className="flex flex-col gap-4">
        <div>
          <h1 className="text-2xl font-bold text-light-text dark:text-dark-text">Lịch sử đơn hàng</h1>
          <p className="text-sm text-light-muted dark:text-dark-muted mt-1">
            Quản lý, theo dõi quá trình giao nhận và đánh giá sản phẩm đã mua
          </p>
        </div>

        {/* Personal Spending & Purchase Summary Banner */}
        <OrderSpendingSummary spendingSummary={spendingSummary} />

        {/* Status Filter Tab Bar */}
        <div className="flex items-center gap-1.5 p-1.5 bg-white dark:bg-dark-card border border-light-border dark:border-dark-border rounded-2xl overflow-x-auto scrollbar-none shadow-xs">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.key;
            const count = tabCounts[tab.key] || 0;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? 'bg-[#1A3A2C] text-white shadow-sm'
                    : 'text-light-muted dark:text-dark-muted hover:text-light-text dark:hover:text-dark-text hover:bg-light-bg dark:hover:bg-dark-bg'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-light-bg dark:bg-dark-bg text-light-muted dark:text-dark-muted'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filtered Empty State */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white dark:bg-dark-card border border-light-border dark:border-dark-border rounded-2xl py-10">
          <EmptyState
            icon={Package}
            title="Không có đơn hàng ở trạng thái này"
            description="Thử chọn bộ lọc trạng thái khác để xem toàn bộ lịch sử đơn mua của bạn."
            actionText="Xem tất cả đơn hàng"
            onAction={() => setStatusFilter('all')}
          />
        </div>
      ) : (
        <div className="space-y-6">
          {filteredOrders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              isExpanded={!collapsedGroups[order.id]}
              reviewedMap={reviewedMap}
              reorderingKey={reorderingKey}
              onToggleExpand={toggleGroupExpand}
              onOpenReview={handleOpenReview}
              onSelectCancelTarget={setCancelTarget}
              onShippingInfoToast={handleShippingInfoToast}
              onReorder={handleReorder}
            />
          ))}
        </div>
      )}

      {/* Modals */}
      <OrderReviewModal
        reviewItem={reviewItem}
        onClose={() => setReviewItem(null)}
        onReviewSubmitted={handleReviewSubmitted}
      />

      <OrderCancelModal
        cancelTarget={cancelTarget}
        onClose={() => setCancelTarget(null)}
        onCancelled={refetch}
      />
    </div>
  );
}
