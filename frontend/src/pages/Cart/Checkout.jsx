import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, Navigate, useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { useCart } from '../../hooks/useCart';
import { useAuth } from '../../hooks/useAuth';
import { orderService } from '../../services/orderService';
import { addressService } from '../../services/addressService';
import Button from '../../components/common/Button/Button';
import { useToast } from '../../components/common/Toast/Toast';
import { useCheckoutPricing } from '../../hooks/useCheckoutPricing';
import OrderSummaryPanel, { groupCartItemsByVendor } from '../../components/cart/OrderSummaryPanel';
import Loading from '../../components/common/Loading/Loading';
import CheckoutAddressSection from './components/CheckoutAddressSection';
import CheckoutPaymentSection from './components/CheckoutPaymentSection';

export default function Checkout() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { items, isLoadingCart } = useCart();
  const { user } = useAuth();

  // Shared ['addresses'] query with Profile.jsx
  const { data: addressRes, isLoading: isLoadingAddresses } = useQuery({
    queryKey: ['addresses'],
    queryFn: () => addressService.getAddresses(),
    enabled: Boolean(user),
  });

  const addresses = useMemo(
    () => (Array.isArray(addressRes) ? addressRes : addressRes?.data || []),
    [addressRes],
  );

  const reorderData = location.state?.reorderData || null;
  const REORDER_ADDRESS_ID = '__reorder_snapshot__';
  const hasReorderAddress = Boolean(
    reorderData?.receiverName?.trim() &&
      reorderData?.receiverPhone?.trim() &&
      reorderData?.shippingAddress?.trim(),
  );

  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const checkoutCompletedRef = useRef(false);
  const [isAddingNewAddress, setIsAddingNewAddress] = useState(false);
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [addressMsg, setAddressMsg] = useState({ type: '', text: '' });

  const [newAddressForm, setNewAddressForm] = useState({
    receiverName: user?.fullName || '',
    phone: user?.phone || '',
    addressLine: '',
    isDefault: false,
  });

  const [paymentMethod, setPaymentMethod] = useState(() => {
    const allowed = ['cod', 'credit_card', 'pay_later'];
    return allowed.includes(reorderData?.paymentMethod) ? reorderData.paymentMethod : 'cod';
  });

  // Auto-select previous reorder address (or matching saved address), else default address
  useEffect(() => {
    if (isLoadingAddresses || !user) return;

    if (hasReorderAddress) {
      const normalizedTarget = reorderData.shippingAddress.trim().toLowerCase();
      const matched = addresses.find((a) => {
        const full = [a.addressLine, a.ward, a.district, a.province]
          .filter(Boolean)
          .join(', ')
          .trim()
          .toLowerCase();
        return (
          full === normalizedTarget &&
          (a.receiverName || '').trim().toLowerCase() ===
            reorderData.receiverName.trim().toLowerCase() &&
          (a.phone || '').trim() === reorderData.receiverPhone.trim()
        );
      });
      setSelectedAddressId((prev) => {
        if (prev && (prev === REORDER_ADDRESS_ID || addresses.some((a) => a.id === prev))) {
          return prev;
        }
        return matched ? matched.id : REORDER_ADDRESS_ID;
      });
      setIsAddingNewAddress(false);
      return;
    }

    if (addresses.length > 0) {
      setSelectedAddressId((prev) => {
        if (prev && addresses.some((a) => a.id === prev)) return prev;
        const defaultAddr = addresses.find((a) => a.isDefault) || addresses[0];
        return defaultAddr?.id || '';
      });
    } else {
      setIsAddingNewAddress(true);
    }
  }, [addresses, isLoadingAddresses, user, hasReorderAddress, reorderData]);

  // Determine which items are being checked out
  const checkoutItems = useMemo(() => {
    const specifiedIds = location.state?.cartItemIds;
    if (specifiedIds && Array.isArray(specifiedIds) && specifiedIds.length > 0) {
      const filtered = items.filter((i) => specifiedIds.includes(i.id));
      if (filtered.length > 0) return filtered;
    }
    return items;
  }, [items, location.state]);

  const vendorPackages = useMemo(() => groupCartItemsByVendor(checkoutItems), [checkoutItems]);

  const pricing = useCheckoutPricing(
    checkoutItems,
    location.state?.voucherSelections || [],
    !isSubmitting && !checkoutCompletedRef.current,
    location.state?.platformVoucherCode || null,
  );

  if (isLoadingCart) {
    return <Loading text="Đang tải giỏ hàng..." />;
  }
  if (items.length === 0 && !isSubmitting && !checkoutCompletedRef.current) {
    return <Navigate to="/cart" replace />;
  }

  const handleSaveNewAddress = async () => {
    const receiverName = newAddressForm.receiverName?.trim();
    const phone = newAddressForm.phone?.trim();
    const addressLine = newAddressForm.addressLine?.trim();

    if (!receiverName || receiverName.length < 2) {
      setAddressMsg({
        type: 'error',
        text: 'Vui lòng nhập họ tên người nhận (tối thiểu 2 ký tự)',
      });
      return;
    }
    if (!phone || phone.length < 8) {
      setAddressMsg({
        type: 'error',
        text: 'Vui lòng nhập số điện thoại hợp lệ (tối thiểu 8 chữ số)',
      });
      return;
    }
    if (!addressLine || addressLine.length < 5) {
      setAddressMsg({
        type: 'error',
        text: 'Vui lòng nhập địa chỉ giao hàng chi tiết (tối thiểu 5 ký tự)',
      });
      return;
    }

    try {
      setIsSavingAddress(true);
      setAddressMsg({ type: '', text: '' });
      const payload = {
        receiverName,
        phone,
        addressLine,
        isDefault: newAddressForm.isDefault || addresses.length === 0,
      };
      const res = await addressService.createAddress(payload);
      const created = res?.data || res;

      await queryClient.invalidateQueries({ queryKey: ['addresses'] });

      if (created?.id) {
        setSelectedAddressId(created.id);
      }

      setIsAddingNewAddress(false);
      setNewAddressForm({
        receiverName: user?.fullName || '',
        phone: user?.phone || '',
        addressLine: '',
        isDefault: false,
      });
      toast.success('Đã lưu địa chỉ giao hàng mới');
      setAddressMsg({
        type: 'success',
        text: 'Đã lưu địa chỉ mới thành công và đồng bộ vào sổ địa chỉ của bạn.',
      });
      setTimeout(() => setAddressMsg({ type: '', text: '' }), 4000);
    } catch (err) {
      const msg =
        err.response?.data?.message || err.message || 'Lỗi khi lưu địa chỉ mới vào hệ thống';
      setAddressMsg({ type: 'error', text: msg });
      toast.error(msg);
    } finally {
      setIsSavingAddress(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!pricing.ready) {
      toast.warning(pricing.error || 'Vui lòng chờ tính giá sau giảm.');
      return;
    }
    setIsSubmitting(true);
    try {
      let receiverName = '';
      let receiverPhone = '';
      let shippingAddress = '';

      if (isAddingNewAddress) {
        receiverName = (newAddressForm.receiverName || '').trim();
        receiverPhone = (newAddressForm.phone || '').trim();
        shippingAddress = (newAddressForm.addressLine || '').trim();
      } else if (selectedAddressId === REORDER_ADDRESS_ID && hasReorderAddress) {
        receiverName = (reorderData.receiverName || '').trim();
        receiverPhone = (reorderData.receiverPhone || '').trim();
        shippingAddress = (reorderData.shippingAddress || '').trim();
      } else if (selectedAddressId && Array.isArray(addresses)) {
        const addr = addresses.find((a) => a.id === selectedAddressId);
        if (addr) {
          receiverName = (addr.receiverName || '').trim();
          receiverPhone = (addr.phone || '').trim();
          shippingAddress = [addr.addressLine, addr.ward, addr.district, addr.province]
            .filter(Boolean)
            .join(', ')
            .trim();
        }
      }

      const normalizedPhone = receiverPhone.replace(/[\s.-]/g, '');
      if (receiverName.length < 2) {
        toast.warning('Vui lòng nhập họ tên người nhận (tối thiểu 2 ký tự)');
        setIsSubmitting(false);
        return;
      }
      if (!/^\d{8,15}$/.test(normalizedPhone)) {
        toast.warning('Vui lòng nhập số điện thoại hợp lệ (8–15 chữ số)');
        setIsSubmitting(false);
        return;
      }
      if (shippingAddress.length < 5) {
        toast.warning('Vui lòng chọn hoặc nhập địa chỉ giao hàng chi tiết (tối thiểu 5 ký tự)');
        setIsSubmitting(false);
        return;
      }

      if (isAddingNewAddress) {
        await addressService.createAddress({
          receiverName,
          phone: normalizedPhone,
          addressLine: shippingAddress,
          isDefault: newAddressForm.isDefault || addresses.length === 0,
        });
        await queryClient.invalidateQueries({ queryKey: ['addresses'] });
      }

      const payload = {
        receiverName: receiverName.trim(),
        receiverPhone: receiverPhone.trim(),
        shippingAddress: shippingAddress.trim(),
        ...(reorderData?.notes ? { notes: reorderData.notes } : {}),
        paymentMethod,
        voucherCodes: pricing.platformCode ? [pricing.platformCode] : [],
        voucherSelections: pricing.selections,
        expectedTotalAmount: Number(pricing.data.totalAmount),
        cartItemIds: checkoutItems.map((i) => i.id),
      };

      checkoutCompletedRef.current = true;
      const response = await orderService.checkout(payload);
      const resData = response?.data || response;
      const createdOrders = resData?.orders || (resData?.id ? [resData] : []);
      const numOrders = createdOrders.length;

      queryClient.invalidateQueries({ queryKey: ['cart'], refetchType: 'none' });
      queryClient.invalidateQueries({ queryKey: ['orders'] });

      toast.success(
        numOrders > 1
          ? `Đặt hàng thành công! Đã tạo ${numOrders} kiện đơn hàng cho ${numOrders} cửa hàng.`
          : 'Đặt hàng thành công!',
      );

      if (paymentMethod === 'credit_card' || paymentMethod === 'pay_later') {
        const [firstId, ...remainingIds] = createdOrders.map((order) => order.id);
        const remaining = remainingIds.length
          ? `?remaining=${encodeURIComponent(remainingIds.join(','))}`
          : '';
        navigate(`/payment-demo/${firstId}${remaining}`);
      } else {
        navigate('/orders');
      }
    } catch (error) {
      checkoutCompletedRef.current = false;
      const errMessage =
        error.response?.data?.errors?.[0]?.message ||
        error.response?.data?.message ||
        error.message ||
        'Không thể thực hiện thanh toán. Vui lòng thử lại!';
      toast.error(errMessage);
      pricing.refresh();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8 space-y-3">
        <div>
          <h1 className="text-3xl font-bold text-light-text dark:text-dark-text">
            Thanh toán đơn hàng
          </h1>
          <p className="text-sm text-light-muted dark:text-dark-muted mt-1">
            Đơn hàng sẽ được tách thành {vendorPackages.length} kiện hàng tương ứng với{' '}
            {vendorPackages.length} nhà bán hàng
          </p>
        </div>
        {reorderData && (
          <div className="p-3.5 rounded-xl bg-primary/10 border border-primary/25 text-xs sm:text-sm text-light-text dark:text-dark-text flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
            <span>
              Đang <strong>mua lại theo thông tin đơn hàng trước</strong> (sản phẩm, số lượng, địa chỉ nhận hàng, phương thức thanh toán và ưu đãi còn hiệu lực). Vui lòng kiểm tra lại tổng tiền hiện tại trước khi xác nhận.
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-col lg:flex-row gap-8">
        <div className="flex-1">
          <form onSubmit={handleSubmit} className="space-y-6">
            <CheckoutAddressSection
              addresses={addresses}
              isLoadingAddresses={isLoadingAddresses}
              hasReorderAddress={hasReorderAddress}
              reorderData={reorderData}
              reorderAddressId={REORDER_ADDRESS_ID}
              selectedAddressId={selectedAddressId}
              onSelectAddress={setSelectedAddressId}
              isAddingNewAddress={isAddingNewAddress}
              onStartAddNewAddress={() => {
                setIsAddingNewAddress(true);
                setAddressMsg({ type: '', text: '' });
              }}
              onCancelAddNewAddress={() => {
                setIsAddingNewAddress(false);
                setAddressMsg({ type: '', text: '' });
              }}
              addressMsg={addressMsg}
              newAddressForm={newAddressForm}
              onChangeNewAddressForm={setNewAddressForm}
              isSavingAddress={isSavingAddress}
              onSaveNewAddress={handleSaveNewAddress}
            />

            <CheckoutPaymentSection
              paymentMethod={paymentMethod}
              onChangePaymentMethod={setPaymentMethod}
            />

            <Button
              type="submit"
              size="lg"
              className="w-full text-base font-bold shadow-lg shadow-primary/20 h-12 cursor-pointer"
              isLoading={isSubmitting}
              disabled={!pricing.ready}
            >
              Xác nhận đặt {vendorPackages.length} đơn hàng
            </Button>
          </form>
        </div>

        {/* Unified Order Summary & Multi-Vendor Packages Panel */}
        <div className="w-full lg:w-96 xl:w-[420px] shrink-0">
          <OrderSummaryPanel mode="checkout" items={checkoutItems} pricing={pricing} />
        </div>
      </div>
    </div>
  );
}
