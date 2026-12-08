import { CheckCircle2, AlertCircle, Plus, MapPin, Check, X } from 'lucide-react';
import Input from '../../../components/common/Input/Input';
import Button from '../../../components/common/Button/Button';

export default function CheckoutAddressSection({
  addresses,
  isLoadingAddresses = false,
  hasReorderAddress,
  reorderData,
  reorderAddressId,
  selectedAddressId,
  onSelectAddress,
  isAddingNewAddress,
  onStartAddNewAddress,
  onCancelAddNewAddress,
  addressMsg,
  newAddressForm,
  onChangeNewAddressForm,
  isSavingAddress,
  onSaveNewAddress,
}) {
  const showReorderSnapshotOption =
    hasReorderAddress &&
    !addresses.some((a) => {
      const full = [a.addressLine, a.ward, a.district, a.province]
        .filter(Boolean)
        .join(', ')
        .trim()
        .toLowerCase();
      return (
        full === reorderData.shippingAddress.trim().toLowerCase() &&
        (a.receiverName || '').trim().toLowerCase() ===
          reorderData.receiverName.trim().toLowerCase() &&
        (a.phone || '').trim() === reorderData.receiverPhone.trim()
      );
    });

  return (
    <div className="bg-white dark:bg-dark-card border border-light-border dark:border-dark-border rounded-2xl p-6 shadow-xs">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-light-text dark:text-dark-text flex items-center gap-2">
          <MapPin className="w-5 h-5 text-primary" />
          Địa chỉ nhận hàng
        </h2>
        {!isLoadingAddresses && addresses.length > 0 && !isAddingNewAddress && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onStartAddNewAddress}
            className="flex items-center gap-1.5 text-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm địa chỉ mới</span>
          </Button>
        )}
      </div>

      {addressMsg.text && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 mb-4 ${
            addressMsg.type === 'success'
              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
              : 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
          }`}
        >
          {addressMsg.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          )}
          <span>{addressMsg.text}</span>
        </div>
      )}

      {isLoadingAddresses && !hasReorderAddress ? (
        <div className="space-y-3 mb-4" aria-busy="true" aria-label="Đang tải địa chỉ giao hàng">
          <div className="h-4 w-48 rounded bg-gray-200 dark:bg-dark-surface animate-pulse" />
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="p-4 border border-light-border dark:border-dark-border rounded-xl space-y-2.5 animate-pulse"
            >
              <div className="flex items-center gap-2">
                <div className="h-4 w-32 rounded bg-gray-200 dark:bg-dark-surface" />
                <div className="h-3.5 w-24 rounded bg-gray-200 dark:bg-dark-surface" />
              </div>
              <div className="h-3.5 w-3/4 rounded bg-gray-200 dark:bg-dark-surface" />
            </div>
          ))}
        </div>
      ) : (addresses.length > 0 || hasReorderAddress) && !isAddingNewAddress ? (
        <div className="space-y-3 mb-4">
          <p className="font-medium text-xs text-light-muted dark:text-dark-muted">
            Chọn địa chỉ giao hàng của bạn (
            {addresses.length + (hasReorderAddress && selectedAddressId === reorderAddressId ? 1 : 0)}{' '}
            địa chỉ):
          </p>
          {showReorderSnapshotOption && (
            <label
              className={`flex items-start gap-3 p-4 border rounded-xl cursor-pointer transition ${
                selectedAddressId === reorderAddressId
                  ? 'border-primary bg-primary/5 dark:bg-primary/10 shadow-xs'
                  : 'border-light-border dark:border-dark-border hover:bg-light-bg dark:hover:bg-dark-bg'
              }`}
            >
              <input
                type="radio"
                name="address"
                value={reorderAddressId}
                checked={selectedAddressId === reorderAddressId}
                onChange={() => onSelectAddress(reorderAddressId)}
                className="mt-1 text-primary focus:ring-primary h-4 w-4"
              />
              <div className="flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-bold text-sm text-light-text dark:text-dark-text">
                    {reorderData.receiverName}
                  </p>
                  <span className="text-xs text-light-muted dark:text-dark-muted">
                    • {reorderData.receiverPhone}
                  </span>
                  <span className="text-[10px] px-2 py-0.5 bg-primary/15 text-primary font-bold rounded-full">
                    Từ đơn hàng trước
                  </span>
                </div>
                <p className="text-xs text-light-muted dark:text-dark-muted mt-1 leading-relaxed">
                  {reorderData.shippingAddress}
                </p>
              </div>
            </label>
          )}
          {addresses.map((addr) => (
            <label
              key={addr.id}
              className={`flex items-start gap-3 p-4 border rounded-xl cursor-pointer transition ${
                selectedAddressId === addr.id
                  ? 'border-primary bg-primary/5 dark:bg-primary/10 shadow-xs'
                  : 'border-light-border dark:border-dark-border hover:bg-light-bg dark:hover:bg-dark-bg'
              }`}
            >
              <input
                type="radio"
                name="address"
                value={addr.id}
                checked={selectedAddressId === addr.id}
                onChange={() => onSelectAddress(addr.id)}
                className="mt-1 text-primary focus:ring-primary h-4 w-4"
              />
              <div className="flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-bold text-sm text-light-text dark:text-dark-text">
                    {addr.receiverName}
                  </p>
                  <span className="text-xs text-light-muted dark:text-dark-muted">
                    • {addr.phone}
                  </span>
                  {addr.isDefault && (
                    <span className="text-[10px] px-2 py-0.5 bg-primary/10 text-primary font-bold rounded-full">
                      Mặc định
                    </span>
                  )}
                </div>
                <p className="text-xs text-light-muted dark:text-dark-muted mt-1 leading-relaxed">
                  {[addr.addressLine, addr.ward, addr.district, addr.province]
                    .filter(Boolean)
                    .join(', ')}
                </p>
              </div>
            </label>
          ))}
        </div>
      ) : null}

      {!isLoadingAddresses && ((addresses.length === 0 && !hasReorderAddress) || isAddingNewAddress) && (
        <div className="p-4 bg-light-bg dark:bg-dark-bg rounded-xl border border-light-border dark:border-dark-border space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-light-text dark:text-dark-text uppercase tracking-wider">
              Nhập thông tin địa chỉ mới
            </p>
            {addresses.length > 0 && (
              <button
                type="button"
                onClick={onCancelAddNewAddress}
                className="text-xs text-light-muted hover:text-light-text flex items-center gap-1 font-medium cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Hủy bỏ</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Người nhận"
              required
              placeholder="Nguyễn Văn A"
              value={newAddressForm.receiverName}
              onChange={(e) =>
                onChangeNewAddressForm({ ...newAddressForm, receiverName: e.target.value })
              }
            />
            <Input
              label="Số điện thoại"
              required
              placeholder="0912345678"
              value={newAddressForm.phone}
              onChange={(e) =>
                onChangeNewAddressForm({ ...newAddressForm, phone: e.target.value })
              }
            />
          </div>
          <Input
            label="Địa chỉ giao hàng chi tiết (Số nhà, đường, phường, quận, tỉnh)"
            required
            placeholder="VD: 123 Lê Lợi, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh"
            value={newAddressForm.addressLine}
            onChange={(e) =>
              onChangeNewAddressForm({ ...newAddressForm, addressLine: e.target.value })
            }
          />

          <div className="flex items-center justify-between pt-2">
            <label className="flex items-center gap-2 cursor-pointer text-xs text-light-text dark:text-dark-text">
              <input
                type="checkbox"
                checked={newAddressForm.isDefault}
                onChange={(e) =>
                  onChangeNewAddressForm({ ...newAddressForm, isDefault: e.target.checked })
                }
                className="rounded text-primary focus:ring-primary w-4 h-4"
              />
              <span>Đặt làm địa chỉ nhận hàng mặc định</span>
            </label>

            <Button
              type="button"
              size="sm"
              onClick={onSaveNewAddress}
              isLoading={isSavingAddress}
              className="bg-primary hover:bg-primary/90 text-white font-semibold text-xs shadow-xs"
            >
              <Check className="w-3.5 h-3.5 mr-1" />
              Xác nhận &amp; Lưu địa chỉ mới
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
