import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);
const noop = () => {};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const confirmResolverRef = useRef(null);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message, type = 'info', duration = 3200) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, message, type }]);
      if (duration > 0) {
        setTimeout(() => removeToast(id), duration);
      }
    },
    [removeToast],
  );

  const resolveConfirm = useCallback((accepted) => {
    const resolver = confirmResolverRef.current;
    confirmResolverRef.current = null;
    setConfirmState(null);
    resolver?.(accepted);
  }, []);

  const confirm = useCallback((input) => {
    const options = typeof input === 'string' ? { message: input } : { ...input };
    return new Promise((resolve) => {
      if (confirmResolverRef.current) {
        confirmResolverRef.current(false);
      }
      confirmResolverRef.current = resolve;
      setConfirmState({
        title: options.title || 'Xác nhận thao tác',
        message: options.message || '',
        confirmText: options.confirmText || 'Xác nhận',
        cancelText: options.cancelText || 'Hủy',
        variant: options.variant || 'danger',
      });
    });
  }, []);

  useEffect(() => {
    if (!confirmState) return;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') resolveConfirm(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmState, resolveConfirm]);

  const toast = useMemo(
    () => ({
      success: (msg, duration) => showToast(msg, 'success', duration),
      error: (msg, duration) => showToast(msg, 'error', duration),
      warning: (msg, duration) => showToast(msg, 'warning', duration),
      info: (msg, duration) => showToast(msg, 'info', duration),
    }),
    [showToast],
  );

  const contextValue = useMemo(
    () => ({ showToast, toast, confirm }),
    [showToast, toast, confirm],
  );

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      {confirmState &&
        createPortal(
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={confirmState.title}
          >
            <div
              className="fixed inset-0 bg-[#08130E]/60 backdrop-blur-sm"
              onClick={() => resolveConfirm(false)}
            />
            <div className="relative w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl p-6 space-y-4">
              <div className="flex items-start gap-3">
                <div
                  className={`p-2 rounded-xl shrink-0 ${
                    confirmState.variant === 'danger'
                      ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400'
                      : 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400'
                  }`}
                >
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-base font-bold text-slate-800 dark:text-white">
                    {confirmState.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                    {confirmState.message}
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => resolveConfirm(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  {confirmState.cancelText}
                </button>
                <button
                  type="button"
                  onClick={() => resolveConfirm(true)}
                  className={`px-4 py-2 rounded-xl text-sm font-semibold text-white transition-colors cursor-pointer ${
                    confirmState.variant === 'danger'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-[#1A3A2C] hover:bg-[#132B20]'
                  }`}
                >
                  {confirmState.confirmText}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-4 inset-x-4 sm:left-auto sm:right-4 sm:max-w-sm sm:w-full z-[100] flex flex-col gap-2 pointer-events-none"
        >
          {toasts.map((item) => {
            const isSuccess = item.type === 'success';
            const isError = item.type === 'error';
            const isWarning = item.type === 'warning';
            const Icon = isSuccess
              ? CheckCircle2
              : isError
                ? AlertCircle
                : isWarning
                  ? AlertTriangle
                  : Info;
            return (
              <div
                key={item.id}
                role={isError ? 'alert' : 'status'}
                className={`pointer-events-auto flex items-start gap-2.5 p-3.5 rounded-xl shadow-lg border text-xs font-medium transition-all ${
                  isSuccess
                    ? 'bg-emerald-50 dark:bg-emerald-950/90 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                    : isError
                      ? 'bg-rose-50 dark:bg-rose-950/90 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                      : isWarning
                        ? 'bg-amber-50 dark:bg-amber-950/90 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="flex-1 leading-relaxed">{item.message}</span>
                <button
                  type="button"
                  aria-label="Đóng thông báo"
                  onClick={() => removeToast(item.id)}
                  className="opacity-60 hover:opacity-100 p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      showToast: noop,
      toast: {
        success: noop,
        error: noop,
        warning: noop,
        info: noop,
      },
    };
  }
  return ctx;
}

export function useConfirm() {
  const ctx = useContext(ToastContext);
  if (!ctx?.confirm) {
    return async () => false;
  }
  return ctx.confirm;
}

