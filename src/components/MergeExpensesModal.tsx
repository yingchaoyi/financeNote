import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, Gift, Layers, X } from 'lucide-react';
import {
  PAYMENT_CHANNELS,
  buildMergedOrderDraft,
  formatAccountDisplay,
  formatCurrency,
  getEffectivePurchaseSources,
  getPurchaseSourceLabel,
  isGiftSplitItem,
  resolveExpenseMajorCategoryMeta,
} from '../utils/finance';
import type {
  ExpenseRecord,
  HouseholdSettings,
  PartnerId,
  PayerType,
  PaymentChannel,
  SplitExpenseItem,
} from '../types/ledger';

export interface BatchMergeSubmitPayload {
  date: string;
  title: string;
  amount: number;
  payer: PayerType;
  paymentChannel: PaymentChannel;
  accountId?: string;
  purchaseSource?: string;
  notes?: string;
  splitItems: SplitExpenseItem[];
  lockOnCreate: boolean;
}

interface MergeExpensesModalProps {
  open: boolean;
  selectedExpenses: ExpenseRecord[];
  settings: HouseholdSettings;
  activePartner: PartnerId;
  onClose: () => void;
  onConfirmMerge: (
    sourceExpenses: ExpenseRecord[],
    payload: BatchMergeSubmitPayload
  ) => Promise<void>;
}

