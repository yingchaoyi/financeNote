import { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Layers,
  Lock,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  MAJOR_CATEGORIES,
  STAT_DIMENSION_COLORS,
  calculatePeriodSummary,
  formatCurrency,
  getChannelMeta,
  getLockStatus,
  getMergedSplitSummary,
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
  PartnerId,
} from '../types/ledger';
import type { NavTab } from './Sidebar';

interface OverviewViewProps {
  expenses: ExpenseRecord[];
  incomes: IncomeRecord[];
  settings: HouseholdSettings;
  selectedMonth: string;
  activePartner: PartnerId;
  onNavigate: (tab: NavTab) => void;
  onOpenNewEntry: () => void;
  onQuickLock: (id: string, action: 'lock' | 'unlock') => void;
}

export function OverviewView({
  expenses,
  incomes,
  settings,
  selectedMonth,
  activePartner,
  onNavigate,
  onOpenNewEntry,
  onQuickLock,
}: OverviewViewProps) {
  const [expandedMergedIds, setExpandedMergedIds] = useState<Record<string, boolean>>({});

  const toggleMerged = (id: string) => {
    setExpandedMergedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const summary = calculatePeriodSummary(
    expenses,
    incomes,
    settings.budgets,
    selectedMonth,
    settings.accounts,
    settings
  );

  const monthExpenses =
    selectedMonth === 'ALL'
      ? expenses
      : expenses.filter((e) => getMonthKey(e.date) === selectedMonth);

  const sortedRecent = [...monthExpenses]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);

  const totalOut = Math.max(1, summary.grandTotalOutflow);
  const dailyPct = Math.round((summary.dailyTotal / totalOut) * 1000) / 10;
  const fixedPct = Math.round((summary.fixedTotal / totalOut) * 1000) / 10;
  const durablePct = Math.round((summary.durableTotal / totalOut) * 1000) / 10;

  const dailyBudgetState =
    summary.dailyBudgetRatio > 1
      ? {
          label: '已超预算',
          text: 'text-red-700 dark:text-red-400',
          bar: 'bg-red-600 dark:bg-red-500',
        }
      : summary.dailyBudgetRatio >= 0.85
        ? {
            label: '接近上限',
            text: 'text-amber-700 dark:text-amber-400',
            bar: 'bg-amber-500',
          }
        : {
            label: '预算内',
            text: 'text-teal-700 dark:text-teal-400',
            bar: 'bg-teal-600 dark:bg-teal-500',
          };

  const fixedBudgetState =
    summary.fixedBudgetRatio > 1
      ? { label: '超出预估', text: 'text-red-700 dark:text-red-400', bar: 'bg-red-600' }
      : { label: '正常范围', text: 'text-indigo-700 dark:text-indigo-400', bar: 'bg-indigo-600' };

  const topSubCategories = summary.subCategoryTotals.slice(0, 7);
  const maxSubAmount = Math.max(1, ...topSubCategories.map((s) => s.amount));

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Separation Principle Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            日常维持成本与一次性耐用品分离核算
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
            日常餐饮买菜、固定房租水电与床垫家电等耐用品独立统计，避免大件采购月份扭曲家庭真实生活成本。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300 shrink-0">
          <span>
            本期日常维持{' '}
            <strong className="font-mono-num text-slate-900 dark:text-slate-100">
              {formatCurrency(summary.routineLivingTotal)}
            </strong>
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
            /
          </span>
          <span>
            一次性耐用品{' '}
            <strong className="font-mono-num text-amber-700 dark:text-amber-400">
              {formatCurrency(summary.durableTotal)}
            </strong>
          </span>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-4">
        {/* KPI 1: True Routine Living Cost */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>日常维持成本（不含耐用品）</span>
            <span className="text-slate-400 dark:text-slate-500">日常 + 固定</span>
          </div>
          <div
            data-testid="kpi-routine-living"
            className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 font-mono-num"
          >
            {formatCurrency(summary.routineLivingTotal)}
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span>日常 {formatCurrency(summary.dailyTotal)}</span>
            <span>固定 {formatCurrency(summary.fixedTotal)}</span>
          </div>
        </div>

        {/* KPI 2: Pure Daily Living */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>纯日常消费（餐饮/买菜/日用）</span>
            <span className={`font-medium ${dailyBudgetState.text}`}>
              {dailyBudgetState.label}
            </span>
          </div>
          <div
            data-testid="kpi-daily-cost"
            className="mt-2 text-2xl font-bold tracking-tight text-teal-700 dark:text-teal-400 font-mono-num"
          >
            {formatCurrency(summary.dailyTotal)}
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full ${dailyBudgetState.bar} transition-all`}
                style={{ width: `${Math.min(100, summary.dailyBudgetRatio * 100)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono-num">
              <span>预算 {formatCurrency(summary.dailyBudget)}</span>
              <span>{Math.round(summary.dailyBudgetRatio * 100)}%</span>
            </div>
          </div>
        </div>

        {/* KPI 3: One-Time & Durables */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>一次性购置及耐用品</span>
            <span className="text-amber-700 dark:text-amber-400 font-medium">独立剥离</span>
          </div>
          <div
            data-testid="kpi-durable-cost"
            className="mt-2 text-2xl font-bold tracking-tight text-amber-700 dark:text-amber-400 font-mono-num"
          >
            {formatCurrency(summary.durableTotal)}
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>总现金流支出</span>
            <span className="font-mono-num text-slate-800 dark:text-slate-200">
              {formatCurrency(summary.grandTotalOutflow)}
            </span>
          </div>
        </div>

        {/* KPI 4: Income & Net Savings */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>家庭收入与净结余</span>
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
              {summary.totalNetSavings >= 0 ? (
                <TrendingUp className="w-3.5 h-3.5" />
              ) : (
                <TrendingDown className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
              )}
              <span>储蓄率 {summary.savingsRate}%</span>
            </span>
          </div>
          <div
            data-testid="kpi-net-savings"
            className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 font-mono-num"
          >
            {formatCurrency(summary.totalNetSavings)}
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>收入 {formatCurrency(summary.incomeTotal)}</span>
            <span className="text-emerald-700 dark:text-emerald-400 font-mono-num">
              常规结余 {formatCurrency(summary.routineNetSavings)}
            </span>
          </div>
        </div>
      </div>

      {/* Main 2-Column Analytical Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6 items-stretch">
        {/* Left 7 Cols: Three-Class Structure & Subcategory Breakdown */}
        <div className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-6 flex flex-col justify-between space-y-6">
          <div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  三大支出结构占比与预算执行
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  清晰对照日常消耗、固定租住账单与耐用品购置比例（合单按分单明细归类统计）
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('annual')}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 whitespace-nowrap shrink-0"
              >
                <span>查看年度趋势</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Stacked Composition Bar */}
            <div className="mt-5">
              <div className="h-3 w-full bg-slate-100 dark:bg-slate-800 rounded-md overflow-hidden flex">
                {dailyPct > 0 && (
                  <div
                    style={{ width: `${dailyPct}%` }}
                    className="bg-teal-600 h-full"
                    title={`日常消费 ${dailyPct}%`}
                  />
                )}
                {fixedPct > 0 && (
                  <div
                    style={{ width: `${fixedPct}%` }}
                    className="bg-indigo-600 h-full"
                    title={`固定周期 ${fixedPct}%`}
                  />
                )}
                {durablePct > 0 && (
                  <div
                    style={{ width: `${durablePct}%` }}
                    className="bg-amber-500 h-full"
                    title={`一次性耐用品 ${durablePct}%`}
                  />
                )}
              </div>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3 text-xs">
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                    <span className="w-2.5 h-2.5 rounded-xs bg-teal-600 inline-block" />
                    日常消费
                  </span>
                  <span className="font-mono-num font-medium text-slate-900 dark:text-slate-100">
                    {dailyPct}%
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                    <span className="w-2.5 h-2.5 rounded-xs bg-indigo-600 inline-block" />
                    固定周期
                  </span>
                  <span className="font-mono-num font-medium text-slate-900 dark:text-slate-100">
                    {fixedPct}%
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
                    耐用品
                  </span>
                  <span className="font-mono-num font-medium text-slate-900 dark:text-slate-100">
                    {durablePct}%
                  </span>
                </div>
              </div>

              {summary.dimensionTotals.some(
                (d) => !['daily', 'fixed', 'durable'].includes(d.id)
              ) && (
                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2">
                    自定义统计归属维度分布
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {summary.dimensionTotals.map((dim) => {
                      const cMeta =
                        STAT_DIMENSION_COLORS[dim.colorToken] ||
                        STAT_DIMENSION_COLORS.teal;
                      return (
                        <div
                          key={dim.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-xs"
                        >
                          <span
                            className={`text-[11px] font-medium px-1.5 py-0.5 rounded border truncate ${cMeta.badgeClass}`}
                          >
                            {dim.shortLabel}
                          </span>
                          <span className="font-mono-num font-medium text-slate-900 dark:text-slate-100 shrink-0">
                            {formatCurrency(dim.amount)}{' '}
                            <span className="text-[11px] text-slate-400 dark:text-slate-500">
                              ({dim.count}笔)
                            </span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Subcategory Horizontal Bar Ranking */}
            <div className="mt-6">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
                本期细分科目排行
              </div>
              {topSubCategories.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  当前筛选周期暂无消费记录，
                  <button
                    type="button"
                    onClick={onOpenNewEntry}
                    className="text-blue-600 dark:text-blue-400 font-medium hover:underline ml-1"
                  >
                    立即记一笔
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {topSubCategories.map((item) => {
                    const meta = MAJOR_CATEGORIES[item.majorCategory];
                    const widthPct = Math.max(4, (item.amount / maxSubAmount) * 100);
                    return (
                      <div key={`${item.majorCategory}-${item.subCategory}`} className="space-y-1">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200 min-w-0 truncate">
                            <span className="font-medium truncate">{item.subCategory}</span>
                            <span className="text-slate-400 dark:text-slate-600">·</span>
                            <span className={`${meta.textColor} dark:opacity-90 shrink-0`}>
                              {meta.shortLabel}
                            </span>
                            <span className="text-slate-400 dark:text-slate-600">·</span>
                            <span className="text-slate-500 dark:text-slate-400 shrink-0">
                              {item.count} 笔
                            </span>
                          </div>
                          <span className="font-mono-num font-medium text-slate-900 dark:text-slate-100 shrink-0">
                            {formatCurrency(item.amount)}
                          </span>
                        </div>
                        <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-xs overflow-hidden">
                          <div
                            className="h-full rounded-xs"
                            style={{
                              width: `${widthPct}%`,
                              backgroundColor: meta.color,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Fixed Budget Progress Footer */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-slate-500 dark:text-slate-400">固定周期预算执行：</span>
              <span className={`font-medium ${fixedBudgetState.text}`}>
                {fixedBudgetState.label}
              </span>
            </div>
            <div className="font-mono-num text-slate-700 dark:text-slate-300">
              {formatCurrency(summary.fixedTotal)} / {formatCurrency(summary.fixedBudget)} (
              {Math.round(summary.fixedBudgetRatio * 100)}%)
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Payer, Payment Channel & Account Summary */}
        <div className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-6 flex flex-col justify-between space-y-5">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                付款人与账户渠道统计
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('budgets')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 whitespace-nowrap"
              >
                账户与预算
              </button>
            </div>

            <div className="mt-4 p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">本期累计支出</div>
                <div
                  data-testid="overview-payment-total"
                  className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100 font-mono-num"
                >
                  {formatCurrency(summary.paymentSummary.totalExpense)}
                </div>
              </div>
              <div className="text-right text-xs text-slate-500 dark:text-slate-400">
                <div>已绑定银行卡/账户</div>
                <div className="mt-1 font-mono-num font-medium text-slate-800 dark:text-slate-200">
                  {settings.accounts.length} 个
                </div>
              </div>
            </div>

            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">
                  {settings.partnerA.name} 支付
                </span>
                <span className="font-mono-num font-medium text-slate-900 dark:text-slate-100">
                  {formatCurrency(summary.paymentSummary.paidByA)}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">
                  {settings.partnerB.name} 支付
                </span>
                <span className="font-mono-num font-medium text-slate-900 dark:text-slate-100">
                  {formatCurrency(summary.paymentSummary.paidByB)}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">共同账户支付</span>
                <span className="font-mono-num font-medium text-slate-900 dark:text-slate-100">
                  {formatCurrency(summary.paymentSummary.paidByShared)}
                </span>
              </div>
            </div>

            {summary.paymentSummary.byChannel.length > 0 && (
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  主要支付渠道（微信 / 支付宝 / 银行卡等）
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {summary.paymentSummary.byChannel.slice(0, 4).map((ch) => (
                    <div
                      key={ch.channel}
                      className="px-2.5 py-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded flex items-center justify-between gap-2"
                    >
                      <span className="text-slate-700 dark:text-slate-300 truncate">
                        {ch.icon} {ch.label}
                      </span>
                      <span className="font-mono-num font-medium text-slate-900 dark:text-slate-100 shrink-0">
                        {formatCurrency(ch.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Lock Protection Summary */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                <ShieldCheck className="w-4 h-4 text-slate-700 dark:text-slate-300" />
                记录防误删共锁状态
              </span>
              <span className="font-mono-num text-slate-600 dark:text-slate-400">
                双锁 {summary.dualLockedCount} / 共 {summary.itemCount} 笔
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              当前操作人：
              <strong className="text-slate-800 dark:text-slate-200">
                {activePartner === 'A'
                  ? settings.partnerA.name
                  : settings.partnerB.name}
              </strong>
              。可在下方最近记录或「收支明细」中逐笔确认上锁。
            </p>
          </div>
        </div>
      </div>

      {/* Recent Entries */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              最近消费记录
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              支持快速上锁与合单展开；双方均已确认的记录需协同解锁才可变更
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('ledger')}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 whitespace-nowrap shrink-0"
          >
            管理全部明细
          </button>
        </div>

        {/* Mobile Recent Cards (iPhone 15 Pro / Pro Max) */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
          {sortedRecent.map((exp) => {
            const meta = resolveExpenseMajorCategoryMeta(exp, settings);
            const lockStatus = getLockStatus(exp);
            const actorLocked =
              activePartner === 'A' ? exp.lockByA : exp.lockByB;
            const payerName = getPayerLabel(
              resolveExpensePayer(exp, settings.accounts),
              settings
            );
            const chMeta = getChannelMeta(exp.paymentChannel);
            const accLabel = resolveExpenseAccountLabel(exp, settings);
            const isMerged = Boolean(exp.isMerged);
            const splitItems = exp.splitItems || [];
            const splitStats = getMergedSplitSummary(exp);
            const isExpanded = Boolean(expandedMergedIds[exp.id]);

            return (
              <div key={exp.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-medium text-sm text-slate-900 dark:text-slate-100">
                        {exp.title}
                      </span>
                      {isMerged && (
                        <button
                          type="button"
                          onClick={() => toggleMerged(exp.id)}
                          aria-expanded={isExpanded}
                          className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded"
                        >
                          <Layers className="w-3 h-3" />
                          <span>合单 · {splitStats.splitCount} 笔明细</span>
                          {isExpanded ? (
                            <ChevronDown className="w-3 h-3" />
                          ) : (
                            <ChevronRight className="w-3 h-3" />
                          )}
                        </button>
                      )}
                    </div>
                    {!isMerged && (
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        <span className={meta.textColor}>{meta.shortLabel}</span>
                        <span className="mx-1.5 text-slate-300 dark:text-slate-700">·</span>
                        <span>{exp.subCategory}</span>
                        {exp.purchaseSource && (
                          <>
                            <span className="mx-1.5 text-slate-300 dark:text-slate-700">·</span>
                            <span>{exp.purchaseSource}</span>
                          </>
                        )}
                      </div>
                    )}
                    <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                      <span className="font-mono-num">{exp.date}</span> · {payerName} · {chMeta.icon}{' '}
                      {chMeta.label} · {accLabel}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-num font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {formatCurrency(exp.amount)}
                    </div>
                    <div className="mt-1.5">
                      {lockStatus === 'dual_locked' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400">
                          <Lock className="w-3 h-3" />
                          双锁
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onQuickLock(exp.id, actorLocked ? 'unlock' : 'lock')
                          }
                          className="px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          {actorLocked ? '取消我锁' : '确认上锁'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {isMerged && isExpanded && (
                  <div className="ml-2 pl-3 border-l-2 border-indigo-200 dark:border-indigo-800 space-y-1.5 pt-1">
                    {splitItems.length === 0 ? (
                      <div className="text-xs text-slate-400 dark:text-slate-500 py-1">
                        暂无分单明细，请前往「收支明细」添加明细
                      </div>
                    ) : (
                      splitItems.map((item) => {
                        const childMeta = resolveExpenseMajorCategoryMeta(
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
                            className="flex items-center justify-between gap-2 text-xs py-1"
                          >
                            <div className="min-w-0">
                              <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                                ↳ {item.title}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                <span className={childMeta.textColor}>{childMeta.shortLabel}</span> ·{' '}
                                {item.subCategory} · {getPurchaseSourceLabel(item.purchaseSource)}
                              </div>
                            </div>
                            <span className="font-mono-num font-medium text-slate-900 dark:text-slate-100 shrink-0">
                              {formatCurrency(item.amount)}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {sortedRecent.length === 0 && (
            <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              本月暂无记录
            </div>
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-4">日期</th>
                <th className="py-2.5 px-4">项目与分类</th>
                <th className="py-2.5 px-4">付款信息（付款人 / 渠道账户）</th>
                <th className="py-2.5 px-4">锁定状态</th>
                <th className="py-2.5 px-4 text-right">金额</th>
                <th className="py-2.5 px-4 text-right">快捷操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {sortedRecent.flatMap((exp) => {
                const meta = resolveExpenseMajorCategoryMeta(exp, settings);
                const lockStatus = getLockStatus(exp);
                const actorLocked =
                  activePartner === 'A' ? exp.lockByA : exp.lockByB;
                const payerName = getPayerLabel(
                  resolveExpensePayer(exp, settings.accounts),
                  settings
                );
                const chMeta = getChannelMeta(exp.paymentChannel);
                const accLabel = resolveExpenseAccountLabel(exp, settings);
                const isMerged = Boolean(exp.isMerged);
                const splitItems = exp.splitItems || [];
                const splitStats = getMergedSplitSummary(exp);
                const isExpanded = Boolean(expandedMergedIds[exp.id]);

                const rows = [
                  <tr
                    key={exp.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 font-mono-num whitespace-nowrap">
                      {exp.date}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {exp.title}
                        </span>
                        {isMerged && (
                          <button
                            type="button"
                            onClick={() => toggleMerged(exp.id)}
                            aria-expanded={isExpanded}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded hover:bg-indigo-100 dark:hover:bg-indigo-900/60"
                          >
                            <Layers className="w-3 h-3" />
                            <span>合单 · {splitStats.splitCount} 笔明细</span>
                            {isExpanded ? (
                              <ChevronDown className="w-3 h-3" />
                            ) : (
                              <ChevronRight className="w-3 h-3" />
                            )}
                          </button>
                        )}
                      </div>
                      {!isMerged ? (
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          <span className={meta.textColor}>{meta.shortLabel}</span>
                          <span className="mx-1.5 text-slate-300 dark:text-slate-700">·</span>
                          <span>{exp.subCategory}</span>
                          {exp.purchaseSource && (
                            <>
                              <span className="mx-1.5 text-slate-300 dark:text-slate-700">·</span>
                              <span>来源：{exp.purchaseSource}</span>
                            </>
                          )}
                        </div>
                      ) : (
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          <span>已拆分 {formatCurrency(splitStats.splitSum)}</span>
                          {splitStats.remaining > 0.01 && (
                            <span className="ml-2 text-amber-700 dark:text-amber-400">
                              · 待拆分 {formatCurrency(splitStats.remaining)}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {payerName} · {chMeta.icon} {chMeta.label}
                      </div>
                      <div className="text-slate-400 dark:text-slate-500 mt-0.5">{accLabel}</div>
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      {lockStatus === 'dual_locked' ? (
                        <span className="inline-flex items-center gap-1 font-medium text-slate-900 dark:text-slate-100">
                          <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          双方已锁定
                        </span>
                      ) : lockStatus === 'locked_A' ? (
                        <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
                          <Lock className="w-3.5 h-3.5 text-slate-400" />
                          {settings.partnerA.name}已锁
                        </span>
                      ) : lockStatus === 'locked_B' ? (
                        <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
                          <Lock className="w-3.5 h-3.5 text-slate-400" />
                          {settings.partnerB.name}已锁
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">未锁定</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatCurrency(exp.amount)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {lockStatus === 'dual_locked' ? (
                        <span className="text-xs text-slate-400 dark:text-slate-500">
                          已受共锁保护
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onQuickLock(exp.id, actorLocked ? 'unlock' : 'lock')
                          }
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          {actorLocked ? '取消我方锁定' : '确认上锁'}
                        </button>
                      )}
                    </td>
                  </tr>,
                ];

                if (isMerged && isExpanded) {
                  if (splitItems.length === 0) {
                    rows.push(
                      <tr
                        key={`${exp.id}-empty`}
                        className="bg-slate-50/70 dark:bg-slate-800/30"
                      >
                        <td
                          colSpan={6}
                          className="py-2.5 pl-10 pr-4 text-xs text-slate-500 dark:text-slate-400"
                        >
                          暂无分单明细，请前往「收支明细」添加子商品记录
                        </td>
                      </tr>
                    );
                  } else {
                    for (const item of splitItems) {
                      const childMeta = resolveExpenseMajorCategoryMeta(
                        {
                          majorCategory: item.majorCategory,
                          majorCategoryId: item.majorCategoryId,
                          majorCategoryLabel: item.majorCategoryLabel,
                        },
                        settings
                      );
                      rows.push(
                        <tr
                          key={`${exp.id}-${item.id}`}
                          className="bg-slate-50/60 dark:bg-slate-800/30"
                        >
                          <td className="py-2.5 px-4 text-xs text-slate-400 dark:text-slate-500 font-mono-num">
                            ↳ 明细
                          </td>
                          <td className="py-2.5 px-4" colSpan={3}>
                            <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                              {item.title}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              <span className={childMeta.textColor}>{childMeta.shortLabel}</span>
                              <span className="mx-1.5 text-slate-300 dark:text-slate-700">·</span>
                              <span>{item.subCategory}</span>
                              <span className="mx-1.5 text-slate-300 dark:text-slate-700">·</span>
                              <span>来源：{getPurchaseSourceLabel(item.purchaseSource)}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-num text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                            {formatCurrency(item.amount)}
                          </td>
                          <td className="py-2.5 px-4" />
                        </tr>
                      );
                    }
                  }
                }

                return rows;
              })}
              {sortedRecent.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    本月暂无记录
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
