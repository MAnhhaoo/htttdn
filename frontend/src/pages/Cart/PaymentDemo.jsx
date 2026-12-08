import { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { apiClient } from '../../services/apiClient';
import Button from '../../components/common/Button/Button';
import Loading from '../../components/common/Loading/Loading';
import EmptyState from '../../components/common/EmptyState/EmptyState';
import { useToast } from '../../components/common/Toast/Toast';
import { formatPrice } from '../../utils/formatPrice';

export default function PaymentDemo() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const [order, setOrder] = useState(null);
  const [payment, setPayment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const remainingOrderIds = (searchParams.get('remaining') || '')
    .split(',')
    .filter(id => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));

  const continueToNextOrder = () => {
    const [nextId, ...rest] = remainingOrderIds;
    if (!nextId) {
      navigate('/orders');
      return;
    }
    const remaining = rest.length ? `?remaining=${encodeURIComponent(rest.join(','))}` : '';
    navigate(`/payment-demo/${nextId}${remaining}`);
  };

  useEffect(() => {
    const fetchOrderAndPayment = async () => {
      setProcessing(false);
      setLoading(true);
      setOrder(null);
      setPayment(null);
      try {
        const orderRes = await apiClient.get(`/orders/${orderId}`);
        setOrder(orderRes?.data ?? orderRes);
        
        const paymentRes = await apiClient.get(`/payments/order/${orderId}`);
        const paymentResult = paymentRes?.data ?? paymentRes;
        const paymentData = Array.isArray(paymentResult) ? paymentResult[0] : paymentResult;
        setPayment(paymentData);
      } catch (err) {
        toast.error(
          err.response?.data?.errors?.[0]?.message ||
            err.response?.data?.message ||
            err.message ||
            'Không tìm thấy đơn hàng hoặc phiên thanh toán',
        );
        navigate('/orders');
      } finally {
        setLoading(false);
      }
    };
    
    if (orderId) {
      fetchOrderAndPayment();
    }
  }, [orderId, navigate, toast]);

  const handlePayment = async (success) => {
    if (!payment || processing) return;
    setProcessing(true);
    let shouldContinue = false;
    try {
      await apiClient.post(`/payments/demo/${payment.id}`, { success });
      if (success) {
        toast.success('Thanh toán thành công! Đơn hàng đang chờ người bán xác nhận.');
      } else {
        toast.warning('Thanh toán thất bại! Bạn có thể thử lại từ trang Đơn hàng.');
      }
      shouldContinue = true;
    } catch (err) {
      toast.error(
        err.response?.data?.errors?.[0]?.message ||
          err.response?.data?.message ||
          err.message ||
          'Có lỗi xảy ra khi giả lập thanh toán',
      );
    } finally {
      setProcessing(false);
    }
    if (shouldContinue) {
      continueToNextOrder();
    }
  };

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4">
        <Loading text="Đang tải phiên thanh toán..." />
      </div>
    );
  }
  if (!order || !payment) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4">
        <EmptyState
          title="Không tìm thấy phiên thanh toán"
          description="Vui lòng kiểm tra lại trong trang Đơn hàng của bạn."
          actionText="Về trang Đơn hàng"
          onAction={() => navigate('/orders')}
        />
      </div>
    );
  }

  const paymentStatusBanner = {
    paid: {
      title: 'Đơn hàng đã được thanh toán',
      description: 'Giao dịch đã hoàn tất trước đó. Bạn không cần thanh toán lại cho đơn hàng này.',
      className:
        'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    },
    cancelled: {
      title: 'Phiên thanh toán đã bị hủy',
      description: 'Đơn hàng hoặc phiên thanh toán này đã bị hủy và không thể tiếp tục thanh toán.',
      className:
        'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800',
    },
    refunded: {
      title: 'Đơn hàng đã được hoàn tiền',
      description: 'Khoản thanh toán của đơn hàng này đã được xử lý hoàn trả.',
      className:
        'bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800',
    },
  }[payment.status];

  return (
    <div className="max-w-2xl mx-auto py-12 px-4">
      <div className="bg-white dark:bg-dark-card border border-light-border dark:border-dark-border rounded-3xl p-8 shadow-sm">
        <div className="text-center mb-8">
          <div className="h-20 w-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-10 h-10 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-light-text dark:text-dark-text mb-2">
            Cổng thanh toán giả lập
          </h1>
          <p className="text-light-muted dark:text-dark-muted">
            Dành cho đồ án MIVA - Thanh toán {payment.method === 'credit_card' ? 'Thẻ tín dụng' : 'Trả sau'}
          </p>
          {remainingOrderIds.length > 0 && (
            <p className="text-sm text-light-muted dark:text-dark-muted mt-2">
              Còn {remainingOrderIds.length} đơn hàng cần thanh toán sau đơn này.
            </p>
          )}
        </div>

        <div className="bg-light-bg dark:bg-dark-bg rounded-xl p-6 mb-8">
          <div className="flex justify-between items-center border-b border-light-border dark:border-dark-border pb-4 mb-4">
            <span className="text-light-muted dark:text-dark-muted">Mã đơn hàng</span>
            <span className="font-medium text-light-text dark:text-dark-text">#{order.id.split('-')[0]}</span>
          </div>
          <div className="flex justify-between items-center border-b border-light-border dark:border-dark-border pb-4 mb-4">
            <span className="text-light-muted dark:text-dark-muted">Số tiền thanh toán</span>
            <span className="font-bold text-primary text-xl">{formatPrice(payment.amount)}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-light-muted dark:text-dark-muted">Người nhận</span>
            <span className="font-medium text-light-text dark:text-dark-text">{order.receiverName} - {order.receiverPhone}</span>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          {paymentStatusBanner ? (
            <>
              <div
                role="status"
                className={`rounded-xl border p-4 text-sm ${paymentStatusBanner.className}`}
              >
                <p className="font-bold">{paymentStatusBanner.title}</p>
                <p className="text-xs mt-1 opacity-90">{paymentStatusBanner.description}</p>
              </div>
              <Button onClick={continueToNextOrder} className="w-full h-14 text-lg">
                {remainingOrderIds.length ? 'Tiếp tục thanh toán đơn tiếp theo' : 'Xem đơn hàng'}
              </Button>
            </>
          ) : <>
          <Button 
            onClick={() => handlePayment(true)} 
            isLoading={processing}
            className="w-full h-14 text-lg"
          >
            Mô phỏng Thanh toán THÀNH CÔNG
          </Button>
          <Button 
            variant="outline" 
            onClick={() => handlePayment(false)}
            disabled={processing}
            className="w-full text-red-500 border-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"
          >
            Mô phỏng Thanh toán THẤT BẠI
          </Button>
          <Button 
            variant="ghost" 
            onClick={() => navigate('/orders')}
            disabled={processing}
            className="w-full"
          >
            Quay lại trang Đơn hàng
          </Button>
          </>}
        </div>
      </div>
    </div>
  );
}
