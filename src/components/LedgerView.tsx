import { Fragment, useEffect, useMemo, useState, type MouseEvent } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Gift,
  Layers,
  Lock,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  PAYMENT_CHANNELS,
  calculateSelectedTotal,
  canDeleteRecord,
  filterLedgerExpenses,
  filterLedgerIncomes,
  formatAccountDisplay,
  formatCurrency,
  getChannelMeta,
  getEffectiveCategories,
  getEffectivePurchaseSources,
  getLockStatus,
  getMergedSplitSummary,
  getPayerLabel,
  getPurchaseSourceLabel,
  isGiftSplitItem,
  isRefundedSplitItem,
  matchesMultiSource,
  matchesSplitItemFilters,
  parseSearchTerms,
  resolveExpenseAccountLabel,
  resolveExpenseMajorCategoryMeta,
  resolveExpensePayer,
} from '../utils/finance';
import {
  ConfirmDeleteModal,
  type DeleteConfirmTarget,
} from './ConfirmDeleteModal';
import {
  MergeExpensesModal,
  type BatchMergeSubmitPayload,
} from './MergeExpensesModal';
import {
  MultiSelectFilter,
  type MultiSelectOption,
} from './MultiSelectFilter';
import {
  SplitRefundModal,
  type ApplySplitRefundsPayload,
} from './SplitRefundModal';
import type {
  ExpenseRecord,
  HouseholdSettings,
  IncomeRecord,
  LockStatus,
  PartnerId,
  PayerType,
  PaymentChannel,
  SplitExpenseItem,
} from '../types/ledger';

function shouldIgnoreRowSelectionClick(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest('button, a, input, select, textarea, label')
  );
}

export interface LedgerFilterPreset {
  token: number;
  majorIds: string[];
  label?: string;
}

interface LedgerViewProps {
  expenses: ExpenseRecord[];
  incomes: IncomeRecord[];
  settings: HouseholdSettings;
  selectedMonth: string;
  activePartner: PartnerId;
  initialFilterPreset?: LedgerFilterPreset | null;
  onConsumeFilterPreset?: () => void;
  onAddExpense: () => void;
  onAddIncome: () => void;
  onEditExpense: (expense: ExpenseRecord) => void;
  onDeleteExpense: (expense: ExpenseRecord) => void;
  onDeleteIncome: (income: IncomeRecord) => void;
  onToggleExpenseLock: (id: string, action: 'lock' | 'unlock') => void;
  onToggleIncomeLock: (id: string, action: 'lock' | 'unlock') => void;
  onOpenDualUnlockExpense: (expense: ExpenseRecord) => void;
  onOpenDualUnlockIncome: (income: IncomeRecord) => void;
  onBulkLockMonth: (ids: string[]) => void;
  onConvertToMerged: (expense: ExpenseRecord) => void;
  onBatchMergeExpenses: (
    sourceExpenses: ExpenseRecord[],
    payload: BatchMergeSubmitPayload
  ) => Promise<ExpenseRecord | void>;
  onAddSplitItem: (parentExpense: ExpenseRecord) => void;
  onEditSplitItem: (parentExpense: ExpenseRecord, item: SplitExpenseItem) => void;
  onDeleteSplitItem: (parentExpense: ExpenseRecord, itemId: string) => void;
  onApplySplitRefunds: (
    parentExpense: ExpenseRecord,
    payload: ApplySplitRefundsPayload
  ) => Promise<void> | void;
}

