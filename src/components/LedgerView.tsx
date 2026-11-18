import { useMemo, useState } from 'react';
import {
  Lock,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  PAYMENT_CHANNELS,
  canDeleteRecord,
  formatAccountDisplay,
  formatCurrency,
  getChannelMeta,
  getEffectiveCategories,
  getEffectivePurchaseSources,
  getLockStatus,
  getMonthKey,
  getPayerLabel,
  getPurchaseSourceLabel,
  resolveExpenseAccountLabel,
  resolveExpenseMajorCategoryMeta,
  resolveExpensePayer,
} from '../utils/finance';
import type {
  ExpenseRecord,
  HouseholdSettings,
  IncomeRecord,
  LockStatus,
  PartnerId,
  PayerType,
  PaymentChannel,
} from '../types/ledger';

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

  const filteredExpenses = useMemo(() => {
    return expenses
      .filter((e) => {
        if (selectedMonth !== 'ALL' && getMonthKey(e.date) !== selectedMonth) {
          return false;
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
        if (selectedMonth !== 'ALL' && getMonthKey(inc.date) !== selectedMonth) {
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

  const actorName =
    activePartner === 'A' ? settings.partnerA.name : settings.partnerB.name;

  return (
    <div className="space-y-4">
      {/* Sub-navigation + Primary Actions */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="inline-flex p-1 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => setLedgerTab('expenses')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                ledgerTab === 'expenses'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              支出明细 ({filteredExpenses.length})
            </button>
            <button
              type="button"
              onClick={() => setLedgerTab('incomes')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                ledgerTab === 'incomes'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              收入记录 ({filteredIncomes.length})
            </button>
          </div>
          <div className="text-xs text-slate-500 hidden sm:block">
            筛选合计：
            <strong className="font-mono-num text-slate-900 ml-1">
              {formatCurrency(
                ledgerTab === 'expenses' ? filteredExpenseSum : filteredIncomeSum
              )}
            </strong>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {ledgerTab === 'expenses' && unlockableByActorIds.length > 0 && (
            <button
              type="button"
              onClick={() => onBulkLockMonth(unlockableByActorIds)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>
                以 {actorName} 批量上锁当前 {unlockableByActorIds.length} 笔
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={ledgerTab === 'expenses' ? onAddExpense : onAddIncome}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{ledgerTab === 'expenses' ? '新增消费' : '新增收入'}</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索项目或备注..."
            aria-label="搜索消费或收入记录"
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900"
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
              className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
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
              className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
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
              className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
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
              className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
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
              className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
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
              className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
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
          className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
        >
          <option value="ALL">全部锁定状态</option>
          <option value="unlocked">未锁定（可自由删改）</option>
          <option value="locked_A">{settings.partnerA.name} 单方锁定</option>
          <option value="locked_B">{settings.partnerB.name} 单方锁定</option>
          <option value="dual_locked">双方已锁定（禁删）</option>
        </select>
      </div>

      {/* Data Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {ledgerTab === 'expenses' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">日期</th>
                  <th className="py-3 px-4">消费内容与分类</th>
                  <th className="py-3 px-4">付款人 / 渠道账户</th>
                  <th className="py-3 px-4">双方锁定保护</th>
                  <th className="py-3 px-4 text-right">金额</th>
                  <th className="py-3 px-4 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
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

                  return (
                    <tr key={exp.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 text-xs text-slate-500 font-mono-num whitespace-nowrap">
                        {exp.date}
                      </td>
                      <td className="py-3 px-4 min-w-[210px]">
                        <div className="font-medium text-slate-900">{exp.title}</div>
                        <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span className={meta.textColor}>{meta.shortLabel}</span>
                          <span className="text-slate-300">·</span>
                          <span>{exp.subCategory}</span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-500">来源：{sourceLabel}</span>
                          {exp.notes && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span className="text-slate-400">{exp.notes}</span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        <div className="font-medium text-slate-800">
                          {payerLabel} · {chMeta.icon} {chMeta.label}
                        </div>
                        <div className="text-slate-400 mt-0.5">{accountLabel}</div>
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-2">
                            {lockStatus === 'dual_locked' ? (
                              <span className="inline-flex items-center gap-1 font-medium text-amber-800">
                                <Lock className="w-3.5 h-3.5 text-amber-600" />
                                双方确认锁定（防单方删除）
                              </span>
                            ) : lockStatus === 'unlocked' ? (
                              <span className="text-slate-400">未锁定</span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-slate-700">
                                <Lock className="w-3.5 h-3.5 text-slate-500" />
                                {exp.lockByA
                                  ? `${settings.partnerA.name} 已锁`
                                  : `${settings.partnerB.name} 已锁`}
                                <span className="text-slate-400">· 待另一半确认</span>
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-slate-500">
                            <span>
                              {settings.partnerA.name}:{' '}
                              <strong className={exp.lockByA ? 'text-slate-900' : 'text-slate-400'}>
                                {exp.lockByA ? '已确认' : '未锁'}
                              </strong>
                            </span>
                            <span className="text-slate-300">/</span>
                            <span>
                              {settings.partnerB.name}:{' '}
                              <strong className={exp.lockByB ? 'text-slate-900' : 'text-slate-400'}>
                                {exp.lockByB ? '已确认' : '未锁'}
                              </strong>
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                        {formatCurrency(exp.amount)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {lockStatus === 'dual_locked' ? (
                            <button
                              type="button"
                              onClick={() => onOpenDualUnlockExpense(exp)}
                              aria-label={`双人解锁 ${exp.title}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded hover:bg-amber-100 whitespace-nowrap"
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
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap"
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
                            className="p-1.5 text-slate-500 rounded hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onDeleteExpense(exp)}
                            disabled={!deleteCheck.allowed}
                            aria-label={`删除 ${exp.title}`}
                            title={deleteCheck.reason || '删除记录'}
                            className="p-1.5 text-slate-500 rounded hover:bg-red-50 hover:text-red-700 disabled:opacity-30 disabled:cursor-not-allowed"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredExpenses.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-sm text-slate-500">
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
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">日期</th>
                  <th className="py-3 px-4">收入项目与类别</th>
                  <th className="py-3 px-4">归属账户</th>
                  <th className="py-3 px-4">锁定状态</th>
                  <th className="py-3 px-4 text-right">金额</th>
                  <th className="py-3 px-4 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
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

                  return (
                    <tr key={inc.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 text-xs text-slate-500 font-mono-num whitespace-nowrap">
                        {inc.date}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{inc.title}</div>
                        <div className="text-xs text-emerald-700 mt-0.5">
                          {inc.category}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {recipientLabel}
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        {lockStatus === 'dual_locked' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-800">
                            <Lock className="w-3.5 h-3.5 text-amber-600" />
                            双方已锁定
                          </span>
                        ) : lockStatus === 'unlocked' ? (
                          <span className="text-slate-400">未锁定</span>
                        ) : (
                          <span className="text-slate-700">
                            {inc.lockByA
                              ? `${settings.partnerA.name}已锁`
                              : `${settings.partnerB.name}已锁`}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-semibold text-emerald-700 whitespace-nowrap">
                        +{formatCurrency(inc.amount)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {lockStatus === 'dual_locked' ? (
                            <button
                              type="button"
                              onClick={() => onOpenDualUnlockIncome(inc)}
                              aria-label={`双人解锁 ${inc.title}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded hover:bg-amber-100"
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
                              className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-100"
                            >
                              {actorLocked ? '取消我方锁定' : '我方上锁'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteIncome(inc)}
                            disabled={!deleteCheck.allowed}
                            aria-label={`删除收入 ${inc.title}`}
                            title={deleteCheck.reason || '删除收入记录'}
                            className="p-1.5 text-slate-500 rounded hover:bg-red-50 hover:text-red-700 disabled:opacity-30 disabled:cursor-not-allowed"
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
                    <td colSpan={6} className="py-12 text-center text-sm text-slate-500">
                      当前筛选条件下没有收入记录
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
