import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Gift,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  applyMergedSplitRefunds,
  formatCurrency,
  getMergedOrderOriginalAmount,
  getPurchaseSourceLabel,
  isGiftSplitItem,
  isRefundedSplitItem,
  resolveExpenseMajorCategoryMeta,
  type SplitRefundSelection,
} from '../utils/finance';
import type {
  ExpenseRecord,
  HouseholdSettings,
  SplitExpenseItem,
} from '../types/ledger';

export interface ApplySplitRefundsPayload {
  amount: number;
  originalAmount: number | undefined;
  splitItems: SplitExpenseItem[];
  refundCount: number;
  refundTotal: number;
}

interface SplitRefundModalProps {
  open: boolean;
  expense: ExpenseRecord | null;
  settings: HouseholdSettings;
  onClose: () => void;
  onConfirm: (
    expense: ExpenseRecord,
    payload: ApplySplitRefundsPayload
  ) => Promise<void> | void;
}

interface ItemDraftState {
  checked: boolean;
  refundInput: string;
}

function roundCents(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function SplitRefundModal({
  open,
  expense,
  settings,
  onClose,
  onConfirm,
}: SplitRefundModalProps) {
  const [drafts, setDrafts] = useState<Record<string, ItemDraftState>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !expense) return;
    setError('');
    setSubmitting(false);
    const initial: Record<string, ItemDraftState> = {};
    for (const item of expense.splitItems || []) {
      const refunded = isRefundedSplitItem(item);
      const initialAmount = refunded
        ? Number(item.refundAmount ?? item.amount)
        : Number(item.amount);
      initial[item.id] = {
        checked: refunded,
        refundInput: Number.isFinite(initialAmount) ? String(initialAmount) : '0',
      };
    }
    setDrafts(initial);
  }, [open, expense]);

  const splitItems = useMemo(
    () => (expense && Array.isArray(expense.splitItems) ? expense.splitItems : []),
    [expense]
  );

  const originalAmount = useMemo(
    () => (expense ? getMergedOrderOriginalAmount(expense) : 0),
    [expense]
  );

  const preview = useMemo(() => {
    let selectedCount = 0;
    let refundSum = 0;
    for (const item of splitItems) {
      const d = drafts[item.id];
      if (!d?.checked) continue;
      selectedCount += 1;
      const parsed = Number(d.refundInput.trim());
      if (Number.isFinite(parsed) && parsed >= 0) {
        refundSum += parsed;
      }
    }
    const refundTotal = roundCents(refundSum);
    const netAmount =
      selectedCount > 0
        ? roundCents(Math.max(0, originalAmount - refundTotal))
        : originalAmount;
    const exceedsOriginal =
      selectedCount > 0 && refundTotal - originalAmount > 0.005;
    return {
      selectedCount,
      refundTotal,
      netAmount,
      exceedsOriginal,
    };
  }, [drafts, originalAmount, splitItems]);

  if (!open || !expense) return null;

  const toggleItem = (item: SplitExpenseItem) => {
    setError('');
    setDrafts((prev) => {
      const current = prev[item.id] || {
        checked: false,
        refundInput: String(item.amount),
      };
      const nextChecked = !current.checked;
      return {
        ...prev,
        [item.id]: {
          checked: nextChecked,
          refundInput:
            nextChecked && current.refundInput.trim() === ''
              ? String(item.amount)
              : current.refundInput,
        },
      };
    });
  };

  const updateRefundInput = (itemId: string, value: string) => {
    setError('');
    setDrafts((prev) => ({
      ...prev,
      [itemId]: {
        checked: prev[itemId]?.checked ?? true,
        refundInput: value,
      },
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const selections: Record<string, SplitRefundSelection> = {};
    for (const item of splitItems) {
      const d = drafts[item.id];
      if (d?.checked) {
        const trimmed = d.refundInput.trim();
        const num = Number(trimmed);
        if (trimmed === '' || !Number.isFinite(num) || num < 0 || num > 100_000_000) {
          setError(`请为「${item.title}」输入有效的退款金额（≥ 0）。`);
          return;
        }
        selections[item.id] = {
          isRefunded: true,
          refundAmount: roundCents(num),
        };
      } else {
        selections[item.id] = {
          isRefunded: false,
          refundAmount: 0,
        };
      }
    }

    const result = applyMergedSplitRefunds(expense, selections);
    setSubmitting(true);
    try {
      await onConfirm(expense, result);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存退款设置失败，请重试。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/55 dark:bg-black/70 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="split-refund-modal-title"
      data-testid="split-refund-modal"
    >
      <div className="bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-700 rounded-t-2xl sm:rounded-xl shadow-xl w-full max-w-xl max-h-[92dvh] flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom,0px)] sm:pb-0">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/80 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 mt-0.5">
              <RotateCcw className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="split-refund-modal-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                商品退货 / 退款登记
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {expense.date} · {expense.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="关闭窗口"
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form + Scrollable Body */}
        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="overflow-y-auto px-5 sm:px-6 py-4 sm:py-5 space-y-4 flex-1">
            <div className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 rounded-lg px-3.5 py-2.5">
              勾选已退货/退款的商品并填写实际退款金额（如因优惠券叠加导致实退金额与商品原价不一致，可直接填写实际退款额）。保存后该商品将带「已退货退款」标记，合单总价自动减去退款金额且不计入总账。
            </div>

            {/* Live Reconciliation Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-2.5">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  原合单总额
                </div>
                <div className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
                  {formatCurrency(originalAmount)}
                </div>
              </div>

              <div className="rounded-lg border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/30 px-3.5 py-2.5">
                <div className="text-[11px] text-rose-700 dark:text-rose-300">
                  退款合计（已选 {preview.selectedCount} 件）
                </div>
                <div
                  data-testid="refund-preview-total"
                  className="text-sm font-semibold font-mono-num text-rose-700 dark:text-rose-300 mt-0.5"
                >
                  {preview.selectedCount > 0
                    ? `-${formatCurrency(preview.refundTotal)}`
                    : formatCurrency(0)}
                </div>
              </div>

              <div className="rounded-lg border border-teal-200/80 dark:border-teal-900/60 bg-teal-50/60 dark:bg-teal-950/30 px-3.5 py-2.5">
                <div className="text-[11px] text-teal-800 dark:text-teal-300">
                  实付净额（计入总账）
                </div>
                <div
                  data-testid="refund-preview-net"
                  className="text-sm font-bold font-mono-num text-teal-900 dark:text-teal-200 mt-0.5"
                >
                  {formatCurrency(preview.netAmount)}
                </div>
              </div>
            </div>

            {preview.exceedsOriginal && (
              <div className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-lg px-3.5 py-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>
                  累计退款金额（{formatCurrency(preview.refundTotal)}）高于原合单总额（
                  {formatCurrency(originalAmount)}），计入总账的实付净额将按 ¥0.00 计算。
                </span>
              </div>
            )}

            {/* Split Items List */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                <span>合单商品明细（共 {splitItems.length} 件）</span>
                <span className="text-[11px] font-normal text-slate-400 dark:text-slate-500">
                  取消勾选可撤销退款标记
                </span>
              </div>

              {splitItems.length === 0 ? (
                <div className="text-xs text-slate-500 dark:text-slate-400 text-center py-6 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg">
                  该合单暂无子商品明细，请先添加明细后再登记商品退款。
                </div>
              ) : (
                <div className="space-y-2">
                  {splitItems.map((item) => {
                    const draft = drafts[item.id] || {
                      checked: false,
                      refundInput: String(item.amount),
                    };
                    const isGift = isGiftSplitItem(item);
                    const itemMeta = resolveExpenseMajorCategoryMeta(
                      {
                        majorCategory: item.majorCategory,
                        majorCategoryId: item.majorCategoryId,
                        majorCategoryLabel: item.majorCategoryLabel,
                      },
                      settings
                    );
                    const parsedRefund = Number(draft.refundInput.trim());
                    const hasValidRefund =
                      draft.refundInput.trim() !== '' &&
                      Number.isFinite(parsedRefund) &&
                      parsedRefund >= 0;
                    const diffFromOriginal = hasValidRefund
                      ? roundCents(parsedRefund - item.amount)
                      : 0;

                    return (
                      <div
                        key={item.id}
                        data-testid={`refund-item-row-${item.id}`}
                        className={`rounded-lg border transition-colors p-3 ${
                          draft.checked
                            ? 'border-rose-300 dark:border-rose-700/80 bg-rose-50/40 dark:bg-rose-950/25'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() => toggleItem(item)}
                            aria-pressed={draft.checked}
                            aria-label={`选择退款商品 ${item.title}`}
                            data-testid={`refund-checkbox-${item.id}`}
                            className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                              draft.checked
                                ? 'bg-rose-600 border-rose-600 text-white'
                                : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-transparent hover:border-rose-400'
                            }`}
                          >
                            <Check className="w-3 h-3 stroke-[3]" />
                          </button>

                          <div
                            onClick={() => toggleItem(item)}
                            className="min-w-0 flex-1 cursor-pointer select-none"
                          >
                            <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-900 dark:text-slate-100">
                              {isGift && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                  <Gift className="w-2.5 h-2.5" />
                                  <span>赠品</span>
                                </span>
                              )}
                              {draft.checked && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium rounded bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                                  退货退款
                                </span>
                              )}
                              <span
                                className={
                                  draft.checked
                                    ? 'line-through text-slate-500 dark:text-slate-400 break-words'
                                    : 'break-words'
                                }
                              >
                                {item.title}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-1.5">
                              <span className={itemMeta.textColor}>
                                {itemMeta.icon} {itemMeta.shortLabel}
                              </span>
                              <span>·</span>
                              <span>{item.subCategory}</span>
                              {item.purchaseSource && (
                                <>
                                  <span>·</span>
                                  <span>{getPurchaseSourceLabel(item.purchaseSource)}</span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div
                              className={`text-xs font-mono-num font-semibold ${
                                draft.checked
                                  ? 'line-through text-slate-400 dark:text-slate-500'
                                  : isGift
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {formatCurrency(item.amount)}
                            </div>
                            <div className="text-[10px] text-slate-400 dark:text-slate-500">
                              商品原价
                            </div>
                          </div>
                        </div>

                        {/* Actual refund amount input when checked */}
                        {draft.checked && (
                          <div className="mt-3 pt-2.5 border-t border-rose-200/70 dark:border-rose-800/60 pl-0 sm:pl-7 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <label
                                htmlFor={`refund-amount-${item.id}`}
                                className="text-xs font-medium text-rose-800 dark:text-rose-200 whitespace-nowrap"
                              >
                                实际退款金额 (¥)
                              </label>
                              <input
                                id={`refund-amount-${item.id}`}
                                data-testid={`refund-amount-input-${item.id}`}
                                type="number"
                                step="0.01"
                                min="0"
                                inputMode="decimal"
                                value={draft.refundInput}
                                onChange={(e) =>
                                  updateRefundInput(item.id, e.target.value)
                                }
                                placeholder={String(item.amount)}
                                className="w-32 px-2.5 py-1.5 text-sm font-mono-num font-semibold rounded-md border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-500"
                              />
                              {Math.abs(diffFromOriginal) >= 0.01 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateRefundInput(item.id, String(item.amount))
                                  }
                                  className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 underline underline-offset-2"
                                >
                                  填原价
                                </button>
                              )}
                            </div>

                            {hasValidRefund && Math.abs(diffFromOriginal) >= 0.01 && (
                              <span className="text-[11px] font-mono-num text-rose-700 dark:text-rose-300">
                                {diffFromOriginal > 0
                                  ? `较原价多退 +${formatCurrency(diffFromOriginal)}`
                                  : `较原价少退 -${formatCurrency(Math.abs(diffFromOriginal))}`}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {error && (
              <div className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg px-3.5 py-2.5">
                {error}
              </div>
            )}
          </div>

          {/* Footer — symmetric padding on all sides */}
          <div className="px-5 sm:px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/90 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="w-full sm:w-auto px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting || splitItems.length === 0}
              data-testid="confirm-split-refund-btn"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-md disabled:opacity-40 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{submitting ? '保存中...' : '保存退款设置'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