export function LedgerView({
  expenses,
  incomes,
  settings,
  selectedMonth,
  activePartner,
  initialFilterPreset,
  onConsumeFilterPreset,
  onAddExpense,
  onAddIncome,
  onEditExpense,
  onDeleteExpense,
  onDeleteIncome,
  onToggleExpenseLock,
  onToggleIncomeLock,
  onOpenDualUnlockExpense,
  onOpenDualUnlockIncome,
  onBulkLockMonth,
  onConvertToMerged,
  onBatchMergeExpenses,
  onAddSplitItem,
  onEditSplitItem,
  onDeleteSplitItem,
  onApplySplitRefunds,
}: LedgerViewProps) {
  const [ledgerTab, setLedgerTab] = useState<'expenses' | 'incomes'>('expenses');
  const [searchQuery, setSearchQuery] = useState('');
  const [majorFilter, setMajorFilter] = useState<string[]>(
    () => initialFilterPreset?.majorIds ?? []
  );
  const [subFilter, setSubFilter] = useState<string[]>([]);
  const [sourceFilter, setSourceFilter] = useState<string[]>([]);
  const [lockFilter, setLockFilter] = useState<LockStatus[]>([]);
  const [payerFilter, setPayerFilter] = useState<PayerType[]>([]);
  const [channelFilter, setChannelFilter] = useState<PaymentChannel[]>([]);
  const [accountFilter, setAccountFilter] = useState<string[]>([]);
  const [expandedMergedIds, setExpandedMergedIds] = useState<Record<string, boolean>>({});
  const [selectedExpenseIds, setSelectedExpenseIds] = useState<Record<string, boolean>>({});
  const [selectedIncomeIds, setSelectedIncomeIds] = useState<Record<string, boolean>>({});
  const [mergeModalOpen, setMergeModalOpen] = useState(false);
  const [refundTargetExpense, setRefundTargetExpense] =
    useState<ExpenseRecord | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    target: DeleteConfirmTarget;
    execute: () => Promise<void> | void;
  } | null>(null);

  useEffect(() => {
    if (!initialFilterPreset) return;
    setLedgerTab('expenses');
    setMajorFilter(initialFilterPreset.majorIds);
    setSubFilter([]);
    setSourceFilter([]);
    setLockFilter([]);
    setPayerFilter([]);
    setChannelFilter([]);
    setAccountFilter([]);
    setSearchQuery('');
    setExpandedMergedIds({});
    setSelectedExpenseIds({});
    onConsumeFilterPreset?.();
  }, [initialFilterPreset, onConsumeFilterPreset]);

  const effectiveCategories = useMemo(
    () => getEffectiveCategories(settings),
    [settings]
  );
  const effectiveSources = useMemo(
    () => getEffectivePurchaseSources(settings),
    [settings]
  );

  const majorOptions = useMemo<MultiSelectOption[]>(
    () =>
      effectiveCategories.map((cat) => ({
        value: cat.id,
        label: `${cat.icon} ${cat.shortLabel}`,
      })),
    [effectiveCategories]
  );

  const subCategoryOptions = useMemo<MultiSelectOption[]>(() => {
    const targetCats =
      majorFilter.length === 0
        ? effectiveCategories
        : effectiveCategories.filter((cat) => majorFilter.includes(cat.id));
    const seen = new Set<string>();
    const list: MultiSelectOption[] = [];
    for (const cat of targetCats) {
      for (const s of cat.subCategories) {
        if (!seen.has(s)) {
          seen.add(s);
          list.push({
            value: s,
            label: s,
            hint: targetCats.length > 1 ? cat.shortLabel : undefined,
          });
        }
      }
    }
    return list;
  }, [effectiveCategories, majorFilter]);

  const sourceOptions = useMemo<MultiSelectOption[]>(
    () => [
      { value: 'NONE', label: '无来源' },
      ...effectiveSources.map((src) => ({ value: src, label: src })),
    ],
    [effectiveSources]
  );

  const payerOptions = useMemo<MultiSelectOption[]>(
    () => [
      { value: 'A', label: settings.partnerA.name },
      { value: 'B', label: settings.partnerB.name },
      { value: 'shared', label: '共同账户' },
    ],
    [settings.partnerA.name, settings.partnerB.name]
  );

  const channelOptions = useMemo<MultiSelectOption[]>(
    () =>
      PAYMENT_CHANNELS.map((ch) => ({
        value: ch.id,
        label: `${ch.icon} ${ch.label}`,
      })),
    []
  );

  const accountOptions = useMemo<MultiSelectOption[]>(
    () =>
      settings.accounts.map((acc) => ({
        value: acc.id,
        label: formatAccountDisplay(acc, settings),
      })),
    [settings]
  );

  const lockOptions = useMemo<MultiSelectOption[]>(
    () => [
      { value: 'unlocked', label: '未锁定（可自由删改）' },
      { value: 'locked_A', label: `${settings.partnerA.name} 单方锁定` },
      { value: 'locked_B', label: `${settings.partnerB.name} 单方锁定` },
      { value: 'dual_locked', label: '双方已锁定（禁删）' },
    ],
    [settings.partnerA.name, settings.partnerB.name]
  );

  const handleMajorFilterChange = (nextMajorIds: string[]) => {
    setMajorFilter(nextMajorIds);
    if (nextMajorIds.length > 0 && subFilter.length > 0) {
      const allowedSubs = new Set<string>();
      for (const cat of effectiveCategories) {
        if (nextMajorIds.includes(cat.id)) {
          for (const s of cat.subCategories) allowedSubs.add(s);
        }
      }
      const pruned = subFilter.filter((s) => allowedSubs.has(s));
      if (pruned.length !== subFilter.length) {
        setSubFilter(pruned);
      }
    }
  };

  const searchTerms = useMemo(
    () => parseSearchTerms(searchQuery),
    [searchQuery]
  );

  const hasDetailFilter =
    majorFilter.length > 0 ||
    subFilter.length > 0 ||
    sourceFilter.length > 0 ||
    searchTerms.length > 0;

  const filterCriteria = useMemo(
    () => ({
      selectedMonth,
      searchTerms,
      majorIds: majorFilter,
      subCategories: subFilter,
      sources: sourceFilter,
      payers: payerFilter,
      channels: channelFilter,
      accountIds: accountFilter,
      lockStatuses: lockFilter,
    }),
    [
      selectedMonth,
      searchTerms,
      majorFilter,
      subFilter,
      sourceFilter,
      payerFilter,
      channelFilter,
      accountFilter,
      lockFilter,
    ]
  );

  const splitItemMatchesFilter = (item: SplitExpenseItem, parent?: ExpenseRecord): boolean => {
    const parentSourceHit = parent
      ? matchesMultiSource(parent.purchaseSource, sourceFilter)
      : false;
    return matchesSplitItemFilters(item, filterCriteria, settings, {
      ignoreSourceCheck: sourceFilter.length > 0 && parentSourceHit,
    });
  };

  const filteredExpenses = useMemo(
    () => filterLedgerExpenses(expenses, filterCriteria, settings),
    [expenses, filterCriteria, settings]
  );

  const filteredIncomes = useMemo(
    () => filterLedgerIncomes(incomes, filterCriteria, settings),
    [incomes, filterCriteria, settings]
  );

  const unlockableByActorIds = useMemo(() => {
    return filteredExpenses
      .filter((e) => (activePartner === 'A' ? !e.lockByA : !e.lockByB))
      .map((e) => e.id);
  }, [filteredExpenses, activePartner]);

  const filteredExpenseSum = filteredExpenses.reduce(
    (sum, item) => sum + item.amount,
    0
  );
  const filteredIncomeSum = filteredIncomes.reduce(
    (sum, item) => sum + item.amount,
    0
  );

  const selectedStats = useMemo(
    () =>
      ledgerTab === 'expenses'
        ? calculateSelectedTotal(filteredExpenses, selectedExpenseIds)
        : calculateSelectedTotal(filteredIncomes, selectedIncomeIds),
    [
      ledgerTab,
      filteredExpenses,
      filteredIncomes,
      selectedExpenseIds,
      selectedIncomeIds,
    ]
  );

  const currentFilteredCount =
    ledgerTab === 'expenses' ? filteredExpenses.length : filteredIncomes.length;
  const allVisibleSelected =
    currentFilteredCount > 0 && selectedStats.count === currentFilteredCount;

  const toggleSelectExpense = (id: string) => {
    setSelectedExpenseIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleSelectIncome = (id: string) => {
    setSelectedIncomeIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleRowClickExpense = (e: MouseEvent, id: string) => {
    if (shouldIgnoreRowSelectionClick(e.target)) return;
    toggleSelectExpense(id);
  };

  const handleRowClickIncome = (e: MouseEvent, id: string) => {
    if (shouldIgnoreRowSelectionClick(e.target)) return;
    toggleSelectIncome(id);
  };

  const handleToggleSelectAllVisible = () => {
    if (ledgerTab === 'expenses') {
      setSelectedExpenseIds((prev) => {
        const next = { ...prev };
        for (const item of filteredExpenses) {
          next[item.id] = !allVisibleSelected;
        }
        return next;
      });
    } else {
      setSelectedIncomeIds((prev) => {
        const next = { ...prev };
        for (const item of filteredIncomes) {
          next[item.id] = !allVisibleSelected;
        }
        return next;
      });
    }
  };

  const clearCurrentSelection = () => {
    if (ledgerTab === 'expenses') {
      setSelectedExpenseIds({});
    } else {
      setSelectedIncomeIds({});
    }
  };

  const requestDeleteExpense = (exp: ExpenseRecord) => {
    const meta = resolveExpenseMajorCategoryMeta(exp, settings);
    const splitCount = exp.isMerged ? exp.splitItems?.length || 0 : 0;
    setPendingDelete({
      target: {
        kind: 'expense',
        title: exp.title,
        amount: exp.amount,
        date: exp.date,
        subtitle: exp.isMerged
          ? `合单（含 ${splitCount} 笔拆分明细）`
          : `${meta.shortLabel} · ${exp.subCategory}`,
        extraWarning:
          splitCount > 0
            ? `该记录为合单，确认删除后其包含的 ${splitCount} 笔分单明细也将一并删除。`
            : undefined,
      },
      execute: async () => {
        await onDeleteExpense(exp);
        setSelectedExpenseIds((prev) => {
          if (!prev[exp.id]) return prev;
          const next = { ...prev };
          delete next[exp.id];
          return next;
        });
      },
    });
  };

  const requestDeleteIncome = (inc: IncomeRecord) => {
    setPendingDelete({
      target: {
        kind: 'income',
        title: inc.title,
        amount: inc.amount,
        date: inc.date,
        subtitle: inc.category,
      },
      execute: async () => {
        await onDeleteIncome(inc);
        setSelectedIncomeIds((prev) => {
          if (!prev[inc.id]) return prev;
          const next = { ...prev };
          delete next[inc.id];
          return next;
        });
      },
    });
  };

  const requestDeleteSplitItem = (
    parentExp: ExpenseRecord,
    item: SplitExpenseItem
  ) => {
    const itemMeta = resolveExpenseMajorCategoryMeta(
      {
        majorCategory: item.majorCategory,
        majorCategoryId: item.majorCategoryId,
        majorCategoryLabel: item.majorCategoryLabel,
      },
      settings
    );
    setPendingDelete({
      target: {
        kind: 'split',
        title: item.title,
        amount: item.amount,
        date: parentExp.date,
        subtitle: `所属合单：${parentExp.title} · ${itemMeta.shortLabel} · ${item.subCategory}`,
      },
      execute: async () => {
        await onDeleteSplitItem(parentExp, item.id);
      },
    });
  };

  const actorName =
    activePartner === 'A' ? settings.partnerA.name : settings.partnerB.name;

  const isRowExpanded = (exp: ExpenseRecord): boolean => {
    if (!exp.isMerged) return false;
    if (expandedMergedIds[exp.id] !== undefined) {
      return expandedMergedIds[exp.id];
    }
    if (hasDetailFilter && Array.isArray(exp.splitItems)) {
      return exp.splitItems.some((item) => splitItemMatchesFilter(item, exp));
    }
    return false;
  };

  const toggleMergedExpanded = (id: string) => {
    const targetExp = expenses.find((e) => e.id === id);
    const currentlyExpanded = targetExp
      ? isRowExpanded(targetExp)
      : Boolean(expandedMergedIds[id]);
    setExpandedMergedIds((prev) => ({
      ...prev,
      [id]: !currentlyExpanded,
    }));
  };

  const selectedVisibleExpenses = useMemo(
    () => filteredExpenses.filter((e) => selectedExpenseIds[e.id]),
    [filteredExpenses, selectedExpenseIds]
  );

  const filteredMergedExpenses = useMemo(
    () => filteredExpenses.filter((e) => e.isMerged),
    [filteredExpenses]
  );
  const selectedMergedExpenses = useMemo(
    () => filteredMergedExpenses.filter((e) => selectedExpenseIds[e.id]),
    [filteredMergedExpenses, selectedExpenseIds]
  );
  const batchMergedTargets =
    selectedMergedExpenses.length > 0
      ? selectedMergedExpenses
      : filteredMergedExpenses;
  const isTargetingSelectedMerged = selectedMergedExpenses.length > 0;
  const batchExpandedCount = batchMergedTargets.filter((e) =>
    isRowExpanded(e)
  ).length;
  const batchCollapsedCount = batchMergedTargets.length - batchExpandedCount;

  const handleBatchMergedExpanded = (expand: boolean) => {
    setExpandedMergedIds((prev) => {
      const next = { ...prev };
      for (const exp of batchMergedTargets) {
        next[exp.id] = expand;
      }
      return next;
    });
  };

  const removeSearchTerm = (termToRemove: string) => {
    const remaining = searchTerms.filter((t) => t !== termToRemove);
    setSearchQuery(remaining.join('; '));
  };

  const activeFilterChips = useMemo(() => {
    const chips: Array<{
      key: string;
      group: string;
      label: string;
      onRemove: () => void;
    }> = [];

    if (searchTerms.length > 1) {
      for (const term of searchTerms) {
        chips.push({
          key: `kw:${term}`,
          group: '关键词',
          label: term,
          onRemove: () => removeSearchTerm(term),
        });
      }
    }

    if (ledgerTab === 'expenses') {
      for (const id of majorFilter) {
        const opt = majorOptions.find((o) => o.value === id);
        chips.push({
          key: `major:${id}`,
          group: '大类',
          label: opt?.label || id,
          onRemove: () =>
            handleMajorFilterChange(majorFilter.filter((v) => v !== id)),
        });
      }
      for (const sub of subFilter) {
        chips.push({
          key: `sub:${sub}`,
          group: '细分',
          label: sub,
          onRemove: () => setSubFilter(subFilter.filter((v) => v !== sub)),
        });
      }
      for (const src of sourceFilter) {
        chips.push({
          key: `src:${src}`,
          group: '来源',
          label: src === 'NONE' ? '无来源' : src,
          onRemove: () =>
            setSourceFilter(sourceFilter.filter((v) => v !== src)),
        });
      }
      for (const payer of payerFilter) {
        const opt = payerOptions.find((o) => o.value === payer);
        chips.push({
          key: `payer:${payer}`,
          group: '付款人',
          label: opt?.label || payer,
          onRemove: () =>
            setPayerFilter(payerFilter.filter((v) => v !== payer)),
        });
      }
      for (const ch of channelFilter) {
        const opt = channelOptions.find((o) => o.value === ch);
        chips.push({
          key: `ch:${ch}`,
          group: '渠道',
          label: opt?.label || ch,
          onRemove: () =>
            setChannelFilter(channelFilter.filter((v) => v !== ch)),
        });
      }
      for (const accId of accountFilter) {
        const opt = accountOptions.find((o) => o.value === accId);
        chips.push({
          key: `acc:${accId}`,
          group: '账户',
          label: opt?.label || accId,
          onRemove: () =>
            setAccountFilter(accountFilter.filter((v) => v !== accId)),
        });
      }
    }

    for (const status of lockFilter) {
      const opt = lockOptions.find((o) => o.value === status);
      chips.push({
        key: `lock:${status}`,
        group: '锁定',
        label: opt?.label || status,
        onRemove: () => setLockFilter(lockFilter.filter((v) => v !== status)),
      });
    }

    return chips;
  }, [
    ledgerTab,
    searchTerms,
    majorFilter,
    subFilter,
    sourceFilter,
    payerFilter,
    channelFilter,
    accountFilter,
    lockFilter,
    majorOptions,
    payerOptions,
    channelOptions,
    accountOptions,
    lockOptions,
  ]);

  const clearAllFilters = () => {
    setSearchQuery('');
    setMajorFilter([]);
    setSubFilter([]);
    setSourceFilter([]);
    setPayerFilter([]);
    setChannelFilter([]);
    setAccountFilter([]);
    setLockFilter([]);
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation + Primary Actions */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
        <div className="flex flex-wrap items-center justify-between sm:justify-start gap-3">
          <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
            <button
              type="button"
              onClick={() => setLedgerTab('expenses')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                ledgerTab === 'expenses'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              支出明细 ({filteredExpenses.length})
            </button>
            <button
              type="button"
              onClick={() => setLedgerTab('incomes')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                ledgerTab === 'incomes'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              收入记录 ({filteredIncomes.length})
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
            <div className="text-slate-500 dark:text-slate-400">
              筛选合计：
              <strong
                data-testid="ledger-filtered-total"
                className="font-mono-num text-slate-900 dark:text-slate-100 ml-1"
              >
                {formatCurrency(
                  ledgerTab === 'expenses' ? filteredExpenseSum : filteredIncomeSum
                )}
              </strong>
            </div>

            {selectedStats.count > 0 ? (
              <div
                data-testid="ledger-selected-summary"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-200"
              >
                <span>
                  已选{' '}
                  <strong className="font-mono-num">{selectedStats.count}</strong>{' '}
                  笔：
                  <strong
                    data-testid="ledger-selected-total"
                    className="font-mono-num ml-0.5"
                  >
                    {formatCurrency(selectedStats.total)}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={clearCurrentSelection}
                  aria-label="清空已选条目"
                  className="inline-flex items-center gap-0.5 pl-1.5 ml-0.5 border-l border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-300 hover:text-blue-900 dark:hover:text-white"
                >
                  <X className="w-3 h-3" />
                  <span>清空</span>
                </button>
              </div>
            ) : (
              currentFilteredCount > 0 && (
                <span className="hidden sm:inline text-[11px] text-slate-400 dark:text-slate-500">
                  点击条目可单独累加金额
                </span>
              )
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {ledgerTab === 'expenses' && selectedVisibleExpenses.length >= 2 && (
            <button
              type="button"
              onClick={() => setMergeModalOpen(true)}
              data-testid="batch-merge-expenses-btn"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-md whitespace-nowrap transition-colors"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>合并为合单 ({selectedVisibleExpenses.length})</span>
            </button>
          )}

          {ledgerTab === 'expenses' && filteredMergedExpenses.length > 0 && (
            <div
              data-testid="batch-merged-controls"
              className="inline-flex items-center rounded-md border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/70 dark:bg-indigo-950/40 overflow-hidden"
            >
              <button
                type="button"
                disabled={batchCollapsedCount === 0}
                onClick={() => handleBatchMergedExpanded(true)}
                aria-label={
                  isTargetingSelectedMerged
                    ? `一键展开已选的 ${batchMergedTargets.length} 笔合单`
                    : `一键展开全部 ${batchMergedTargets.length} 笔合单`
                }
                title={
                  isTargetingSelectedMerged
                    ? '展开已勾选的合单明细'
                    : '展开当前列表中的所有合单明细（勾选合单后可仅操作已选项）'
                }
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/80 dark:hover:bg-indigo-900/50 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
              >
                <ChevronsUpDown className="w-3.5 h-3.5" />
                <span>
                  {isTargetingSelectedMerged ? '展开已选合单' : '展开全部合单'} (
                  {batchMergedTargets.length})
                </span>
              </button>
              <span
                aria-hidden="true"
                className="w-px h-4 bg-indigo-200 dark:bg-indigo-800"
              />
              <button
                type="button"
                disabled={batchExpandedCount === 0}
                onClick={() => handleBatchMergedExpanded(false)}
                aria-label={
                  isTargetingSelectedMerged
                    ? `一键折叠已选的 ${batchMergedTargets.length} 笔合单`
                    : `一键折叠全部 ${batchMergedTargets.length} 笔合单`
                }
                title={
                  isTargetingSelectedMerged
                    ? '折叠已勾选的合单明细'
                    : '折叠当前列表中的所有合单明细（勾选合单后可仅操作已选项）'
                }
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/80 dark:hover:bg-indigo-900/50 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
              >
                <ChevronsDownUp className="w-3.5 h-3.5" />
                <span>
                  {isTargetingSelectedMerged ? '折叠已选合单' : '折叠全部合单'} (
                  {batchMergedTargets.length})
                </span>
              </button>
            </div>
          )}

          {ledgerTab === 'expenses' && unlockableByActorIds.length > 0 && (
            <button
              type="button"
              onClick={() => onBulkLockMonth(unlockableByActorIds)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>
                以 {actorName} 批量上锁 ({unlockableByActorIds.length})
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={ledgerTab === 'expenses' ? onAddExpense : onAddIncome}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-md hover:bg-slate-800 dark:hover:bg-white whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{ledgerTab === 'expenses' ? '新增消费' : '新增收入'}</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索项目/渠道/来源，多关键词用 ; 分隔（如 山姆; 支付宝）"
            aria-label="搜索消费或收入记录（支持分号分隔多关键词）"
            className="w-full pl-9 pr-8 py-2 text-base sm:text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900/10 dark:focus:ring-slate-400/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="清空搜索关键词"
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-2 top-1/2 -translate-y-1/2 rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {ledgerTab === 'expenses' && (
          <>
            <MultiSelectFilter
              label="支出大类"
              placeholder="全部支出大类"
              options={majorOptions}
              selected={majorFilter}
              onChange={handleMajorFilterChange}
              testId="filter-major"
            />

            <MultiSelectFilter
              label="细分分类"
              placeholder="全部细分分类"
              options={subCategoryOptions}
              selected={subFilter}
              onChange={setSubFilter}
              searchable
              testId="filter-sub"
            />

            <MultiSelectFilter
              label="购买来源"
              placeholder="全部购买来源"
              options={sourceOptions}
              selected={sourceFilter}
              onChange={setSourceFilter}
              align="right"
              testId="filter-source"
            />

            <MultiSelectFilter
              label="付款人"
              placeholder="全部付款人"
              options={payerOptions}
              selected={payerFilter}
              onChange={(next) => setPayerFilter(next as PayerType[])}
              testId="filter-payer"
            />

            <MultiSelectFilter
              label="支付方式"
              placeholder="全部支付方式"
              options={channelOptions}
              selected={channelFilter}
              onChange={(next) => setChannelFilter(next as PaymentChannel[])}
              testId="filter-channel"
            />

            <MultiSelectFilter
              label="银行卡 / 账户"
              placeholder="全部银行卡 / 账户"
              options={accountOptions}
              selected={accountFilter}
              onChange={setAccountFilter}
              testId="filter-account"
            />
          </>
        )}

        <MultiSelectFilter
          label="锁定状态"
          placeholder="全部锁定状态"
          options={lockOptions}
          selected={lockFilter}
          onChange={(next) => setLockFilter(next as LockStatus[])}
          align="right"
          testId="filter-lock"
        />

        {activeFilterChips.length > 0 && (
          <div
            data-testid="active-filters-bar"
            className="col-span-full flex flex-wrap items-center justify-between gap-2 pt-2 mt-0.5 border-t border-slate-100 dark:border-slate-800 text-xs"
          >
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className="text-slate-500 dark:text-slate-400 shrink-0">
                已启用的多项筛选（同类命中任一）：
              </span>
              {activeFilterChips.map((chip) => (
                <span
                  key={chip.key}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                >
                  <span className="text-slate-400 dark:text-slate-500">
                    {chip.group}:
                  </span>
                  <span>{chip.label}</span>
                  <button
                    type="button"
                    onClick={chip.onRemove}
                    aria-label={`移除筛选 ${chip.group} ${chip.label}`}
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-100"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline shrink-0"
            >
              清空全部筛选
            </button>
          </div>
        )}
      </div>

      {/* Desktop Data Table (md+) */}
      <div className="hidden md:block bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        {ledgerTab === 'expenses' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-4 pr-2 w-10">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={handleToggleSelectAllVisible}
                      disabled={filteredExpenses.length === 0}
                      aria-label="全选当前筛选出的消费记录"
                      className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 accent-blue-600 cursor-pointer disabled:opacity-40"
                    />
                  </th>
                  <th className="py-3 px-4">日期</th>
                  <th className="py-3 px-4">消费内容与分类</th>
                  <th className="py-3 px-4">付款人 / 渠道账户</th>
                  <th className="py-3 px-4">双方锁定保护</th>
                  <th className="py-3 px-4 text-right">金额</th>
                  <th className="py-3 px-4 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filteredExpenses.map((exp) => {
                  const meta = resolveExpenseMajorCategoryMeta(exp, settings);
                  const lockStatus = getLockStatus(exp);
                  const deleteCheck = canDeleteRecord(exp, activePartner);
                  const actorLocked =
                    activePartner === 'A' ? exp.lockByA : exp.lockByB;
                  const payerLabel = getPayerLabel(
                    resolveExpensePayer(exp, settings.accounts),
                    settings
                  );
                  const chMeta = getChannelMeta(exp.paymentChannel);
                  const accountLabel = resolveExpenseAccountLabel(exp, settings);
                  const sourceLabel = getPurchaseSourceLabel(exp.purchaseSource);
                  const expanded = isRowExpanded(exp);
                  const splitItems = Array.isArray(exp.splitItems) ? exp.splitItems : [];
                  const splitStats = exp.isMerged ? getMergedSplitSummary(exp) : null;
                  const isSelected = Boolean(selectedExpenseIds[exp.id]);

                  return (
                    <Fragment key={exp.id}>
                      <tr
                        onClick={(e) => handleRowClickExpense(e, exp.id)}
                        data-selected={isSelected ? 'true' : 'false'}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-blue-50/75 dark:bg-blue-950/35 hover:bg-blue-50 dark:hover:bg-blue-950/45'
                            : exp.isMerged
                              ? 'bg-slate-50/30 dark:bg-slate-800/20 hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                              : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-3 pl-4 pr-2 align-middle">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectExpense(exp.id)}
                            aria-label={`勾选计算 ${exp.title}`}
                            className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 accent-blue-600 cursor-pointer"
                          />
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 font-mono-num whitespace-nowrap">
                          {exp.date}
                        </td>
                        <td className="py-3 px-4 min-w-[240px]">
                          <div className="flex items-center gap-2">
                            {exp.isMerged ? (
                              <button
                                type="button"
                                onClick={() => toggleMergedExpanded(exp.id)}
                                className="inline-flex items-center gap-1.5 font-medium text-slate-900 dark:text-slate-100 hover:text-indigo-700 dark:hover:text-indigo-300 text-left"
                              >
                                {expanded ? (
                                  <ChevronDown className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                                ) : (
                                  <ChevronRight className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                                )}
                                <span>{exp.title}</span>
                              </button>
                            ) : (
                              <span className="font-medium text-slate-900 dark:text-slate-100">
                                {exp.title}
                              </span>
                            )}
                          </div>

                          {exp.isMerged ? (
                            <div className="text-xs mt-1 flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => toggleMergedExpanded(exp.id)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-medium hover:bg-indigo-100 dark:hover:bg-indigo-900/60"
                              >
                                <Layers className="w-3 h-3" />
                                <span>
                                  合单 · {splitItems.length} 笔明细
                                  {splitStats && splitStats.giftCount > 0
                                    ? `（含 ${splitStats.giftCount} 赠品）`
                                    : ''}
                                </span>
                              </button>
                              {splitStats && splitItems.length === 0 && (
                                <span className="text-amber-700 dark:text-amber-400">
                                  点击展开添加拆分明细
                                </span>
                              )}
                              {splitStats && splitItems.length > 0 && (
                                splitStats.isBalanced ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>价格一致</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 font-mono-num text-amber-700 dark:text-amber-400">
                                    <AlertTriangle className="w-3 h-3 shrink-0" />
                                    <span>
                                      {splitStats.remaining > 0
                                        ? `未分配 ${formatCurrency(splitStats.remaining)}`
                                        : `超出 ${formatCurrency(Math.abs(splitStats.remaining))}`}
                                    </span>
                                  </span>
                                )
                              )}
                              {splitStats && splitStats.refundCount > 0 && (
                                <span
                                  data-testid="merged-refund-summary-badge"
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium font-mono-num bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/80"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>
                                    已退 {splitStats.refundCount} 件 · -
                                    {formatCurrency(splitStats.refundTotal)}
                                  </span>
                                </span>
                              )}
                              {exp.purchaseSource && (
                                <span className="text-slate-500 dark:text-slate-400">
                                  · 来源：{sourceLabel}
                                </span>
                              )}
                              {exp.notes && (
                                <span className="text-slate-400 dark:text-slate-500">
                                  · {exp.notes}
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                              <span className={meta.textColor}>{meta.shortLabel}</span>
                              <span className="text-slate-300 dark:text-slate-600">·</span>
                              <span>{exp.subCategory}</span>
                              <span className="text-slate-300 dark:text-slate-600">·</span>
                              <span>来源：{sourceLabel}</span>
                              {exp.notes && (
                                <>
                                  <span className="text-slate-300 dark:text-slate-600">·</span>
                                  <span className="text-slate-400 dark:text-slate-500">
                                    {exp.notes}
                                  </span>
                                </>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          <div className="font-medium text-slate-800 dark:text-slate-200">
                            {payerLabel} · {chMeta.icon} {chMeta.label}
                          </div>
                          <div className="text-slate-400 dark:text-slate-500 mt-0.5">
                            {accountLabel}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2">
                              {lockStatus === 'dual_locked' ? (
                                <span className="inline-flex items-center gap-1 font-medium text-amber-800 dark:text-amber-300">
                                  <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                                  双方确认锁定（防单方删除）
                                </span>
                              ) : lockStatus === 'unlocked' ? (
                                <span className="text-slate-400 dark:text-slate-500">
                                  未锁定
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
                                  <Lock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                                  {exp.lockByA
                                    ? `${settings.partnerA.name} 已锁`
                                    : `${settings.partnerB.name} 已锁`}
                                  <span className="text-slate-400 dark:text-slate-500">
                                    · 待另一半确认
                                  </span>
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                              <span>
                                {settings.partnerA.name}:{' '}
                                <strong
                                  className={
                                    exp.lockByA
                                      ? 'text-slate-900 dark:text-slate-100'
                                      : 'text-slate-400 dark:text-slate-600'
                                  }
                                >
                                  {exp.lockByA ? '已确认' : '未锁'}
                                </strong>
                              </span>
                              <span className="text-slate-300 dark:text-slate-700">/</span>
                              <span>
                                {settings.partnerB.name}:{' '}
                                <strong
                                  className={
                                    exp.lockByB
                                      ? 'text-slate-900 dark:text-slate-100'
                                      : 'text-slate-400 dark:text-slate-600'
                                  }
                                >
                                  {exp.lockByB ? '已确认' : '未锁'}
                                </strong>
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num whitespace-nowrap">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {formatCurrency(exp.amount)}
                          </div>
                          {splitStats && splitStats.refundCount > 0 && (
                            <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">
                              原 {formatCurrency(splitStats.originalAmount)} · 退{' '}
                              {formatCurrency(splitStats.refundTotal)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {exp.isMerged ? (
                              <>
                                <button
                                  type="button"
                                  disabled={lockStatus !== 'unlocked'}
                                  onClick={() => onAddSplitItem(exp)}
                                  title={
                                    lockStatus !== 'unlocked'
                                      ? '合单已上锁，请先解锁再添加明细'
                                      : '在此合单下添加分单明细'
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 rounded hover:bg-indigo-100 dark:hover:bg-indigo-900/60 disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>添明细</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    lockStatus !== 'unlocked' ||
                                    splitItems.length === 0
                                  }
                                  onClick={() => setRefundTargetExpense(exp)}
                                  data-testid={`merged-refund-btn-${exp.id}`}
                                  title={
                                    lockStatus !== 'unlocked'
                                      ? '合单已上锁，请先解锁再登记商品退款'
                                      : splitItems.length === 0
                                        ? '请先添加商品明细后再登记退款'
                                        : '勾选已退货商品并填写实际退款金额'
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded hover:bg-rose-100 dark:hover:bg-rose-900/60 disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                  <Minus className="w-3 h-3" />
                                  <span>商品退款</span>
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={lockStatus !== 'unlocked'}
                                onClick={() => onConvertToMerged(exp)}
                                title={
                                  lockStatus !== 'unlocked'
                                    ? '已锁定记录请先解锁再转为合单'
                                    : '将该笔消费转为合单以拆分多条商品明细'
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:cursor-not-allowed"
                              >
                                <Layers className="w-3 h-3" />
                                <span>转为合单</span>
                              </button>
                            )}

                            {lockStatus === 'dual_locked' ? (
                              <button
                                type="button"
                                onClick={() => onOpenDualUnlockExpense(exp)}
                                aria-label={`双人解锁 ${exp.title}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 rounded hover:bg-amber-100 dark:hover:bg-amber-900/60 whitespace-nowrap"
                              >
                                <Unlock className="w-3 h-3" />
                                <span>协同解锁</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  onToggleExpenseLock(
                                    exp.id,
                                    actorLocked ? 'unlock' : 'lock'
                                  )
                                }
                                aria-label={`${
                                  actorLocked ? '取消我方锁定' : '确认上锁'
                                } ${exp.title}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                              >
                                <Lock className="w-3 h-3" />
                                <span>
                                  {actorLocked
                                    ? '取消我方锁定'
                                    : exp.lockByA || exp.lockByB
                                      ? '确认共锁'
                                      : '我方上锁'}
                                </span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => onEditExpense(exp)}
                              disabled={lockStatus !== 'unlocked'}
                              aria-label={`编辑 ${exp.title}`}
                              title={
                                lockStatus !== 'unlocked'
                                  ? '已锁定记录不可直接编辑，请先解锁'
                                  : '编辑消费记录'
                              }
                              className="p-1.5 text-slate-500 dark:text-slate-400 rounded hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-35 disabled:cursor-not-allowed"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => requestDeleteExpense(exp)}
                              disabled={!deleteCheck.allowed}
                              aria-label={`删除 ${exp.title}`}
                              title={deleteCheck.reason || '删除记录'}
                              className="p-1.5 text-slate-500 dark:text-slate-400 rounded hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-700 dark:hover:text-red-400 disabled:opacity-30 disabled:cursor-not-allowed"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* Expanded split sub-items on desktop */}
                      {exp.isMerged && expanded && (
                        <tr
                          key={`${exp.id}-splits`}
                          className="bg-slate-50/80 dark:bg-slate-950/60"
                        >
                          <td colSpan={7} className="px-6 py-3">
                            <div className="pl-4 border-l-2 border-indigo-300 dark:border-indigo-700 space-y-2">
                              {splitItems.length === 0 ? (
                                <div className="flex items-center justify-between gap-3 py-1 text-xs text-slate-500 dark:text-slate-400">
                                  <span>
                                    该合单暂未添加分单明细。添加各商品明细后，图表与分类统计将按明细独立核算。
                                  </span>
                                  {lockStatus === 'unlocked' && (
                                    <button
                                      type="button"
                                      onClick={() => onAddSplitItem(exp)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-indigo-600 rounded hover:bg-indigo-700 shrink-0"
                                    >
                                      <Plus className="w-3 h-3" />
                                      <span>添加第一条明细</span>
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <>
                                  <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
                                    {splitItems.map((item) => {
                                      const isGift = isGiftSplitItem(item);
                                      const isRefunded = isRefundedSplitItem(item);
                                      const itemMeta = resolveExpenseMajorCategoryMeta(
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
                                          className={`py-2 flex items-center justify-between gap-4 text-xs ${
                                            isRefunded ? 'opacity-80' : ''
                                          }`}
                                        >
                                          <div className="min-w-0">
                                            <div className="font-medium text-slate-800 dark:text-slate-200 flex flex-wrap items-center gap-1.5">
                                              <span className="text-indigo-500 dark:text-indigo-400">
                                                ↳
                                              </span>
                                              {isRefunded && (
                                                <span
                                                  data-testid="split-refunded-badge"
                                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium rounded bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                                                >
                                                  <RotateCcw className="w-2.5 h-2.5" />
                                                  <span>已退货退款</span>
                                                </span>
                                              )}
                                              {isGift && (
                                                <span
                                                  data-testid="split-gift-badge"
                                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                                                >
                                                  <Gift className="w-2.5 h-2.5" />
                                                  <span>赠品</span>
                                                </span>
                                              )}
                                              <span
                                                className={
                                                  isRefunded
                                                    ? 'line-through text-slate-400 dark:text-slate-500'
                                                    : ''
                                                }
                                              >
                                                {item.title}
                                              </span>
                                            </div>
                                            <div className="text-slate-500 dark:text-slate-400 mt-0.5 pl-4 flex flex-wrap items-center gap-x-1.5">
                                              <span className={itemMeta.textColor}>
                                                {itemMeta.icon} {itemMeta.shortLabel}
                                              </span>
                                              <span className="text-slate-300 dark:text-slate-600">
                                                ·
                                              </span>
                                              <span>{item.subCategory}</span>
                                              <span className="text-slate-300 dark:text-slate-600">
                                                ·
                                              </span>
                                              <span>
                                                来源：
                                                {getPurchaseSourceLabel(item.purchaseSource)}
                                              </span>
                                              {item.notes && (
                                                <>
                                                  <span className="text-slate-300 dark:text-slate-600">
                                                    ·
                                                  </span>
                                                  <span className="text-slate-400 dark:text-slate-500">
                                                    {item.notes}
                                                  </span>
                                                </>
                                              )}
                                            </div>
                                          </div>

                                          <div className="flex items-center gap-3 shrink-0">
                                            {isRefunded ? (
                                              <div className="text-right">
                                                <div className="font-mono-num text-[11px] line-through text-slate-400 dark:text-slate-500">
                                                  {formatCurrency(item.amount)}
                                                </div>
                                                <div className="font-mono-num font-semibold text-rose-600 dark:text-rose-400">
                                                  实退{' '}
                                                  {formatCurrency(
                                                    item.refundAmount ?? item.amount
                                                  )}
                                                </div>
                                              </div>
                                            ) : (
                                              <span
                                                className={`font-mono-num font-semibold ${
                                                  isGift
                                                    ? 'text-emerald-700 dark:text-emerald-400'
                                                    : 'text-slate-900 dark:text-slate-100'
                                                }`}
                                              >
                                                {formatCurrency(item.amount)}
                                              </span>
                                            )}
                                            <div className="inline-flex items-center gap-1">
                                              <button
                                                type="button"
                                                disabled={lockStatus !== 'unlocked'}
                                                onClick={() => onEditSplitItem(exp, item)}
                                                aria-label={`编辑分单 ${item.title}`}
                                                className="p-1 text-slate-500 dark:text-slate-400 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-35 disabled:cursor-not-allowed"
                                              >
                                                <Pencil className="w-3 h-3" />
                                              </button>
                                              <button
                                                type="button"
                                                disabled={lockStatus !== 'unlocked'}
                                                onClick={() =>
                                                  requestDeleteSplitItem(exp, item)
                                                }
                                                aria-label={`删除分单 ${item.title}`}
                                                className="p-1 text-slate-500 dark:text-slate-400 rounded hover:bg-red-100 dark:hover:bg-red-950/60 hover:text-red-700 dark:hover:text-red-400 disabled:opacity-35 disabled:cursor-not-allowed"
                                              >
                                                <Trash2 className="w-3 h-3" />
                                              </button>
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                  <div className="pt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                      <span>
                                        {splitStats && splitStats.refundCount > 0
                                          ? '原明细小计 '
                                          : '明细小计 '}
                                        <strong className="font-mono-num text-slate-800 dark:text-slate-200">
                                          {formatCurrency(splitStats?.splitSum || 0)}
                                        </strong>{' '}
                                        /{' '}
                                        {splitStats && splitStats.refundCount > 0
                                          ? '原合单总额 '
                                          : '合单总额 '}
                                        <span className="font-mono-num">
                                          {formatCurrency(
                                            splitStats?.originalAmount ?? exp.amount
                                          )}
                                        </span>
                                      </span>
                                      {splitStats && splitStats.isBalanced ? (
                                        <span
                                          data-testid="merged-price-consistent-badge"
                                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/70"
                                        >
                                          <CheckCircle2 className="w-3 h-3" />
                                          <span>价格一致</span>
                                        </span>
                                      ) : splitStats ? (
                                        <span
                                          data-testid="merged-price-mismatch-badge"
                                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium font-mono-num bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70"
                                        >
                                          <AlertTriangle className="w-3 h-3" />
                                          <span>
                                            {splitStats.remaining > 0
                                              ? `未分配 ${formatCurrency(splitStats.remaining)}`
                                              : `超出 ${formatCurrency(Math.abs(splitStats.remaining))}`}
                                          </span>
                                        </span>
                                      ) : null}
                                      {splitStats && splitStats.refundCount > 0 && (
                                        <span className="text-[11px] font-mono-num text-rose-700 dark:text-rose-300">
                                          已退 {splitStats.refundCount} 件 (-
                                          {formatCurrency(splitStats.refundTotal)}) · 实付净额{' '}
                                          <strong className="text-slate-900 dark:text-slate-100">
                                            {formatCurrency(exp.amount)}
                                          </strong>
                                        </span>
                                      )}
                                      {splitStats && splitStats.giftCount > 0 && (
                                        <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                                          含 {splitStats.giftCount} 件赠品 (¥0.00)
                                        </span>
                                      )}
                                    </div>
                                    {lockStatus === 'unlocked' && (
                                      <div className="flex items-center gap-3">
                                        {splitItems.length > 0 && (
                                          <button
                                            type="button"
                                            onClick={() => setRefundTargetExpense(exp)}
                                            className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-300 font-medium hover:underline"
                                          >
                                            <Minus className="w-3 h-3" />
                                            <span>商品退款</span>
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => onAddSplitItem(exp)}
                                          className="inline-flex items-center gap-1 text-indigo-700 dark:text-indigo-300 font-medium hover:underline"
                                        >
                                          <Plus className="w-3 h-3" />
                                          <span>继续添加明细</span>
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
                {filteredExpenses.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-12 text-center text-sm text-slate-500 dark:text-slate-400"
                    >
                      当前筛选条件下没有消费记录
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-4 pr-2 w-10">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={handleToggleSelectAllVisible}
                      disabled={filteredIncomes.length === 0}
                      aria-label="全选当前筛选出的收入记录"
                      className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 accent-blue-600 cursor-pointer disabled:opacity-40"
                    />
                  </th>
                  <th className="py-3 px-4">日期</th>
                  <th className="py-3 px-4">收入项目与类别</th>
                  <th className="py-3 px-4">归属账户</th>
                  <th className="py-3 px-4">锁定状态</th>
                  <th className="py-3 px-4 text-right">金额</th>
                  <th className="py-3 px-4 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filteredIncomes.map((inc) => {
                  const lockStatus = getLockStatus(inc);
                  const deleteCheck = canDeleteRecord(inc, activePartner);
                  const actorLocked =
                    activePartner === 'A' ? inc.lockByA : inc.lockByB;
                  const recipientLabel =
                    inc.recipient === 'A'
                      ? settings.partnerA.name
                      : inc.recipient === 'B'
                        ? settings.partnerB.name
                        : '共同账户';
                  const isSelected = Boolean(selectedIncomeIds[inc.id]);

                  return (
                    <tr
                      key={inc.id}
                      onClick={(e) => handleRowClickIncome(e, inc.id)}
                      data-selected={isSelected ? 'true' : 'false'}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-50/75 dark:bg-blue-950/35 hover:bg-blue-50 dark:hover:bg-blue-950/45'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-3 pl-4 pr-2 align-middle">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectIncome(inc.id)}
                          aria-label={`勾选计算收入 ${inc.title}`}
                          className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 accent-blue-600 cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 font-mono-num whitespace-nowrap">
                        {inc.date}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {inc.title}
                        </div>
                        <div className="text-xs text-emerald-700 dark:text-emerald-400 mt-0.5">
                          {inc.category}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {recipientLabel}
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        {lockStatus === 'dual_locked' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-800 dark:text-amber-300">
                            <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            双方已锁定
                          </span>
                        ) : lockStatus === 'unlocked' ? (
                          <span className="text-slate-400 dark:text-slate-500">
                            未锁定
                          </span>
                        ) : (
                          <span className="text-slate-700 dark:text-slate-300">
                            {inc.lockByA
                              ? `${settings.partnerA.name}已锁`
                              : `${settings.partnerB.name}已锁`}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        +{formatCurrency(inc.amount)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {lockStatus === 'dual_locked' ? (
                            <button
                              type="button"
                              onClick={() => onOpenDualUnlockIncome(inc)}
                              aria-label={`双人解锁 ${inc.title}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 rounded hover:bg-amber-100 dark:hover:bg-amber-900/60"
                            >
                              <Unlock className="w-3 h-3" />
                              <span>协同解锁</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                onToggleIncomeLock(
                                  inc.id,
                                  actorLocked ? 'unlock' : 'lock'
                                )
                              }
                              aria-label={`${
                                actorLocked ? '取消锁定' : '上锁'
                              } ${inc.title}`}
                              className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              {actorLocked ? '取消我方锁定' : '我方上锁'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => requestDeleteIncome(inc)}
                            disabled={!deleteCheck.allowed}
                            aria-label={`删除收入 ${inc.title}`}
                            title={deleteCheck.reason || '删除收入记录'}
                            className="p-1.5 text-slate-500 dark:text-slate-400 rounded hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-700 dark:hover:text-red-400 disabled:opacity-30 disabled:cursor-not-allowed"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredIncomes.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-12 text-center text-sm text-slate-500 dark:text-slate-400"
                    >
                      当前筛选条件下没有收入记录
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Mobile Card List (iPhone 15 Pro / Pro Max optimized, < md) */}
      <div className="md:hidden space-y-3">
        {currentFilteredCount > 0 && (
          <div className="flex items-center justify-between gap-2 px-1 text-xs text-slate-500 dark:text-slate-400">
            <span>轻点卡片可勾选累加金额</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleToggleSelectAllVisible}
                className="font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                {allVisibleSelected ? '取消全选' : '全选当前'}
              </button>
              {selectedStats.count > 0 && (
                <button
                  type="button"
                  onClick={clearCurrentSelection}
                  className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  清空 ({selectedStats.count})
                </button>
              )}
            </div>
          </div>
        )}

        {ledgerTab === 'expenses' ? (
          filteredExpenses.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              当前筛选条件下没有消费记录
            </div>
          ) : (
            filteredExpenses.map((exp) => {
              const meta = resolveExpenseMajorCategoryMeta(exp, settings);
              const lockStatus = getLockStatus(exp);
              const deleteCheck = canDeleteRecord(exp, activePartner);
              const actorLocked =
                activePartner === 'A' ? exp.lockByA : exp.lockByB;
              const payerLabel = getPayerLabel(
                resolveExpensePayer(exp, settings.accounts),
                settings
              );
              const chMeta = getChannelMeta(exp.paymentChannel);
              const accountLabel = resolveExpenseAccountLabel(exp, settings);
              const sourceLabel = getPurchaseSourceLabel(exp.purchaseSource);
              const expanded = isRowExpanded(exp);
              const splitItems = Array.isArray(exp.splitItems) ? exp.splitItems : [];
              const splitStats = exp.isMerged ? getMergedSplitSummary(exp) : null;
              const isSelected = Boolean(selectedExpenseIds[exp.id]);

              return (
                <div
                  key={exp.id}
                  onClick={(e) => handleRowClickExpense(e, exp.id)}
                  data-selected={isSelected ? 'true' : 'false'}
                  className={`rounded-xl p-4 space-y-3 border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-blue-50/60 dark:bg-blue-950/30 border-blue-400 dark:border-blue-600 ring-1 ring-blue-400/40 dark:ring-blue-500/40'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs text-slate-400 dark:text-slate-500 font-mono-num">
                        <button
                          type="button"
                          onClick={() => toggleSelectExpense(exp.id)}
                          aria-pressed={isSelected}
                          aria-label={`${isSelected ? '取消勾选' : '勾选计算'} ${exp.title}`}
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                            isSelected
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-transparent'
                          }`}
                        >
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </button>
                        <span>{exp.date}</span>
                        {lockStatus === 'dual_locked' ? (
                          <span className="inline-flex items-center gap-0.5 text-amber-700 dark:text-amber-300 font-sans font-medium">
                            <Lock className="w-3 h-3" />
                            双方共锁
                          </span>
                        ) : lockStatus !== 'unlocked' ? (
                          <span className="inline-flex items-center gap-0.5 text-slate-600 dark:text-slate-300 font-sans">
                            <Lock className="w-3 h-3" />
                            {exp.lockByA
                              ? `${settings.partnerA.name}已锁`
                              : `${settings.partnerB.name}已锁`}
                          </span>
                        ) : null}
                      </div>

                      {exp.isMerged ? (
                        <button
                          type="button"
                          onClick={() => toggleMergedExpanded(exp.id)}
                          className="mt-1 flex items-center gap-1.5 text-left text-[15px] font-semibold text-slate-900 dark:text-slate-100"
                        >
                          {expanded ? (
                            <ChevronDown className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                          )}
                          <span className="break-words">{exp.title}</span>
                        </button>
                      ) : (
                        <div className="mt-1 text-[15px] font-semibold text-slate-900 dark:text-slate-100 break-words">
                          {exp.title}
                        </div>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-base font-bold font-mono-num text-slate-900 dark:text-slate-100">
                        {formatCurrency(exp.amount)}
                      </div>
                      {splitStats && splitStats.refundCount > 0 && (
                        <div className="text-[10px] font-mono-num text-rose-600 dark:text-rose-400">
                          原 {formatCurrency(splitStats.originalAmount)} · 退{' '}
                          {formatCurrency(splitStats.refundTotal)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Category / Merged Badge + Payment info */}
                  <div className="text-xs space-y-1.5">
                    {exp.isMerged ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleMergedExpanded(exp.id)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-medium"
                        >
                          <Layers className="w-3 h-3" />
                          <span>
                            合单 · {splitItems.length} 笔明细
                            {splitStats && splitStats.giftCount > 0
                              ? `（含 ${splitStats.giftCount} 赠品）`
                              : ''}
                          </span>
                        </button>
                        {splitStats && splitItems.length > 0 && (
                          splitStats.isBalanced ? (
                            <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>价格一致</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 font-mono-num text-amber-700 dark:text-amber-400">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>
                                {splitStats.remaining > 0
                                  ? `未拆 ${formatCurrency(splitStats.remaining)}`
                                  : `超出 ${formatCurrency(Math.abs(splitStats.remaining))}`}
                              </span>
                            </span>
                          )
                        )}
                        {splitStats && splitStats.refundCount > 0 && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium font-mono-num bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                            <RotateCcw className="w-2.5 h-2.5" />
                            <span>
                              已退 {splitStats.refundCount} 件 (-
                              {formatCurrency(splitStats.refundTotal)})
                            </span>
                          </span>
                        )}
                        {exp.purchaseSource && (
                          <span className="text-slate-500 dark:text-slate-400">
                            来源：{sourceLabel}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-slate-500 dark:text-slate-400">
                        <span className={`font-medium ${meta.textColor}`}>
                          {meta.shortLabel}
                        </span>
                        <span>·</span>
                        <span>{exp.subCategory}</span>
                        <span>·</span>
                        <span>来源：{sourceLabel}</span>
                      </div>
                    )}

                    <div className="text-slate-600 dark:text-slate-300">
                      <span>
                        {payerLabel} · {chMeta.icon} {chMeta.label}
                      </span>
                      <span className="text-slate-400 dark:text-slate-500 ml-1.5">
                        ({accountLabel})
                      </span>
                    </div>

                    {exp.notes && (
                      <div className="text-slate-400 dark:text-slate-500 break-words">
                        备注：{exp.notes}
                      </div>
                    )}
                  </div>

                  {/* Expanded split sub-items on mobile */}
                  {exp.isMerged && expanded && (
                    <div className="pl-3 border-l-2 border-indigo-300 dark:border-indigo-700 space-y-2 bg-slate-50/70 dark:bg-slate-800/40 rounded-r-md p-2.5">
                      {splitItems.length === 0 ? (
                        <div className="text-xs text-slate-500 dark:text-slate-400 py-1">
                          暂无分单明细，点击下方「+ 添明细」即可拆分。
                        </div>
                      ) : (
                        <>
                          {splitItems.map((item) => {
                            const isGift = isGiftSplitItem(item);
                            const isRefunded = isRefundedSplitItem(item);
                            const itemMeta = resolveExpenseMajorCategoryMeta(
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
                                className={`pb-2 border-b border-slate-200/70 dark:border-slate-700/70 flex items-start justify-between gap-2 text-xs ${
                                  isRefunded ? 'opacity-80' : ''
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="font-medium text-slate-800 dark:text-slate-200 break-words flex flex-wrap items-center gap-1">
                                    <span className="text-indigo-500 dark:text-indigo-400">
                                      ↳
                                    </span>
                                    {isRefunded && (
                                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium rounded bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                                        <RotateCcw className="w-2.5 h-2.5" />
                                        <span>已退货退款</span>
                                      </span>
                                    )}
                                    {isGift && (
                                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                        <Gift className="w-2.5 h-2.5" />
                                        <span>赠品</span>
                                      </span>
                                    )}
                                    <span
                                      className={
                                        isRefunded
                                          ? 'line-through text-slate-400 dark:text-slate-500'
                                          : ''
                                      }
                                    >
                                      {item.title}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap gap-x-1.5">
                                    <span className={itemMeta.textColor}>
                                      {itemMeta.icon} {itemMeta.shortLabel}
                                    </span>
                                    <span>· {item.subCategory}</span>
                                    {item.purchaseSource && (
                                      <span>· {item.purchaseSource}</span>
                                    )}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {isRefunded ? (
                                    <div className="text-right">
                                      <div className="font-mono-num text-[10px] line-through text-slate-400 dark:text-slate-500">
                                        {formatCurrency(item.amount)}
                                      </div>
                                      <div className="font-mono-num font-semibold text-rose-600 dark:text-rose-400">
                                        退{' '}
                                        {formatCurrency(
                                          item.refundAmount ?? item.amount
                                        )}
                                      </div>
                                    </div>
                                  ) : (
                                    <span
                                      className={`font-mono-num font-semibold ${
                                        isGift
                                          ? 'text-emerald-700 dark:text-emerald-400'
                                          : 'text-slate-900 dark:text-slate-100'
                                      }`}
                                    >
                                      {formatCurrency(item.amount)}
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    disabled={lockStatus !== 'unlocked'}
                                    onClick={() => onEditSplitItem(exp, item)}
                                    aria-label={`编辑分单 ${item.title}`}
                                    className="p-1.5 text-slate-500 dark:text-slate-400 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-35"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={lockStatus !== 'unlocked'}
                                    onClick={() => requestDeleteSplitItem(exp, item)}
                                    aria-label={`删除分单 ${item.title}`}
                                    className="p-1.5 text-slate-500 dark:text-slate-400 rounded hover:bg-red-100 dark:hover:bg-red-950/60 hover:text-red-700 disabled:opacity-35"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                          <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span>
                                {splitStats && splitStats.refundCount > 0
                                  ? '原小计 '
                                  : '小计 '}
                                <strong className="font-mono-num text-slate-800 dark:text-slate-200">
                                  {formatCurrency(splitStats?.splitSum || 0)}
                                </strong>
                                {' / '}
                                <span className="font-mono-num">
                                  {formatCurrency(
                                    splitStats?.originalAmount ?? exp.amount
                                  )}
                                </span>
                              </span>
                              {splitStats && splitStats.isBalanced ? (
                                <span className="inline-flex items-center gap-0.5 font-medium text-emerald-700 dark:text-emerald-400">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>价格一致</span>
                                </span>
                              ) : splitStats ? (
                                <span className="inline-flex items-center gap-0.5 font-mono-num font-medium text-amber-700 dark:text-amber-400">
                                  <AlertTriangle className="w-3 h-3" />
                                  <span>
                                    {splitStats.remaining > 0
                                      ? `未分配 ${formatCurrency(splitStats.remaining)}`
                                      : `超出 ${formatCurrency(Math.abs(splitStats.remaining))}`}
                                  </span>
                                </span>
                              ) : null}
                              {splitStats && splitStats.refundCount > 0 && (
                                <span className="font-mono-num text-rose-700 dark:text-rose-300">
                                  实付净额 {formatCurrency(exp.amount)}
                                </span>
                              )}
                            </div>
                            {lockStatus === 'unlocked' && (
                              <div className="flex items-center gap-2.5">
                                {splitItems.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setRefundTargetExpense(exp)}
                                    className="inline-flex items-center gap-0.5 text-rose-700 dark:text-rose-300 font-medium"
                                  >
                                    <Minus className="w-3 h-3" />
                                    <span>商品退款</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onAddSplitItem(exp)}
                                  className="inline-flex items-center gap-0.5 text-indigo-700 dark:text-indigo-300 font-medium"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>继续添加明细</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {/* Mobile Card Action Footer */}
                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {exp.isMerged ? (
                        <>
                          <button
                            type="button"
                            disabled={lockStatus !== 'unlocked'}
                            onClick={() => onAddSplitItem(exp)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 rounded-md disabled:opacity-40"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>添明细</span>
                          </button>
                          <button
                            type="button"
                            disabled={
                              lockStatus !== 'unlocked' ||
                              splitItems.length === 0
                            }
                            onClick={() => setRefundTargetExpense(exp)}
                            data-testid={`mobile-merged-refund-btn-${exp.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-md disabled:opacity-40"
                          >
                            <Minus className="w-3.5 h-3.5" />
                            <span>商品退款</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={lockStatus !== 'unlocked'}
                          onClick={() => onConvertToMerged(exp)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-md disabled:opacity-35"
                        >
                          <Layers className="w-3.5 h-3.5" />
                          <span>转为合单</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {lockStatus === 'dual_locked' ? (
                        <button
                          type="button"
                          onClick={() => onOpenDualUnlockExpense(exp)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 rounded-md"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          <span>协同解锁</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onToggleExpenseLock(
                              exp.id,
                              actorLocked ? 'unlock' : 'lock'
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-md"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>
                            {actorLocked
                              ? '取消锁定'
                              : exp.lockByA || exp.lockByB
                                ? '确认共锁'
                                : '我方上锁'}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onEditExpense(exp)}
                        disabled={lockStatus !== 'unlocked'}
                        aria-label={`编辑 ${exp.title}`}
                        className="p-2 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 rounded-md disabled:opacity-35"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => requestDeleteExpense(exp)}
                        disabled={!deleteCheck.allowed}
                        aria-label={`删除 ${exp.title}`}
                        className="p-2 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 rounded-md hover:text-red-600 disabled:opacity-30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )
        ) : filteredIncomes.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            当前筛选条件下没有收入记录
          </div>
        ) : (
          filteredIncomes.map((inc) => {
            const lockStatus = getLockStatus(inc);
            const deleteCheck = canDeleteRecord(inc, activePartner);
            const actorLocked =
              activePartner === 'A' ? inc.lockByA : inc.lockByB;
            const recipientLabel =
              inc.recipient === 'A'
                ? settings.partnerA.name
                : inc.recipient === 'B'
                  ? settings.partnerB.name
                  : '共同账户';
            const isSelected = Boolean(selectedIncomeIds[inc.id]);

            return (
              <div
                key={inc.id}
                onClick={(e) => handleRowClickIncome(e, inc.id)}
                data-selected={isSelected ? 'true' : 'false'}
                className={`rounded-xl p-4 space-y-2.5 border transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-blue-50/60 dark:bg-blue-950/30 border-blue-400 dark:border-blue-600 ring-1 ring-blue-400/40 dark:ring-blue-500/40'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-400 dark:text-slate-500 font-mono-num">
                      <button
                        type="button"
                        onClick={() => toggleSelectIncome(inc.id)}
                        aria-pressed={isSelected}
                        aria-label={`${isSelected ? '取消勾选' : '勾选计算'}收入 ${inc.title}`}
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-transparent'
                        }`}
                      >
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </button>
                      <span>{inc.date}</span>
                    </div>
                    <div className="mt-0.5 text-[15px] font-semibold text-slate-900 dark:text-slate-100">
                      {inc.title}
                    </div>
                    <div className="text-xs text-emerald-700 dark:text-emerald-400 mt-0.5">
                      {inc.category} · 归属：{recipientLabel}
                    </div>
                  </div>
                  <div className="text-base font-bold font-mono-num text-emerald-700 dark:text-emerald-400 shrink-0">
                    +{formatCurrency(inc.amount)}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
                  {lockStatus === 'dual_locked' ? (
                    <button
                      type="button"
                      onClick={() => onOpenDualUnlockIncome(inc)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 rounded-md"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>协同解锁</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        onToggleIncomeLock(
                          inc.id,
                          actorLocked ? 'unlock' : 'lock'
                        )
                      }
                      className="px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-md"
                    >
                      {actorLocked ? '取消锁定' : '我方上锁'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => requestDeleteIncome(inc)}
                    disabled={!deleteCheck.allowed}
                    aria-label={`删除收入 ${inc.title}`}
                    className="p-2 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 rounded-md disabled:opacity-30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}

        {/* Mobile Sticky Floating Selection Subtotal Bar */}
        {selectedStats.count > 0 && (
          <div
            data-testid="mobile-selected-bar"
            className="sticky bottom-3 z-20 bg-slate-900/95 dark:bg-slate-100/95 text-white dark:text-slate-900 rounded-xl shadow-lg px-4 py-3 flex items-center justify-between gap-3 backdrop-blur-xs"
          >
            <div className="min-w-0">
              <div className="text-[11px] opacity-75">
                已选 {selectedStats.count} 笔 · 筛选合计{' '}
                <span className="font-mono-num">
                  {formatCurrency(
                    ledgerTab === 'expenses'
                      ? filteredExpenseSum
                      : filteredIncomeSum
                  )}
                </span>
              </div>
              <div className="text-base font-bold font-mono-num leading-tight mt-0.5">
                {formatCurrency(selectedStats.total)}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {ledgerTab === 'expenses' && selectedVisibleExpenses.length >= 2 && (
                <button
                  type="button"
                  onClick={() => setMergeModalOpen(true)}
                  data-testid="mobile-batch-merge-btn"
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 whitespace-nowrap"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>合并为合单</span>
                </button>
              )}
              <button
                type="button"
                onClick={clearCurrentSelection}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-white/15 dark:bg-slate-900/15 hover:bg-white/25 dark:hover:bg-slate-900/25 shrink-0"
              >
                清空
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Batch Merge Expenses into One Merged Order Modal */}
      <MergeExpensesModal
        open={mergeModalOpen}
        selectedExpenses={selectedVisibleExpenses}
        settings={settings}
        activePartner={activePartner}
        onClose={() => setMergeModalOpen(false)}
        onConfirmMerge={async (sourceExpenses, payload) => {
          const created = await onBatchMergeExpenses(sourceExpenses, payload);
          setSelectedExpenseIds({});
          if (created?.id) {
            setExpandedMergedIds((prev) => ({
              ...prev,
              [created.id]: true,
            }));
          }
        }}
      />

      {/* Split Item Refund Modal */}
      <SplitRefundModal
        open={Boolean(refundTargetExpense)}
        expense={refundTargetExpense}
        settings={settings}
        onClose={() => setRefundTargetExpense(null)}
        onConfirm={async (exp, payload) => {
          await onApplySplitRefunds(exp, payload);
          setExpandedMergedIds((prev) => ({
            ...prev,
            [exp.id]: true,
          }));
        }}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDeleteModal
        target={pendingDelete?.target || null}
        onCancel={() => setPendingDelete(null)}
        onConfirm={async () => {
          if (pendingDelete) {
            await pendingDelete.execute();
          }
        }}
      />
    </div>
  );
}
