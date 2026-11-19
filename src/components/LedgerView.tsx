import { Fragment, useMemo, useState, type MouseEvent } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Layers,
  Lock,
  Pencil,
  Plus,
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
  formatAccountDisplay,
  formatCurrency,
  getChannelMeta,
  getEffectiveCategories,
  getEffectivePurchaseSources,
  getLockStatus,
  getMergedSplitSummary,
  getPayerLabel,
  getPurchaseSourceLabel,
  matchesPeriodFilter,
  resolveExpenseAccountLabel,
  resolveExpenseMajorCategoryMeta,
  resolveExpensePayer,
} from '../utils/finance';
import {
  ConfirmDeleteModal,
  type DeleteConfirmTarget,
} from './ConfirmDeleteModal';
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

interface LedgerViewProps {
  expenses: ExpenseRecord[];
  incomes: IncomeRecord[];
  settings: HouseholdSettings;
  selectedMonth: string;
  activePartner: PartnerId;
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
  onAddSplitItem: (parentExpense: ExpenseRecord) => void;
  onEditSplitItem: (parentExpense: ExpenseRecord, item: SplitExpenseItem) => void;
  onDeleteSplitItem: (parentExpense: ExpenseRecord, itemId: string) => void;
}

export function LedgerView({
  expenses,
  incomes,
  settings,
  selectedMonth,
  activePartner,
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
  onAddSplitItem,
  onEditSplitItem,
  onDeleteSplitItem,
}: LedgerViewProps) {
  const [ledgerTab, setLedgerTab] = useState<'expenses' | 'incomes'>('expenses');
  const [searchQuery, setSearchQuery] = useState('');
  const [majorFilter, setMajorFilter] = useState<string>('ALL');
  const [subFilter, setSubFilter] = useState<string>('ALL');
  const [sourceFilter, setSourceFilter] = useState<string>('ALL');
  const [lockFilter, setLockFilter] = useState<LockStatus | 'ALL'>('ALL');
  const [payerFilter, setPayerFilter] = useState<PayerType | 'ALL'>('ALL');
  const [channelFilter, setChannelFilter] = useState<PaymentChannel | 'ALL'>('ALL');
  const [accountFilter, setAccountFilter] = useState<string>('ALL');
  const [expandedMergedIds, setExpandedMergedIds] = useState<Record<string, boolean>>({});
  const [selectedExpenseIds, setSelectedExpenseIds] = useState<Record<string, boolean>>({});
  const [selectedIncomeIds, setSelectedIncomeIds] = useState<Record<string, boolean>>({});
  const [pendingDelete, setPendingDelete] = useState<{
    target: DeleteConfirmTarget;
    execute: () => Promise<void> | void;
  } | null>(null);

  const effectiveCategories = useMemo(
    () => getEffectiveCategories(settings),
    [settings]
  );
  const effectiveSources = useMemo(
    () => getEffectivePurchaseSources(settings),
    [settings]
  );

  const subCategoryOptions = useMemo(() => {
    if (majorFilter === 'ALL') {
      const seen = new Set<string>();
      const list: string[] = [];
      for (const cat of effectiveCategories) {
        for (const s of cat.subCategories) {
          if (!seen.has(s)) {
            seen.add(s);
            list.push(s);
          }
        }
      }
      return list;
    }
    return (
      effectiveCategories.find((c) => c.id === majorFilter)?.subCategories || []
    );
  }, [effectiveCategories, majorFilter]);

  const hasDetailFilter =
    majorFilter !== 'ALL' ||
    subFilter !== 'ALL' ||
    sourceFilter !== 'ALL' ||
    searchQuery.trim() !== '';

  const splitItemMatchesFilter = (item: SplitExpenseItem): boolean => {
    if (majorFilter !== 'ALL') {
      const itemMajorId = item.majorCategoryId || item.majorCategory;
      if (itemMajorId !== majorFilter && item.majorCategory !== majorFilter) {
        return false;
      }
    }
    if (subFilter !== 'ALL' && item.subCategory !== subFilter) {
      return false;
    }
    if (sourceFilter === 'NONE') {
      if (item.purchaseSource && item.purchaseSource.trim() !== '') return false;
    } else if (sourceFilter !== 'ALL') {
      if ((item.purchaseSource || '') !== sourceFilter) return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const hit =
        item.title.toLowerCase().includes(q) ||
        item.subCategory.toLowerCase().includes(q) ||
        (item.purchaseSource && item.purchaseSource.toLowerCase().includes(q)) ||
        (item.notes && item.notes.toLowerCase().includes(q));
      if (!hit) return false;
    }
    return true;
  };

  const filteredExpenses = useMemo(() => {
    return expenses
      .filter((e) => {
        if (!matchesPeriodFilter(e.date, selectedMonth)) {
          return false;
        }
        if (
          payerFilter !== 'ALL' &&
          resolveExpensePayer(e, settings.accounts) !== payerFilter
        ) {
          return false;
        }
        if (channelFilter !== 'ALL' && (e.paymentChannel || 'other') !== channelFilter) {
          return false;
        }
        if (accountFilter !== 'ALL' && e.accountId !== accountFilter) {
          return false;
        }
        if (lockFilter !== 'ALL' && getLockStatus(e) !== lockFilter) {
          return false;
        }

        if (e.isMerged) {
          const splitItems = Array.isArray(e.splitItems) ? e.splitItems : [];
          const anyChildMatches = splitItems.some(splitItemMatchesFilter);

          if (majorFilter !== 'ALL' || subFilter !== 'ALL') {
            return anyChildMatches;
          }
          if (sourceFilter !== 'ALL') {
            const parentSourceHit =
              sourceFilter === 'NONE'
                ? !e.purchaseSource || e.purchaseSource.trim() === ''
                : (e.purchaseSource || '') === sourceFilter;
            if (!parentSourceHit && !anyChildMatches) return false;
          }
          if (searchQuery.trim()) {
            const q = searchQuery.trim().toLowerCase();
            const parentHit =
              e.title.toLowerCase().includes(q) ||
              (e.purchaseSource && e.purchaseSource.toLowerCase().includes(q)) ||
              (e.notes && e.notes.toLowerCase().includes(q));
            if (!parentHit && !anyChildMatches) return false;
          }
          return true;
        }

        if (majorFilter !== 'ALL') {
          const expMajorId = e.majorCategoryId || e.majorCategory;
          if (expMajorId !== majorFilter && e.majorCategory !== majorFilter) {
            return false;
          }
        }
        if (subFilter !== 'ALL' && e.subCategory !== subFilter) {
          return false;
        }
        if (sourceFilter === 'NONE') {
          if (e.purchaseSource && e.purchaseSource.trim() !== '') return false;
        } else if (sourceFilter !== 'ALL') {
          if ((e.purchaseSource || '') !== sourceFilter) return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.trim().toLowerCase();
          const hit =
            e.title.toLowerCase().includes(q) ||
            e.subCategory.toLowerCase().includes(q) ||
            (e.purchaseSource && e.purchaseSource.toLowerCase().includes(q)) ||
            (e.notes && e.notes.toLowerCase().includes(q));
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [
    expenses,
    selectedMonth,
    majorFilter,
    subFilter,
    sourceFilter,
    payerFilter,
    channelFilter,
    accountFilter,
    lockFilter,
    searchQuery,
    settings.accounts,
  ]);

  const filteredIncomes = useMemo(() => {
    return incomes
      .filter((inc) => {
        if (!matchesPeriodFilter(inc.date, selectedMonth)) {
          return false;
        }
        if (lockFilter !== 'ALL' && getLockStatus(inc) !== lockFilter) {
          return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.trim().toLowerCase();
          if (
            !inc.title.toLowerCase().includes(q) &&
            !inc.category.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [incomes, selectedMonth, lockFilter, searchQuery]);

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

  const toggleMergedExpanded = (id: string) => {
    setExpandedMergedIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const isRowExpanded = (exp: ExpenseRecord): boolean => {
    if (!exp.isMerged) return false;
    if (expandedMergedIds[exp.id] !== undefined) {
      return expandedMergedIds[exp.id];
    }
    if (hasDetailFilter && Array.isArray(exp.splitItems)) {
      return exp.splitItems.some(splitItemMatchesFilter);
    }
    return false;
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

        <div className="flex flex-wrap items-center gap-2.5">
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
            placeholder="搜索项目、分单明细或备注..."
            aria-label="搜索消费或收入记录"
            className="w-full pl-9 pr-3 py-2 text-base sm:text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900/10 dark:focus:ring-slate-400/20"
          />
        </div>

        {ledgerTab === 'expenses' && (
          <>
            <select
              aria-label="按支出大类筛选"
              value={majorFilter}
              onChange={(e) => {
                setMajorFilter(e.target.value);
                setSubFilter('ALL');
              }}
              className="px-3 py-2 text-base sm:text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="ALL">全部支出大类</option>
              {effectiveCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.icon} {cat.shortLabel}
                </option>
              ))}
            </select>

            <select
              aria-label="按细分分类筛选"
              value={subFilter}
              onChange={(e) => setSubFilter(e.target.value)}
              className="px-3 py-2 text-base sm:text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="ALL">全部细分分类</option>
              {subCategoryOptions.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>

            <select
              aria-label="按购买平台来源筛选"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="px-3 py-2 text-base sm:text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="ALL">全部购买来源</option>
              <option value="NONE">无来源</option>
              {effectiveSources.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </select>

            <select
              aria-label="按付款人筛选"
              value={payerFilter}
              onChange={(e) => setPayerFilter(e.target.value as PayerType | 'ALL')}
              className="px-3 py-2 text-base sm:text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="ALL">全部付款人</option>
              <option value="A">{settings.partnerA.name}</option>
              <option value="B">{settings.partnerB.name}</option>
              <option value="shared">共同账户</option>
            </select>

            <select
              aria-label="按支付方式筛选"
              value={channelFilter}
              onChange={(e) =>
                setChannelFilter(e.target.value as PaymentChannel | 'ALL')
              }
              className="px-3 py-2 text-base sm:text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="ALL">全部支付方式</option>
              {PAYMENT_CHANNELS.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.icon} {ch.label}
                </option>
              ))}
            </select>

            <select
              aria-label="按付款账户筛选"
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              className="px-3 py-2 text-base sm:text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="ALL">全部银行卡 / 账户</option>
              {settings.accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {formatAccountDisplay(acc, settings)}
                </option>
              ))}
            </select>
          </>
        )}

        <select
          aria-label="按锁定状态筛选"
          value={lockFilter}
          onChange={(e) => setLockFilter(e.target.value as LockStatus | 'ALL')}
          className="px-3 py-2 text-base sm:text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
        >
          <option value="ALL">全部锁定状态</option>
          <option value="unlocked">未锁定（可自由删改）</option>
          <option value="locked_A">{settings.partnerA.name} 单方锁定</option>
          <option value="locked_B">{settings.partnerB.name} 单方锁定</option>
          <option value="dual_locked">双方已锁定（禁删）</option>
        </select>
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
                                <span>合单 · {splitItems.length} 笔明细</span>
                              </button>
                              {splitStats && splitItems.length === 0 && (
                                <span className="text-amber-700 dark:text-amber-400">
                                  点击展开添加拆分明细
                                </span>
                              )}
                              {splitStats &&
                                splitItems.length > 0 &&
                                Math.abs(splitStats.remaining) >= 0.01 && (
                                  <span className="font-mono-num text-amber-700 dark:text-amber-400">
                                    {splitStats.remaining > 0
                                      ? `未分配 ${formatCurrency(splitStats.remaining)}`
                                      : `超出 ${formatCurrency(Math.abs(splitStats.remaining))}`}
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
                        <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {formatCurrency(exp.amount)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {exp.isMerged ? (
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
                                          className="py-2 flex items-center justify-between gap-4 text-xs"
                                        >
                                          <div className="min-w-0">
                                            <div className="font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                                              <span className="text-indigo-500 dark:text-indigo-400">
                                                ↳
                                              </span>
                                              <span>{item.title}</span>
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
                                            <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                                              {formatCurrency(item.amount)}
                                            </span>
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
                                  <div className="pt-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                                    <span>
                                      明细小计{' '}
                                      <strong className="font-mono-num text-slate-800 dark:text-slate-200">
                                        {formatCurrency(splitStats?.splitSum || 0)}
                                      </strong>{' '}
                                      / 合单总额{' '}
                                      <span className="font-mono-num">
                                        {formatCurrency(exp.amount)}
                                      </span>
                                    </span>
                                    {lockStatus === 'unlocked' && (
                                      <button
                                        type="button"
                                        onClick={() => onAddSplitItem(exp)}
                                        className="inline-flex items-center gap-1 text-indigo-700 dark:text-indigo-300 font-medium hover:underline"
                                      >
                                        <Plus className="w-3 h-3" />
                                        <span>继续添加明细</span>
                                      </button>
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
                          <span>合单 · {splitItems.length} 笔明细</span>
                        </button>
                        {splitStats &&
                          splitItems.length > 0 &&
                          Math.abs(splitStats.remaining) >= 0.01 && (
                            <span className="font-mono-num text-amber-700 dark:text-amber-400">
                              {splitStats.remaining > 0
                                ? `未拆 ${formatCurrency(splitStats.remaining)}`
                                : `超出 ${formatCurrency(Math.abs(splitStats.remaining))}`}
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
                        splitItems.map((item) => {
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
                              className="pb-2 last:pb-0 border-b last:border-b-0 border-slate-200/70 dark:border-slate-700/70 flex items-start justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="font-medium text-slate-800 dark:text-slate-200 break-words">
                                  ↳ {item.title}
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
                                <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                                  {formatCurrency(item.amount)}
                                </span>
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
                        })
                      )}
                    </div>
                  )}

                  {/* Mobile Card Action Footer */}
                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {exp.isMerged ? (
                        <button
                          type="button"
                          disabled={lockStatus !== 'unlocked'}
                          onClick={() => onAddSplitItem(exp)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 rounded-md disabled:opacity-40"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>添明细</span>
                        </button>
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
            <button
              type="button"
              onClick={clearCurrentSelection}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-white/15 dark:bg-slate-900/15 hover:bg-white/25 dark:hover:bg-slate-900/25 shrink-0"
            >
              清空已选
            </button>
          </div>
        )}
      </div>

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
