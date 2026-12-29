import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Gift, Layers, Plus, X } from 'lucide-react';
import {
  ACCOUNT_TYPES,
  INCOME_CATEGORIES,
  MAJOR_CATEGORIES,
  PAYMENT_CHANNELS,
  formatAccountDisplay,
  formatCurrency,
  getEffectiveCategories,
  getEffectivePurchaseSources,
  getMergedOrderOriginalAmount,
  getMergedSplitSummary,
  getPayerLabel,
  parsePeriodFilter,
  recalculateMergedOrderTotals,
  resolveExpensePayer,
  resolveStatDimensionMeta,
} from '../utils/finance';
import type {
  AccountType,
  CustomMajorCategory,
  ExpenseRecord,
  HouseholdSettings,
  MajorCategory,
  PartnerId,
  PayerType,
  PaymentAccount,
  PaymentChannel,
  SplitExpenseItem,
} from '../types/ledger';

export type EntryMode = 'expense' | 'income';

interface EntryModalProps {
  open: boolean;
  initialMode?: EntryMode;
  editingExpense?: ExpenseRecord | null;
  splitParentExpense?: ExpenseRecord | null;
  editingSplitItem?: SplitExpenseItem | null;
  activePartner: PartnerId;
  settings: HouseholdSettings;
  defaultMonth?: string;
  onClose: () => void;
  onSaveExpense: (
    payload: {
      date: string;
      title: string;
      majorCategory: MajorCategory;
      majorCategoryId?: string;
      majorCategoryLabel?: string;
      subCategory: string;
      amount: number;
      originalAmount?: number;
      payer: PayerType;
      paymentChannel: PaymentChannel;
      accountId?: string;
      accountLabelSnapshot?: string;
      purchaseSource?: string;
      notes: string;
      isMerged?: boolean;
      splitItems?: SplitExpenseItem[];
      lockByA: boolean;
      lockByB: boolean;
    },
    editingId?: string
  ) => Promise<void>;
  onSaveSplitItem?: (
    parentExpense: ExpenseRecord,
    item: SplitExpenseItem,
    isEdit: boolean
  ) => Promise<void>;
  onSaveIncome: (payload: {
    date: string;
    title: string;
    category: string;
    amount: number;
    recipient: PartnerId | 'shared';
    notes: string;
    lockByA: boolean;
    lockByB: boolean;
  }) => Promise<void>;
  onQuickAddAccount: (payload: Omit<PaymentAccount, 'id'>) => Promise<PaymentAccount>;
}

function getTodayOrMonthDefault(defaultMonth?: string): string {
  const today = new Date().toISOString().slice(0, 10);
  if (!defaultMonth || defaultMonth === 'ALL') return today;
  const parsed = parsePeriodFilter(defaultMonth);
  if (parsed.kind === 'day') return parsed.date;
  if (parsed.kind === 'range') {
    return today >= parsed.start && today <= parsed.end ? today : parsed.end;
  }
  if (parsed.kind === 'month' && !today.startsWith(parsed.month)) {
    return `${parsed.month}-15`;
  }
  return today;
}

