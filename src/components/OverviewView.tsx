import {
  ArrowRight,
  Lock,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  MAJOR_CATEGORIES,
  calculatePeriodSummary,
  formatCurrency,
  getChannelMeta,
  getLockStatus,
  getMonthKey,
  getPayerLabel,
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
      ? { label: '已超预算', text: 'text-red-700', bar: 'bg-red-600' }
      : summary.dailyBudgetRatio >= 0.85
        ? { label: '接近上限', text: 'text-amber-700', bar: 'bg-amber-500' }
        : { label: '预算内', text: 'text-teal-700', bar: 'bg-teal-600' };

  const fixedBudgetState =
    summary.fixedBudgetRatio > 1
      ? { label: '超出预估', text: 'text-red-700', bar: 'bg-red-600' }
      : { label: '正常范围', text: 'text-indigo-700', bar: 'bg-indigo-600' };

  const topSubCategories = summary.subCategoryTotals.slice(0, 7);
  const maxSubAmount = Math.max(1, ...topSubCategories.map((s) => s.amount));

  return (
    <div className="space-y-6">
      {/* Separation Principle Banner (Quiet editorial strip, no left border gimmick) */}
      <div className="bg-white border border-slate-200 rounded-lg px-5 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            日常维持成本与一次性耐用品分离核算
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            日常餐饮买菜、固定房租水电与床垫家电等耐用品独立统计，避免大件采购月份扭曲家庭真实生活成本。
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-600 shrink-0">
          <span>
            本期日常维持{' '}
            <strong className="font-mono-num text-slate-900">
              {formatCurrency(summary.routineLivingTotal)}
            </strong>
          </span>
          <span aria-hidden="true" className="text-slate-300">
            /
          </span>
          <span>
            一次性耐用品{' '}
            <strong className="font-mono-num text-amber-700">
              {formatCurrency(summary.durableTotal)}
            </strong>
          </span>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: True Routine Living Cost */}
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>日常维持成本（不含耐用品）</span>
            <span className="text-slate-400">日常 + 固定</span>
          </div>
          <div
            data-testid="kpi-routine-living"
            className="mt-2 text-2xl font-bold tracking-tight text-slate-900 font-mono-num"
          >
            {formatCurrency(summary.routineLivingTotal)}
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span>日常 {formatCurrency(summary.dailyTotal)}</span>
            <span>固定 {formatCurrency(summary.fixedTotal)}</span>
          </div>
        </div>

        {/* KPI 2: Pure Daily Living */}
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>纯日常消费（餐饮/买菜/日用）</span>
            <span className={`font-medium ${dailyBudgetState.text}`}>
              {dailyBudgetState.label}
            </span>
          </div>
          <div
            data-testid="kpi-daily-cost"
            className="mt-2 text-2xl font-bold tracking-tight text-teal-700 font-mono-num"
          >
            {formatCurrency(summary.dailyTotal)}
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full ${dailyBudgetState.bar} transition-all`}
                style={{ width: `${Math.min(100, summary.dailyBudgetRatio * 100)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500 font-mono-num">
              <span>预算 {formatCurrency(summary.dailyBudget)}</span>
              <span>{Math.round(summary.dailyBudgetRatio * 100)}%</span>
            </div>
          </div>
        </div>

        {/* KPI 3: One-Time & Durables */}
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>一次性购置及耐用品</span>
            <span className="text-amber-700 font-medium">独立剥离</span>
          </div>
          <div
            data-testid="kpi-durable-cost"
            className="mt-2 text-2xl font-bold tracking-tight text-amber-700 font-mono-num"
          >
            {formatCurrency(summary.durableTotal)}
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>总现金流支出</span>
            <span className="font-mono-num text-slate-800">
              {formatCurrency(summary.grandTotalOutflow)}
            </span>
          </div>
        </div>

        {/* KPI 4: Income & Net Savings */}
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>家庭收入与净结余</span>
            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
              {summary.totalNetSavings >= 0 ? (
                <TrendingUp className="w-3.5 h-3.5" />
              ) : (
                <TrendingDown className="w-3.5 h-3.5 text-red-600" />
              )}
              <span>储蓄率 {summary.savingsRate}%</span>
            </span>
          </div>
          <div
            data-testid="kpi-net-savings"
            className="mt-2 text-2xl font-bold tracking-tight text-slate-900 font-mono-num"
          >
            {formatCurrency(summary.totalNetSavings)}
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>收入 {formatCurrency(summary.incomeTotal)}</span>
            <span className="text-emerald-700 font-mono-num">
              常规结余 {formatCurrency(summary.routineNetSavings)}
            </span>
          </div>
        </div>
      </div>

      {/* Main 2-Column Analytical Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Left 7 Cols: Three-Class Structure & Subcategory Breakdown */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between space-y-6">
          <div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  三大支出结构占比与预算执行
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  清晰对照日常消耗、固定租住账单与耐用品购置比例
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('annual')}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap shrink-0"
              >
                <span>查看年度趋势</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Stacked Composition Bar */}
            <div className="mt-5">
              <div className="h-3 w-full bg-slate-100 rounded-md overflow-hidden flex">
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
              <div className="mt-3 grid grid-cols-3 gap-3 text-xs">
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                  <span className="flex items-center gap-1.5 text-slate-700">
                    <span className="w-2.5 h-2.5 rounded-xs bg-teal-600 inline-block" />
                    日常消费
                  </span>
                  <span className="font-mono-num font-medium text-slate-900">
                    {dailyPct}%
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                  <span className="flex items-center gap-1.5 text-slate-700">
                    <span className="w-2.5 h-2.5 rounded-xs bg-indigo-600 inline-block" />
                    固定周期
                  </span>
                  <span className="font-mono-num font-medium text-slate-900">
                    {fixedPct}%
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                  <span className="flex items-center gap-1.5 text-slate-700">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
                    耐用品
                  </span>
                  <span className="font-mono-num font-medium text-slate-900">
                    {durablePct}%
                  </span>
                </div>
              </div>
            </div>

            {/* Subcategory Horizontal Bar Ranking */}
            <div className="mt-6">
              <div className="text-xs font-medium text-slate-500 mb-3">
                本期细分科目排行
              </div>
              {topSubCategories.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-500">
                  当前筛选周期暂无消费记录，
                  <button
                    type="button"
                    onClick={onOpenNewEntry}
                    className="text-blue-600 font-medium hover:underline ml-1"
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
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2 text-slate-800">
                            <span className="font-medium">{item.subCategory}</span>
                            <span className="text-slate-400">·</span>
                            <span className={meta.textColor}>{meta.shortLabel}</span>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-500">{item.count} 笔</span>
                          </div>
                          <span className="font-mono-num font-medium text-slate-900">
                            {formatCurrency(item.amount)}
                          </span>
                        </div>
                        <div className="h-2 w-full bg-slate-100 rounded-xs overflow-hidden">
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
          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-slate-500">固定周期预算执行：</span>
              <span className={`font-medium ${fixedBudgetState.text}`}>
                {fixedBudgetState.label}
              </span>
            </div>
            <div className="font-mono-num text-slate-700">
              {formatCurrency(summary.fixedTotal)} / {formatCurrency(summary.fixedBudget)} (
              {Math.round(summary.fixedBudgetRatio * 100)}%)
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Payer, Payment Channel & Account Summary */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between space-y-5">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                付款人与账户渠道统计
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('budgets')}
                className="text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap"
              >
                账户与预算
              </button>
            </div>

            <div className="mt-4 p-4 bg-slate-50 border border-slate-200 rounded-md flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-slate-500">本期累计支出</div>
                <div
                  data-testid="overview-payment-total"
                  className="mt-1 text-lg font-semibold text-slate-900 font-mono-num"
                >
                  {formatCurrency(summary.paymentSummary.totalExpense)}
                </div>
              </div>
              <div className="text-right text-xs text-slate-500">
                <div>已绑定银行卡/账户</div>
                <div className="mt-1 font-mono-num font-medium text-slate-800">
                  {settings.accounts.length} 个
                </div>
              </div>
            </div>

            <div className="mt-4 divide-y divide-slate-100 text-xs">
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-600">{settings.partnerA.name} 支付</span>
                <span className="font-mono-num font-medium text-slate-900">
                  {formatCurrency(summary.paymentSummary.paidByA)}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-600">{settings.partnerB.name} 支付</span>
                <span className="font-mono-num font-medium text-slate-900">
                  {formatCurrency(summary.paymentSummary.paidByB)}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-600">共同账户支付</span>
                <span className="font-mono-num font-medium text-slate-900">
                  {formatCurrency(summary.paymentSummary.paidByShared)}
                </span>
              </div>
            </div>

            {summary.paymentSummary.byChannel.length > 0 && (
              <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
                <div className="text-xs font-medium text-slate-500">
                  主要支付渠道（微信 / 支付宝 / 银行卡等）
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {summary.paymentSummary.byChannel.slice(0, 4).map((ch) => (
                    <div
                      key={ch.channel}
                      className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded flex items-center justify-between gap-2"
                    >
                      <span className="text-slate-700 truncate">
                        {ch.icon} {ch.label}
                      </span>
                      <span className="font-mono-num font-medium text-slate-900 shrink-0">
                        {formatCurrency(ch.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Lock Protection Summary */}
          <div className="pt-4 border-t border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-medium text-slate-800">
                <ShieldCheck className="w-4 h-4 text-slate-700" />
                记录防误删共锁状态
              </span>
              <span className="font-mono-num text-slate-600">
                双锁 {summary.dualLockedCount} / 共 {summary.itemCount} 笔
              </span>
            </div>
            <p className="text-xs text-slate-500">
              当前操作人：
              <strong className="text-slate-800">
                {activePartner === 'A'
                  ? settings.partnerA.name
                  : settings.partnerB.name}
              </strong>
              。可在下方最近记录或「收支明细」中逐笔确认上锁。
            </p>
          </div>
        </div>
      </div>

      {/* Recent Entries Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">最近消费记录</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              支持快速上锁；双方均已确认的记录需协同解锁才可变更
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('ledger')}
            className="text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap"
          >
            管理全部明细
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">日期</th>
                <th className="py-2.5 px-4">项目与分类</th>
                <th className="py-2.5 px-4">付款信息（付款人 / 渠道账户）</th>
                <th className="py-2.5 px-4">锁定状态</th>
                <th className="py-2.5 px-4 text-right">金额</th>
                <th className="py-2.5 px-4 text-right">快捷操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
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
                return (
                  <tr key={exp.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-xs text-slate-500 font-mono-num whitespace-nowrap">
                      {exp.date}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{exp.title}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        <span className={meta.textColor}>{meta.shortLabel}</span>
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span>{exp.subCategory}</span>
                        {exp.purchaseSource && (
                          <>
                            <span className="mx-1.5 text-slate-300">·</span>
                            <span>来源：{exp.purchaseSource}</span>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      <div className="font-medium text-slate-800">
                        {payerName} · {chMeta.icon} {chMeta.label}
                      </div>
                      <div className="text-slate-400 mt-0.5">{accLabel}</div>
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      {lockStatus === 'dual_locked' ? (
                        <span className="inline-flex items-center gap-1 font-medium text-slate-900">
                          <Lock className="w-3.5 h-3.5 text-amber-600" />
                          双方已锁定
                        </span>
                      ) : lockStatus === 'locked_A' ? (
                        <span className="inline-flex items-center gap-1 text-slate-700">
                          <Lock className="w-3.5 h-3.5 text-slate-400" />
                          {settings.partnerA.name}已锁
                        </span>
                      ) : lockStatus === 'locked_B' ? (
                        <span className="inline-flex items-center gap-1 text-slate-700">
                          <Lock className="w-3.5 h-3.5 text-slate-400" />
                          {settings.partnerB.name}已锁
                        </span>
                      ) : (
                        <span className="text-slate-400">未锁定</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-medium text-slate-900 whitespace-nowrap">
                      {formatCurrency(exp.amount)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {lockStatus === 'dual_locked' ? (
                        <span className="text-xs text-slate-400">已受共锁保护</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onQuickLock(exp.id, actorLocked ? 'unlock' : 'lock')
                          }
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap"
                        >
                          {actorLocked ? '取消我方锁定' : '确认上锁'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {sortedRecent.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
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
