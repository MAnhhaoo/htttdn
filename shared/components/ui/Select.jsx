import { forwardRef, useId } from 'react';

export const Select = forwardRef(
  ({ label, error, id, options = [], className = '', selectClassName = '', ...props }, ref) => {
    const autoId = useId();
    const selectId = id || autoId;
    const errorId = `${selectId}-error`;
    return (
      <div className={className}>
        {label && (
          <label
            htmlFor={selectId}
            className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
          >
            {label}
          </label>
        )}
        <select
          id={selectId}
          ref={ref}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={`w-full px-3 py-2 border rounded-lg text-sm outline-none transition-colors bg-white dark:bg-slate-900 dark:text-white
          ${
            error
              ? 'border-red-300 dark:border-red-500/50 focus:border-red-500 focus:ring-1 focus:ring-red-500'
              : 'border-slate-200 dark:border-slate-700 focus:border-[#2A5C4A] focus:ring-1 focus:ring-[#2A5C4A] dark:focus:border-[#579678] dark:focus:ring-[#579678]'
          } ${selectClassName}
        `}
          {...props}
        >
          {options.map((opt, i) => (
            <option key={`${opt.value ?? i}`} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        {error && (
          <p id={errorId} role="alert" className="mt-1 text-xs text-red-600 dark:text-rose-400">
            {error}
          </p>
        )}
      </div>
    );
  },
);

Select.displayName = 'Select';