export function EntryModal({
  open,
  initialMode = 'expense',
  editingExpense,
  splitParentExpense,
  editingSplitItem,
  activePartner,
  settings,
  defaultMonth,
  onClose,
  onSaveExpense,
  onSaveSplitItem,
  onSaveIncome,
  onQuickAddAccount,
}: EntryModalProps) {
  const effectiveCategories = getEffectiveCategories(settings);
  const effectiveSources = getEffectivePurchaseSources(settings);
  const isSplitMode = Boolean(splitParentExpense);

  const [mode, setMode] = useState<EntryMode>(initialMode);
  const [date, setDate] = useState('');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [majorCategory, setMajorCategory] = useState<MajorCategory>('daily');
  const [majorCategoryId, setMajorCategoryId] = useState<string>('daily');
  const [majorCategoryLabel, setMajorCategoryLabel] = useState<string>('');
  const [subCategory, setSubCategory] = useState(
    MAJOR_CATEGORIES.daily.subCategories[0]
  );
  const [payer, setPayer] = useState<PayerType>('A');
  const [paymentChannel, setPaymentChannel] = useState<PaymentChannel>('wechat');
  const [accountId, setAccountId] = useState<string>('');
  const [purchaseSource, setPurchaseSource] = useState<string>('');
  const [isMerged, setIsMerged] = useState(false);
  const [incomeCategory, setIncomeCategory] = useState(INCOME_CATEGORIES[0]);
  const [recipient, setRecipient] = useState<PartnerId | 'shared'>('shared');
  const [notes, setNotes] = useState('');
  const [lockOnCreate, setLockOnCreate] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [accountUnboundHint, setAccountUnboundHint] = useState('');

  // Inline quick-add account state
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [newAccName, setNewAccName] = useState('');
  const [newAccType, setNewAccType] = useState<AccountType>('credit_card');
  const [newAccOwner, setNewAccOwner] = useState<PayerType>('A');
  const [newAccLast4, setNewAccLast4] = useState('');
  const [addingAccount, setAddingAccount] = useState(false);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    if (!open) return;
    setError('');
    setAccountUnboundHint('');
    setSubmitting(false);
    setShowAddAccount(false);
    setNewAccName('');
    setNewAccLast4('');

    const cats = getEffectiveCategories(settingsRef.current);
    const firstCat = cats[0] || {
      id: 'daily',
      statGroup: 'daily' as MajorCategory,
      icon: MAJOR_CATEGORIES.daily.icon,
      label: MAJOR_CATEGORIES.daily.label,
      shortLabel: MAJOR_CATEGORIES.daily.shortLabel,
      subCategories: MAJOR_CATEGORIES.daily.subCategories,
    };

    if (splitParentExpense) {
      setMode('expense');
      setDate(splitParentExpense.date);
      setIsMerged(false);
      if (editingSplitItem) {
        const matchedCat =
          (editingSplitItem.majorCategoryId
            ? cats.find((c) => c.id === editingSplitItem.majorCategoryId)
            : undefined) || cats.find((c) => c.id === editingSplitItem.majorCategory);
        setTitle(editingSplitItem.title);
        setAmount(String(editingSplitItem.amount));
        setMajorCategory(
          matchedCat
            ? resolveStatDimensionMeta(matchedCat.statGroup, settingsRef.current).role
            : editingSplitItem.majorCategory
        );
        setMajorCategoryId(
          matchedCat?.id ||
            editingSplitItem.majorCategoryId ||
            editingSplitItem.majorCategory
        );
        setMajorCategoryLabel(
          matchedCat?.shortLabel ||
            editingSplitItem.majorCategoryLabel ||
            MAJOR_CATEGORIES[editingSplitItem.majorCategory].shortLabel
        );
        setSubCategory(editingSplitItem.subCategory);
        setPurchaseSource(editingSplitItem.purchaseSource || '');
        setNotes(editingSplitItem.notes || '');
      } else {
        setTitle('');
        setAmount('');
        setMajorCategory(
          resolveStatDimensionMeta(firstCat.statGroup, settingsRef.current).role
        );
        setMajorCategoryId(firstCat.id);
        setMajorCategoryLabel(firstCat.shortLabel);
        setSubCategory(firstCat.subCategories[0] || '其他');
        setPurchaseSource(splitParentExpense.purchaseSource || '');
        setNotes('');
      }
      return;
    }

    if (editingExpense) {
      const matchedCat =
        (editingExpense.majorCategoryId
          ? cats.find((c) => c.id === editingExpense.majorCategoryId)
          : undefined) || cats.find((c) => c.id === editingExpense.majorCategory);
      setMode('expense');
      setDate(editingExpense.date);
      setTitle(editingExpense.title);
      setAmount(
        String(
          editingExpense.isMerged
            ? getMergedOrderOriginalAmount(editingExpense)
            : editingExpense.amount
        )
      );
      setMajorCategory(
        matchedCat
          ? resolveStatDimensionMeta(matchedCat.statGroup, settingsRef.current).role
          : editingExpense.majorCategory
      );
      setMajorCategoryId(
        matchedCat?.id ||
          editingExpense.majorCategoryId ||
          editingExpense.majorCategory
      );
      setMajorCategoryLabel(
        matchedCat?.shortLabel ||
          editingExpense.majorCategoryLabel ||
          MAJOR_CATEGORIES[editingExpense.majorCategory].shortLabel
      );
      setSubCategory(
        editingExpense.subCategory === '合单汇总'
          ? matchedCat?.subCategories[0] || firstCat.subCategories[0] || '其他'
          : editingExpense.subCategory
      );
      setPayer(
        resolveExpensePayer(editingExpense, settingsRef.current.accounts)
      );
      setPaymentChannel(editingExpense.paymentChannel || 'wechat');
      setAccountId(editingExpense.accountId || '');
      setPurchaseSource(editingExpense.purchaseSource || '');
      setIsMerged(Boolean(editingExpense.isMerged));
      setNotes(editingExpense.notes || '');
      setLockOnCreate(false);
    } else {
      setMode(initialMode);
      setDate(getTodayOrMonthDefault(defaultMonth));
      setTitle('');
      setAmount('');
      setMajorCategory(
        resolveStatDimensionMeta(firstCat.statGroup, settingsRef.current).role
      );
      setMajorCategoryId(firstCat.id);
      setMajorCategoryLabel(firstCat.shortLabel);
      setSubCategory(firstCat.subCategories[0] || '其他');
      setPayer(activePartner);
      setPaymentChannel('wechat');
      setAccountId('');
      setPurchaseSource('');
      setIsMerged(false);
      setIncomeCategory(INCOME_CATEGORIES[0]);
      setRecipient(activePartner);
      setNotes('');
      setLockOnCreate(false);
      setNewAccOwner(activePartner);
    }
  }, [
    open,
    editingExpense,
    splitParentExpense,
    editingSplitItem,
    initialMode,
    activePartner,
    defaultMonth,
  ]);

  if (!open) return null;

  // Preserve deleted historical category/subcategory/source when editing legacy records
  const categoryOptions: CustomMajorCategory[] = effectiveCategories.some(
    (c) => c.id === majorCategoryId
  )
    ? effectiveCategories
    : [
        ...effectiveCategories,
        {
          id: majorCategoryId,
          statGroup: majorCategory,
          icon: MAJOR_CATEGORIES[majorCategory].icon,
          label: `${majorCategoryLabel || MAJOR_CATEGORIES[majorCategory].label}（历史分类）`,
          shortLabel: majorCategoryLabel || MAJOR_CATEGORIES[majorCategory].shortLabel,
          subCategories: subCategory ? [subCategory] : ['其他'],
        },
      ];

  const activeCategoryObj =
    categoryOptions.find((c) => c.id === majorCategoryId) || categoryOptions[0];

  const subCategoryOptions = activeCategoryObj.subCategories.includes(subCategory)
    ? activeCategoryObj.subCategories
    : [subCategory, ...activeCategoryObj.subCategories].filter(Boolean);

  const sourceOptions =
    purchaseSource && !effectiveSources.includes(purchaseSource)
      ? [purchaseSource, ...effectiveSources]
      : effectiveSources;

  const splitSummary = splitParentExpense
    ? getMergedSplitSummary({
        amount: splitParentExpense.amount,
        originalAmount: splitParentExpense.originalAmount,
        isMerged: splitParentExpense.isMerged,
        splitItems: editingSplitItem
          ? (splitParentExpense.splitItems || []).filter(
              (s) => s.id !== editingSplitItem.id
            )
          : splitParentExpense.splitItems,
      })
    : null;

  const handleMajorChange = (nextCatId: string) => {
    const matched =
      categoryOptions.find((c) => c.id === nextCatId) || categoryOptions[0];
    setMajorCategoryId(matched.id);
    setMajorCategory(resolveStatDimensionMeta(matched.statGroup, settings).role);
    setMajorCategoryLabel(matched.shortLabel);
    setSubCategory(matched.subCategories[0] || '其他');
  };

  const handlePayerChange = (nextPayer: PayerType) => {
    setPayer(nextPayer);
    if (accountId) {
      const currentAcc = settings.accounts.find((a) => a.id === accountId);
      if (currentAcc && currentAcc.owner !== nextPayer) {
        setAccountId('');
        setAccountUnboundHint(
          `已自动解除原「${formatAccountDisplay(currentAcc, settings)}」绑定；如需指定${getPayerLabel(nextPayer, settings)}的银行卡，可在下方重新选择。`
        );
        return;
      }
    }
    setAccountUnboundHint('');
  };

  const handleAccountSelect = (nextAccountId: string) => {
    setAccountUnboundHint('');
    setAccountId(nextAccountId);
    if (nextAccountId) {
      const acc = settings.accounts.find((a) => a.id === nextAccountId);
      if (acc) {
        setPayer(acc.owner);
      }
    }
  };

  const handleCreateQuickAccount = async () => {
    setError('');
    if (!newAccName.trim()) {
      setError('请填写要添加的账户或银行卡名称（如：中国银行信用卡）。');
      return;
    }
    setAddingAccount(true);
    try {
      const created = await onQuickAddAccount({
        name: newAccName.trim(),
        accountType: newAccType,
        owner: newAccOwner,
        lastFour: newAccLast4.trim() ? newAccLast4.trim().slice(-4) : undefined,
      });
      setAccountId(created.id);
      setPayer(created.owner);
      setShowAddAccount(false);
      setNewAccName('');
      setNewAccLast4('');
    } catch (err) {
      setError(err instanceof Error ? err.message : '添加账户失败');
    } finally {
      setAddingAccount(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmedAmount = amount.trim();
    const numAmount = Number(trimmedAmount);
    if (!isSplitMode && !date) {
      setError('请选择消费或收入日期。');
      return;
    }
    if (!title.trim()) {
      setError(isSplitMode ? '请填写分单商品或店铺消费名称。' : '请填写项目名称。');
      return;
    }
    if (isSplitMode) {
      if (trimmedAmount === '' || !Number.isFinite(numAmount) || numAmount < 0) {
        setError('请输入大于或等于 0 的有效金额（赠品可填 0）。');
        return;
      }
    } else if (trimmedAmount === '' || !Number.isFinite(numAmount) || numAmount <= 0) {
      setError('请输入大于 0 的有效金额。');
      return;
    }

    setSubmitting(true);
    try {
      if (splitParentExpense && onSaveSplitItem) {
        const itemId =
          editingSplitItem?.id ||
          `sp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        await onSaveSplitItem(
          splitParentExpense,
          {
            id: itemId,
            title: title.trim(),
            majorCategory,
            majorCategoryId,
            majorCategoryLabel: majorCategoryLabel || activeCategoryObj.shortLabel,
            subCategory,
            amount: Math.round((numAmount + Number.EPSILON) * 100) / 100,
            purchaseSource: purchaseSource.trim(),
            notes: notes.trim(),
            ...(editingSplitItem?.isRefunded
              ? {
                  isRefunded: true,
                  refundAmount: editingSplitItem.refundAmount ?? editingSplitItem.amount,
                }
              : {}),
          },
          Boolean(editingSplitItem)
        );
        onClose();
        return;
      }

      if (mode === 'expense') {
        const rawMatchedAccount = accountId
          ? settings.accounts.find((a) => a.id === accountId)
          : undefined;
        // Guarantee payer choice is never silently overridden by a bank card belonging to a different owner
        const effectiveAccount =
          rawMatchedAccount && rawMatchedAccount.owner === payer
            ? rawMatchedAccount
            : undefined;
        const effectiveAccountId = effectiveAccount ? effectiveAccount.id : '';
        const nextSplitItems = isMerged ? editingExpense?.splitItems || [] : [];
        const recalculated =
          isMerged && editingExpense
            ? recalculateMergedOrderTotals(editingExpense, nextSplitItems, numAmount)
            : { amount: numAmount, originalAmount: undefined };
        await onSaveExpense(
          {
            date,
            title: title.trim(),
            majorCategory: isMerged ? 'daily' : majorCategory,
            majorCategoryId: isMerged ? 'daily' : majorCategoryId,
            majorCategoryLabel: isMerged
              ? '合单'
              : majorCategoryLabel || activeCategoryObj.shortLabel,
            subCategory: isMerged ? '合单汇总' : subCategory,
            amount: recalculated.amount,
            originalAmount: recalculated.originalAmount,
            payer,
            paymentChannel,
            accountId: effectiveAccountId,
            accountLabelSnapshot: effectiveAccount
              ? formatAccountDisplay(effectiveAccount, settings)
              : '',
            purchaseSource: purchaseSource.trim(),
            notes: notes.trim(),
            isMerged,
            splitItems: nextSplitItems,
            lockByA: editingExpense
              ? editingExpense.lockByA
              : lockOnCreate && activePartner === 'A',
            lockByB: editingExpense
              ? editingExpense.lockByB
              : lockOnCreate && activePartner === 'B',
          },
          editingExpense?.id
        );
      } else {
        await onSaveIncome({
          date,
          title: title.trim(),
          category: incomeCategory,
          amount: numAmount,
          recipient,
          notes: notes.trim(),
          lockByA: lockOnCreate && activePartner === 'A',
          lockByB: lockOnCreate && activePartner === 'B',
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败，请重试。');
    } finally {
      setSubmitting(false);
    }
  };

  const currentActorName =
    activePartner === 'A' ? settings.partnerA.name : settings.partnerB.name;

  const modalTitle = isSplitMode
    ? editingSplitItem
      ? '编辑合单消费明细'
      : '添加合单消费明细'
    : editingExpense
      ? '编辑消费记录'
      : '新增收支记录';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 dark:bg-black/65 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="entry-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-700 rounded-t-2xl sm:rounded-xl shadow-xl w-full max-w-lg max-h-[92dvh] overflow-y-auto pb-[env(safe-area-inset-bottom,0px)] sm:pb-0">
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 sticky top-0 bg-white dark:bg-slate-900 z-10">
          <h2
            id="entry-modal-title"
            className="text-base font-semibold text-slate-900 dark:text-slate-100"
          >
            {modalTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="p-2 -mr-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
          {/* Context Banner when adding/editing a split item under a merged order */}
          {splitParentExpense && splitSummary && (() => {
            const trimmedVal = amount.trim();
            const parsedVal = Number(trimmedVal);
            const hasValidDraft =
              trimmedVal !== '' && Number.isFinite(parsedVal) && parsedVal >= 0;
            const projectedSum =
              Math.round(
                (splitSummary.splitSum + (hasValidDraft ? parsedVal : 0) + Number.EPSILON) *
                  100
              ) / 100;
            const parentOriginalTotal = getMergedOrderOriginalAmount(splitParentExpense);
            const projectedRemaining =
              Math.round(
                (parentOriginalTotal - projectedSum + Number.EPSILON) * 100
              ) / 100;
            const projectedBalanced = Math.abs(projectedRemaining) < 0.01;

            return (
              <div className="p-3.5 bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/70 rounded-md space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-900 dark:text-indigo-200 truncate">
                    <Layers className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">所属合单：{splitParentExpense.title}</span>
                  </span>
                  <span className="font-mono-num text-indigo-700 dark:text-indigo-300 shrink-0">
                    {splitParentExpense.date}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
                  <span>
                    {splitSummary.refundCount > 0 ? '原合单总额 ' : '合单总额 '}
                    <strong className="font-mono-num text-slate-900 dark:text-slate-100">
                      {formatCurrency(parentOriginalTotal)}
                    </strong>
                    {' · '}已有 {splitSummary.splitCount} 笔（
                    <span className="font-mono-num">
                      {formatCurrency(splitSummary.splitSum)}
                    </span>
                    ）
                  </span>
                  {splitSummary.remaining > 0 && (
                    <button
                      type="button"
                      onClick={() => setAmount(String(splitSummary.remaining))}
                      className="px-2 py-1 text-[11px] font-medium text-indigo-700 dark:text-indigo-200 bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700 rounded hover:bg-indigo-50 dark:hover:bg-slate-700"
                    >
                      填入剩余 {formatCurrency(splitSummary.remaining)}
                    </button>
                  )}
                </div>
                {hasValidDraft && (
                  <div
                    data-testid="split-price-consistency-preview"
                    className={`flex items-center gap-1.5 pt-1 border-t border-indigo-200/70 dark:border-indigo-800/60 font-medium ${
                      projectedBalanced
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {projectedBalanced ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          保存后明细小计{' '}
                          <span className="font-mono-num">
                            {formatCurrency(projectedSum)}
                          </span>
                          ，与合单总额完全一致
                        </span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          保存后明细小计{' '}
                          <span className="font-mono-num">
                            {formatCurrency(projectedSum)}
                          </span>
                          ，
                          {projectedRemaining > 0
                            ? `仍有未分配 ${formatCurrency(projectedRemaining)}`
                            : `超出合单总额 ${formatCurrency(Math.abs(projectedRemaining))}`}
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Switch between Expense and Income when creating */}
          {!editingExpense && !isSplitMode && (
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
              <button
                type="button"
                onClick={() => setMode('expense')}
                className={`py-2 text-sm font-medium rounded transition-colors ${
                  mode === 'expense'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                支出消费
              </button>
              <button
                type="button"
                onClick={() => setMode('income')}
                className={`py-2 text-sm font-medium rounded transition-colors ${
                  mode === 'income'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                家庭收入
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="px-3 py-2.5 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 rounded-md"
            >
              {error}
            </div>
          )}

          {isSplitMode ? (() => {
            const isGiftDraft =
              amount.trim() !== '' &&
              Number.isFinite(Number(amount)) &&
              Math.abs(Number(amount)) < 0.005;
            return (
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="entry-amount"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    本条明细金额 (元，赠品可填 0)
                  </label>
                  <button
                    type="button"
                    data-testid="set-split-gift-btn"
                    onClick={() => setAmount('0')}
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border transition-colors ${
                      isGiftDraft
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-300 dark:hover:border-emerald-700 hover:text-emerald-700 dark:hover:text-emerald-300'
                    }`}
                  >
                    <Gift className="w-3 h-3" />
                    <span>{isGiftDraft ? '已设为赠品 (¥0)' : '设为赠品 (¥0)'}</span>
                  </button>
                </div>
                <input
                  id="entry-amount"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0.00（赠品直接输入 0）"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                  className="w-full px-3 py-2.5 text-base sm:text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-slate-400/20 font-mono-num"
                />
                {isGiftDraft && (
                  <p className="mt-1.5 text-[11px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                    <Gift className="w-3 h-3 shrink-0" />
                    <span>
                      本条将标记为「赠品」记入合单明细，价格 ¥0.00，不影响合单实付总额与消费统计。
                    </span>
                  </p>
                )}
              </div>
            );
          })() : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="entry-date"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  日期
                </label>
                <input
                  id="entry-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-slate-400/20 font-mono-num"
                />
              </div>

              <div>
                <label
                  htmlFor="entry-amount"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  金额 (元)
                </label>
                <input
                  id="entry-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-slate-400/20 font-mono-num"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="entry-title"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              {isSplitMode
                ? '分单商品 / 店铺消费说明'
                : mode === 'expense'
                  ? '消费内容 / 商品说明'
                  : '收入来源 / 说明'}
            </label>
            <input
              id="entry-title"
              type="text"
              placeholder={
                isSplitMode
                  ? '例如：韩国不粘锅HAPPY CALL、陈可乐中式平底锅'
                  : mode === 'expense'
                    ? isMerged
                      ? '例如：王伟东 网上消费、淘宝双十一合单'
                      : '例如：山姆买菜、11月房租、乳胶床垫'
                    : '例如：11月工资家用转入、公积金提取'
              }
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-slate-400/20"
            />
          </div>

          {mode === 'expense' ? (
            <>
              {/* Toggle Merged Mode when not in split-item sub-modal */}
              {!isSplitMode && (
                <label className="flex items-start gap-2.5 p-3 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isMerged}
                    onChange={(e) => setIsMerged(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-slate-900 dark:bg-slate-700"
                  />
                  <div className="text-xs leading-relaxed">
                    <div className="font-medium text-slate-800 dark:text-slate-200">
                      📦 {editingExpense ? '作为合单记录管理（转为合单拆分）' : '作为合单记录（淘宝/银行卡多笔合并扣款）'}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                      合单主记录不显示单一分类，保存后可在列表点击展开并添加不同店铺/分类的细分明细，统计与导出图表将按明细拆分计算。
                    </div>
                  </div>
                </label>
              )}

              {/* Category selectors: shown for split sub-items and normal single expenses, hidden for merged parent */}
              {(isSplitMode || !isMerged) && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="entry-major-cat"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                      >
                        支出大类（分离统计维度）
                      </label>
                      <select
                        id="entry-major-cat"
                        value={majorCategoryId}
                        onChange={(e) => handleMajorChange(e.target.value)}
                        className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-slate-400/20"
                      >
                        {categoryOptions.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.icon} {cat.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="entry-sub-cat"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                      >
                        细分分类
                      </label>
                      <select
                        id="entry-sub-cat"
                        value={subCategory}
                        onChange={(e) => setSubCategory(e.target.value)}
                        className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-slate-400/20"
                      >
                        {subCategoryOptions.map((sub) => (
                          <option key={sub} value={sub}>
                            {sub}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {majorCategory === 'durable' && (
                    <div className="px-3 py-2 text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 rounded-md">
                      该笔记录将按「{resolveStatDimensionMeta(activeCategoryObj.statGroup, settings).shortLabel}」独立剥离统计，不会计入月度日常维持成本与生活费预算，避免拉高日常均摊数据。
                    </div>
                  )}
                </>
              )}

              {/* Payer, Payment Channel & Bank Card: shown ONLY on parent/normal records (inherited on split items) */}
              {!isSplitMode && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="entry-payer"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                      >
                        付款人（由谁支付）
                      </label>
                      <select
                        id="entry-payer"
                        value={payer}
                        onChange={(e) =>
                          handlePayerChange(e.target.value as PayerType)
                        }
                        className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-slate-400/20"
                      >
                        <option value="A">{settings.partnerA.name}</option>
                        <option value="B">{settings.partnerB.name}</option>
                        <option value="shared">共同账户</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="entry-channel"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                      >
                        支付方式（微信 / 支付宝等）
                      </label>
                      <select
                        id="entry-channel"
                        value={paymentChannel}
                        onChange={(e) =>
                          setPaymentChannel(e.target.value as PaymentChannel)
                        }
                        className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-slate-400/20"
                      >
                        {PAYMENT_CHANNELS.map((ch) => (
                          <option key={ch.id} value={ch.id}>
                            {ch.icon} {ch.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Payment Account / Bank Card Selector + Quick Add */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="entry-account"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        付款账户 / 银行卡
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowAddAccount((prev) => !prev)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{showAddAccount ? '收起添加' : '添加账户'}</span>
                      </button>
                    </div>

                    <select
                      id="entry-account"
                      value={accountId}
                      onChange={(e) => handleAccountSelect(e.target.value)}
                      className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-slate-400/20"
                    >
                      <option value="">不指定具体银行卡（如零钱/余额/现金直付）</option>
                      {settings.accounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {formatAccountDisplay(acc, settings)}
                        </option>
                      ))}
                    </select>

                    {accountUnboundHint && (
                      <div
                        data-testid="payer-account-unbound-hint"
                        className="text-[11px] leading-relaxed text-blue-700 dark:text-blue-300 bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/70 rounded-md px-3 py-2"
                      >
                        {accountUnboundHint}
                      </div>
                    )}

                    {showAddAccount && (
                      <div className="p-3.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-md space-y-3">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="text-slate-500 dark:text-slate-400">常用推荐：</span>
                          <button
                            type="button"
                            onClick={() => {
                              setNewAccName('中国银行信用卡');
                              setNewAccType('credit_card');
                            }}
                            className="px-2 py-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded hover:border-slate-400 dark:text-slate-200"
                          >
                            中国银行信用卡
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setNewAccName('中信储蓄卡');
                              setNewAccType('debit_card');
                            }}
                            className="px-2 py-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded hover:border-slate-400 dark:text-slate-200"
                          >
                            中信储蓄卡
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setNewAccName('共同生活储蓄卡');
                              setNewAccType('debit_card');
                              setNewAccOwner('shared');
                            }}
                            className="px-2 py-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded hover:border-slate-400 dark:text-slate-200"
                          >
                            共同生活储蓄卡
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label
                              htmlFor="quick-acc-name"
                              className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                            >
                              账户名称
                            </label>
                            <input
                              id="quick-acc-name"
                              type="text"
                              value={newAccName}
                              onChange={(e) => setNewAccName(e.target.value)}
                              placeholder="如：中国银行信用卡"
                              className="w-full px-2.5 py-1.5 text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md dark:text-slate-100"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="quick-acc-owner"
                              className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                            >
                              这个账户是谁的
                            </label>
                            <select
                              id="quick-acc-owner"
                              value={newAccOwner}
                              onChange={(e) => setNewAccOwner(e.target.value as PayerType)}
                              className="w-full px-2.5 py-1.5 text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md dark:text-slate-100"
                            >
                              <option value="A">{settings.partnerA.name}</option>
                              <option value="B">{settings.partnerB.name}</option>
                              <option value="shared">共同账户</option>
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor="quick-acc-type"
                              className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                            >
                              账户类型
                            </label>
                            <select
                              id="quick-acc-type"
                              value={newAccType}
                              onChange={(e) =>
                                setNewAccType(e.target.value as AccountType)
                              }
                              className="w-full px-2.5 py-1.5 text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md dark:text-slate-100"
                            >
                              {ACCOUNT_TYPES.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.icon} {t.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor="quick-acc-last4"
                              className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                            >
                              尾号（可选）
                            </label>
                            <input
                              id="quick-acc-last4"
                              type="text"
                              maxLength={4}
                              value={newAccLast4}
                              onChange={(e) =>
                                setNewAccLast4(e.target.value.replace(/\D/g, '').slice(0, 4))
                              }
                              placeholder="如 8821"
                              className="w-full px-2.5 py-1.5 text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md font-mono-num dark:text-slate-100"
                            />
                          </div>
                        </div>

                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={addingAccount}
                            onClick={handleCreateQuickAccount}
                            className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50"
                          >
                            {addingAccount ? '保存中...' : '保存并选用该账户'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* Optional Purchase Platform Source */}
              <div>
                <div className="flex items-center justify-between mb-1.5 gap-2">
                  <label
                    htmlFor="entry-purchase-source"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    购买平台来源（可选）
                  </label>
                  <span className="text-[11px] text-slate-400 dark:text-slate-500">
                    非必选 · 选回「无来源」即可清除
                  </span>
                </div>
                <select
                  id="entry-purchase-source"
                  value={purchaseSource}
                  onChange={(e) => setPurchaseSource(e.target.value)}
                  className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-slate-400/20"
                >
                  <option value="">无来源</option>
                  {sourceOptions.map((src) => (
                    <option key={src} value={src}>
                      {src}
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="income-category"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  收入类型
                </label>
                <select
                  id="income-category"
                  value={incomeCategory}
                  onChange={(e) => setIncomeCategory(e.target.value)}
                  className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  {INCOME_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="income-recipient"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  归属人 / 账户
                </label>
                <select
                  id="income-recipient"
                  value={recipient}
                  onChange={(e) =>
                    setRecipient(e.target.value as PartnerId | 'shared')
                  }
                  className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value="A">{settings.partnerA.name}</option>
                  <option value="B">{settings.partnerB.name}</option>
                  <option value="shared">共同账户</option>
                </select>
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="entry-notes"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              备注（可选）
            </label>
            <input
              id="entry-notes"
              type="text"
              placeholder="补充购买品牌、发票或抄表读数等信息"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-base sm:text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-slate-400/20"
            />
          </div>

          {!editingExpense && !isSplitMode && (
            <label className="flex items-center gap-2.5 pt-1 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={lockOnCreate}
                onChange={(e) => setLockOnCreate(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-slate-900 focus:ring-slate-900"
              />
              <span>
                保存后立即以「{currentActorName}」身份上锁（防止误删，等待另一半确认共锁）
              </span>
            </label>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg sm:rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm font-medium text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg sm:rounded-md hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50 whitespace-nowrap"
            >
              {submitting
                ? '保存中...'
                : editingExpense || editingSplitItem
                  ? '保存修改'
                  : isSplitMode
                    ? '添加分单明细'
                    : '确认记账'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
