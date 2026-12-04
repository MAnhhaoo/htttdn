import { useState, useEffect } from 'react';
import { Minus, Plus } from 'lucide-react';

/**
 * Reusable numeric QuantityInput allowing direct keyboard input + +/- stepper buttons,
 * with automatic [min, max] clamping on blur/Enter and stock-exceeded callback.
 */
export default function QuantityInput({
  value = 1,
  min = 1,
  max = 999,
  disabled = false,
  size = 'md', // 'sm' | 'md'
  ariaLabel = 'Số lượng',
  onChange,
  onExceedMax,
}) {
  const safeMax = Math.max(min, Number(max) || min);
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commitValue = (raw) => {
    const parsed = parseInt(String(raw).replace(/[^\d]/g, ''), 10);
    if (Number.isNaN(parsed) || parsed < min) {
      setDraft(String(min));
      if (value !== min) onChange?.(min);
      return;
    }
    if (parsed > safeMax) {
      setDraft(String(safeMax));
      onExceedMax?.(safeMax);
      if (value !== safeMax) onChange?.(safeMax);
      return;
    }
    setDraft(String(parsed));
    if (value !== parsed) onChange?.(parsed);
  };

  const handleStep = (delta) => {
    if (disabled) return;
    const next = Number(value) + delta;
    if (next < min) return;
    if (next > safeMax) {
      onExceedMax?.(safeMax);
      return;
    }
    setDraft(String(next));
    onChange?.(next);
  };

  const isSm = size === 'sm';
  const heightCls = isSm ? 'h-9' : 'h-10';
  const btnWidthCls = isSm ? 'w-9' : 'w-10';
  const inputWidthCls = isSm ? 'w-12 text-xs sm:text-sm' : 'w-14 text-sm';

  return (
    <div
      className={`inline-flex items-center border border-light-border dark:border-dark-border rounded-lg ${heightCls} bg-white dark:bg-dark-card overflow-hidden`}
    >
      <button
        type="button"
        onClick={() => handleStep(-1)}
        disabled={disabled || value <= min}
        aria-label={`Giảm ${ariaLabel}`}
        className={`${btnWidthCls} h-full flex items-center justify-center text-light-muted hover:text-[#1A3A2C] dark:hover:text-[#DEC47E] disabled:opacity-40 transition-colors cursor-pointer border-r border-light-border dark:border-dark-border`}
      >
        <Minus className={isSm ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
      </button>

      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        aria-label={ariaLabel}
        disabled={disabled}
        value={draft}
        onChange={(e) => {
          const digitsOnly = e.target.value.replace(/[^\d]/g, '');
          setDraft(digitsOnly);
        }}
        onBlur={() => commitValue(draft)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commitValue(draft);
            e.currentTarget.blur();
          }
        }}
        className={`${inputWidthCls} h-full text-center font-bold bg-transparent text-light-text dark:text-dark-text outline-none focus:bg-[#EEF5F1]/60 dark:focus:bg-[#1A3A2C]/30 disabled:opacity-50`}
      />

      <button
        type="button"
        onClick={() => handleStep(1)}
        disabled={disabled || value >= safeMax}
        aria-label={`Tăng ${ariaLabel}`}
        className={`${btnWidthCls} h-full flex items-center justify-center text-light-muted hover:text-[#1A3A2C] dark:hover:text-[#DEC47E] disabled:opacity-40 transition-colors cursor-pointer border-l border-light-border dark:border-dark-border`}
      >
        <Plus className={isSm ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
      </button>
    </div>
  );
}
