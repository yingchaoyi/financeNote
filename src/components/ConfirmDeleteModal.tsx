import { useEffect, useState } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import { formatCurrency } from '../utils/finance';

export interface DeleteConfirmTarget {
  kind: 'expense' | 'income' | 'split';
  title: string;
  amount: number;
  date?: string;
  subtitle?: string;
  extraWarning?: string;
}

interface ConfirmDeleteModalProps {
  target: DeleteConfirmTarget | null;
  onCancel: () => void;
  onConfirm: () => Promise<void> | void;
}

export function ConfirmDeleteModal({
  target,
  onCancel,
  onConfirm,
}: ConfirmDeleteModalProps) {
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!target) {
      setSubmitting(false);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [target, submitting, onCancel]);

  if (!target) return null;

  const heading =
    target.kind === 'income'
      ? '确认删除该笔收入记录？'
      : target.kind === 'split'
        ? '确认移除该条分单明细？'
        : '确认删除该笔消费记录？';

  const handleConfirm = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onConfirm();
      onCancel();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => {
        if (!submitting) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-delete-heading"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-xl shadow-xl max-h-[92dvh] overflow-y-auto px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/70 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4.5 h-4.5 text-red-600 dark:text-red-400" />
            </div>
            <div className="min-w-0">
              <h3
                id="confirm-delete-heading"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                {heading}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                删除后将从云端账本永久移除，无法撤销，请确认核对下方信息。
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            aria-label="关闭删除确认弹窗"
            className="p-1.5 -mr-1.5 -mt-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md disabled:opacity-40 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Target record summary card */}
        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
          <div className="flex items-start justify-between gap-3">
            <span className="font-medium text-sm text-slate-900 dark:text-slate-100 break-words min-w-0">
              {target.title}
            </span>
            <span
              className={`font-mono-num font-semibold text-sm shrink-0 ${
                target.kind === 'income'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {target.kind === 'income' ? '+' : ''}
              {formatCurrency(target.amount)}
            </span>
          </div>
          {(target.date || target.subtitle) && (
            <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              {target.date && <span className="font-mono-num">{target.date}</span>}
              {target.date && target.subtitle && <span>·</span>}
              {target.subtitle && <span className="break-words">{target.subtitle}</span>}
            </div>
          )}
        </div>

        {target.extraWarning && (
          <div className="px-3.5 py-2.5 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
            {target.extraWarning}
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3 pt-1">
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm sm:text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg sm:rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50"
          >
            取消
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleConfirm()}
            data-testid="confirm-delete-submit"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 text-sm sm:text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg sm:rounded-md disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{submitting ? '正在删除...' : '确认删除'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