export function MergeExpensesModal({
  open,
  selectedExpenses,
  settings,
  activePartner,
  onClose,
  onConfirmMerge,
}: MergeExpensesModalProps) {
  const draft = useMemo(
    () => buildMergedOrderDraft(selectedExpenses, settings),
    [selectedExpenses, settings]
  );

  const effectiveSources = useMemo(
    () => getEffectivePurchaseSources(settings),
    [settings]
  );

  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [amount, setAmount] = useState('');
  const [payer, setPayer] = useState<PayerType>('A');
  const [paymentChannel, setPaymentChannel] = useState<PaymentChannel>('wechat');
  const [accountId, setAccountId] = useState('');
  const [purchaseSource, setPurchaseSource] = useState('');
  const [notes, setNotes] = useState('');
  const [lockOnCreate, setLockOnCreate] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(draft.title);
    setDate(draft.date);
    setAmount(draft.amount.toFixed(2));
    setPayer(draft.payer);
    setPaymentChannel(draft.paymentChannel);
    setAccountId(draft.accountId);
    setPurchaseSource(draft.purchaseSource);
    setNotes('');
    setLockOnCreate(false);
    setError('');
    setSubmitting(false);
  }, [open, draft]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, submitting, onClose]);

  if (!open || selectedExpenses.length < 2) return null;

  const parsedAmount = Number(amount);
  const splitSum = draft.amount;
  const amountDiff = Number.isFinite(parsedAmount)
    ? Math.round((parsedAmount - splitSum) * 100) / 100
    : 0;
  const hasLocked = draft.lockedExpenses.length > 0;
  const actorName =
    activePartner === 'A' ? settings.partnerA.name : settings.partnerB.name;

  const handlePayerChange = (nextPayer: PayerType) => {
    setPayer(nextPayer);
    if (accountId) {
      const currentAcc = settings.accounts.find((a) => a.id === accountId);
      if (currentAcc && currentAcc.owner !== nextPayer) {
        setAccountId('');
      }
    }
  };

  const handleAccountChange = (nextAccountId: string) => {
    setAccountId(nextAccountId);
    if (nextAccountId) {
      const acc = settings.accounts.find((a) => a.id === nextAccountId);
      if (acc) {
        setPayer(acc.owner);
      }
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (hasLocked) {
      setError('已选记录中包含锁定条目，请先解锁后再合并为合单。');
      return;
    }
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('请填写合单总名称。');
      return;
    }
    if (!date) {
      setError('请选择合单日期。');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('请输入大于 0 的有效合单总金额。');
      return;
    }

    const matchedAccount = accountId
      ? settings.accounts.find((a) => a.id === accountId)
      : undefined;
    const effectiveAccountId =
      matchedAccount && matchedAccount.owner === payer ? matchedAccount.id : undefined;

    setSubmitting(true);
    setError('');
    try {
      await onConfirmMerge(selectedExpenses, {
        date,
        title: cleanTitle,
        amount: Math.round(parsedAmount * 100) / 100,
        payer,
        paymentChannel,
        accountId: effectiveAccountId,
        purchaseSource: purchaseSource.trim() || undefined,
        notes: notes.trim() || undefined,
        splitItems: draft.splitItems,
        lockOnCreate,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '合并合单失败，请重试。');
    } finally {
      setSubmitting(false);
    }
  };

  const sourceSelectOptions =
    purchaseSource && !effectiveSources.includes(purchaseSource)
      ? [purchaseSource, ...effectiveSources]
      : effectiveSources;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-[1px] p-0 sm:p-4"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="merge-expenses-heading"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-xl shadow-xl max-h-[92dvh] overflow-y-auto pb-[env(safe-area-inset-bottom,0px)] sm:pb-0"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 sticky top-0 bg-white dark:bg-slate-900 z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/70 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div className="min-w-0">
              <h2
                id="merge-expenses-heading"
                className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate"
              >
                合并 {selectedExpenses.length} 笔记录为合单
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                已选记录将作为子明细归入新合单，请补充总单信息
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="关闭合并合单弹窗"
            className="p-1.5 -mr-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
          {hasLocked && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300 leading-relaxed"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-medium">
                  已选记录中有 {draft.lockedExpenses.length} 笔处于锁定状态，暂不能合并：
                </div>
                <div className="mt-1 text-amber-700 dark:text-amber-400">
                  {draft.lockedExpenses.map((e) => `「${e.title}」`).join('、')}
                  。请先解锁或取消勾选这些记录。
                </div>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {/* Parent Merged Order Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label
                htmlFor="merge-title"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                合单总名称
              </label>
              <input
                id="merge-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例如：山姆会员店 / 淘宝双11合单"
                className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="merge-date"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                合单日期
              </label>
              <input
                id="merge-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-base sm:text-sm font-mono-num border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="merge-amount"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  合单总金额 (元)
                </label>
                {Math.abs(amountDiff) >= 0.01 && (
                  <button
                    type="button"
                    onClick={() => setAmount(splitSum.toFixed(2))}
                    className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    恢复子明细合计 {formatCurrency(splitSum)}
                  </button>
                )}
              </div>
              <input
                id="merge-amount"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2 text-base sm:text-sm font-mono-num border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="merge-payer"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                付款人
              </label>
              <select
                id="merge-payer"
                value={payer}
                onChange={(e) => handlePayerChange(e.target.value as PayerType)}
                className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="A">{settings.partnerA.name}</option>
                <option value="B">{settings.partnerB.name}</option>
                <option value="shared">共同账户</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="merge-channel"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                支付方式
              </label>
              <select
                id="merge-channel"
                value={paymentChannel}
                onChange={(e) =>
                  setPaymentChannel(e.target.value as PaymentChannel)
                }
                className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {PAYMENT_CHANNELS.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.icon} {ch.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="merge-account"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                付款账户 / 银行卡
              </label>
              <select
                id="merge-account"
                value={accountId}
                onChange={(e) => handleAccountChange(e.target.value)}
                className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="">不指定具体银行卡</option>
                {settings.accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {formatAccountDisplay(acc, settings)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="merge-source"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                购买平台来源（可选）
              </label>
              <select
                id="merge-source"
                value={purchaseSource}
                onChange={(e) => setPurchaseSource(e.target.value)}
                className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="">无来源</option>
                {sourceSelectOptions.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="merge-notes"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                合单备注（可选）
              </label>
              <input
                id="merge-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="补充银行扣款流水备注或满减说明"
                className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Preview of Child Split Items */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                即将归入合单的子明细 ({draft.splitItems.length} 笔)
              </span>
              <span className="font-mono-num text-slate-500 dark:text-slate-400">
                明细小计 {formatCurrency(splitSum)}
              </span>
            </div>
            <div className="max-h-44 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-700/70 px-3.5">
              {draft.splitItems.map((item) => {
                const isGift = isGiftSplitItem(item);
                const meta = resolveExpenseMajorCategoryMeta(
                  {
                    majorCategory: item.majorCategory,
                    majorCategoryId: item.majorCategoryId,
                    majorCategoryLabel: item.majorCategoryLabel,
                  },
                  settings
                );
                return (
                  <div
                    key={item.id}
                    className="py-2 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-800 dark:text-slate-200 break-words flex flex-wrap items-center gap-1">
                        <span className="text-indigo-500 dark:text-indigo-400">
                          ↳
                        </span>
                        {isGift && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            <Gift className="w-2.5 h-2.5" />
                            <span>赠品</span>
                          </span>
                        )}
                        <span>{item.title}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-1.5">
                        <span className={meta.textColor}>
                          {meta.icon} {meta.shortLabel}
                        </span>
                        <span>·</span>
                        <span>{item.subCategory}</span>
                        <span>·</span>
                        <span>来源：{getPurchaseSourceLabel(item.purchaseSource)}</span>
                      </div>
                    </div>
                    <span
                      className={`font-mono-num font-medium shrink-0 ${
                        isGift
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {formatCurrency(item.amount)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={lockOnCreate}
              onChange={(e) => setLockOnCreate(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-indigo-600"
            />
            <span>合并完成后立即以「{actorName}」身份上锁保护</span>
          </label>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            确认后将原子写入 1 笔新合单并移除原有 {selectedExpenses.length}{' '}
            笔独立消费记录；年度与月度图表将继续按各子明细独立归类统计，不会重复计算。
          </p>

          {/* Footer Action Buttons */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg sm:rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting || hasLocked}
              data-testid="confirm-batch-merge-submit"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg sm:rounded-md disabled:opacity-45"
            >
              <Layers className="w-4 h-4" />
              <span>
                {submitting
                  ? '合并保存中...'
                  : `确认合并为合单 (${draft.splitItems.length} 笔明细)`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
