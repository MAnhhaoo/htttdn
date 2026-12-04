import { forwardRef, useId } from 'react';

export const Input = forwardRef(({ label, error, id, className = '', ...props }, ref) => {
  const autoId = useId();
  const inputId = id || autoId;
  return (
    <div className={className}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
        >
          {label}
        </label>
      )}
      <input
        id={inputId}
        ref={ref}
        className={`w-full px-3 py-2 border rounded-lg text-sm outline-none transition-colors bg-white dark:bg-slate-900 dark:text-white
          ${
            error
              ? 'border-red-300 dark:border-red-500/50 focus:border-red-500 focus:ring-1 focus:ring-red-500'
              : 'border-slate-200 dark:border-slate-700 focus:border-[#2A5C4A] focus:ring-1 focus:ring-[#2A5C4A] dark:focus:border-[#579678] dark:focus:ring-[#579678]'
          }
        `}
        {...props}
      />
      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </div>
  );
});

Input.displayName = 'Input';

