const PAYMENT_OPTIONS = [
  { value: 'cod', label: 'Thanh toán khi nhận hàng (COD)' },
  { value: 'credit_card', label: 'Thẻ tín dụng / Thẻ ghi nợ (Demo)' },
  { value: 'pay_later', label: 'Mua trước trả sau (Pay Later Demo)' },
];

export default function CheckoutPaymentSection({ paymentMethod, onChangePaymentMethod }) {
  return (
    <div className="bg-white dark:bg-dark-card border border-light-border dark:border-dark-border rounded-2xl p-6 shadow-xs">
      <h2 className="text-lg font-bold text-light-text dark:text-dark-text mb-4">
        Phương thức thanh toán
      </h2>
      <div className="space-y-3">
        {PAYMENT_OPTIONS.map((option) => (
          <label
            key={option.value}
            className={`flex items-center gap-3 p-4 border rounded-xl cursor-pointer transition ${
              paymentMethod === option.value
                ? 'border-primary bg-primary/5 dark:bg-primary/10 shadow-xs'
                : 'border-light-border dark:border-dark-border'
            }`}
          >
            <input
              type="radio"
              name="payment"
              value={option.value}
              checked={paymentMethod === option.value}
              onChange={(e) => onChangePaymentMethod(e.target.value)}
              className="text-primary focus:ring-primary h-4 w-4"
            />
            <span className="font-medium text-sm text-light-text dark:text-dark-text">
              {option.label}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
