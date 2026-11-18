import { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import {
  calculatePaymentSummary,
  calculatePeriodSummary,
  expandExpensesForStats,
  formatCurrency,
  getMonthKey,
  getPayerLabel,
  resolveExpenseMajorCategoryMeta,
} from '../utils/finance';
import type {
  ExpenseRecord,
  HouseholdSettings,
  IncomeRecord,
  PaymentAccount,
} from '../types/ledger';
import { AccountManager } from './AccountManager';

interface BudgetAccountsViewProps {
  expenses: ExpenseRecord[];
  incomes: IncomeRecord[];
  settings: HouseholdSettings;
  selectedMonth: string;
  onSaveBudgets: (budgets: HouseholdSettings['budgets']) => Promise<void>;
  onAddAccount: (payload: Omit<PaymentAccount, 'id'>) => Promise<PaymentAccount>;
  onUpdateAccount: (
    id: string,
    payload: Omit<PaymentAccount, 'id'>
  ) => Promise<PaymentAccount>;
  onDeleteAccount: (id: string) => Promise<void>;
}

export function BudgetAccountsView({
  expenses,
  incomes,
  settings,
  selectedMonth,
  onSaveBudgets,
  onAddAccount,
  onUpdateAccount,
  onDeleteAccount,
}: BudgetAccountsViewProps) {
  const [dailyBudget, setDailyBudget] = useState(
    String(settings.budgets.dailyBudget)
  );
  const [fixedBudget, setFixedBudget] = useState(
    String(settings.budgets.fixedBudget)
  );
  const [durableAnnualBudget, setDurableAnnualBudget] = useState(
    String(settings.budgets.durableAnnualBudget)
  );
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    setDailyBudget(String(settings.budgets.dailyBudget));
    setFixedBudget(String(settings.budgets.fixedBudget));
    setDurableAnnualBudget(String(settings.budgets.durableAnnualBudget));
  }, [settings.budgets]);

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

  const expandedMonthExpenses = expandExpensesForStats(monthExpenses);
  const expandedAllExpenses = expandExpensesForStats(expenses);

  const routinePayment = calculatePaymentSummary(
    expandedMonthExpenses.filter(
      (e) => resolveExpenseMajorCategoryMeta(e, settings).statGroup !== 'durable'
    ),
    settings.accounts
  );
  const durablePayment = calculatePaymentSummary(
    expandedMonthExpenses.filter(
      (e) => resolveExpenseMajorCategoryMeta(e, settings).statGroup === 'durable'
    ),
    settings.accounts
  );
  const allTimePayment = calculatePaymentSummary(
    expandedAllExpenses,
    settings.accounts
  );

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedToast(false);
    try {
      await onSaveBudgets({
        ...settings.budgets,
        dailyBudget: Math.max(0, Number(dailyBudget) || 0),
        fixedBudget: Math.max(0, Number(fixedBudget) || 0),
        durableAnnualBudget: Math.max(0, Number(durableAnnualBudget) || 0),
      });
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const payerSummaryRows = [
    {
      label: '本期日常维持（日常 + 固定）',
      data: routinePayment,
      highlight: 'text-slate-900 dark:text-slate-100',
    },
    {
      label: '本期一次性耐用品购置',
      data: durablePayment,
      highlight: 'text-amber-800 dark:text-amber-400',
    },
    {
      label: '本期全部消费合并',
      data: summary.paymentSummary,
      highlight: 'text-slate-900 dark:text-slate-100 font-semibold',
      tinted: true,
    },
    {
      label: `起租至今全部累计（${settings.moveInDate} 起）`,
      data: allTimePayment,
      highlight: 'text-slate-600 dark:text-slate-300',
    },
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Top: Full-width 3-column Budget Config */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              分项预算基准设置
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              日常消费预算与固定账单预算按月管控，耐用品按年度专项额度规划，互不混淆。
            </p>
          </div>
          {savedToast && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
              <CheckCircle2 className="w-4 h-4" />
              预算已更新
            </span>
          )}
        </div>

        <form onSubmit={handleSaveBudget} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="budget-daily"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                月度「日常消费」预算 (元/月)
              </label>
              <input
                id="budget-daily"
                type="number"
                min="0"
                step="100"
                value={dailyBudget}
                onChange={(e) => setDailyBudget(e.target.value)}
                className="w-full px-3 py-2 text-base sm:text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md font-mono-num"
              />
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                当前周期已支出 {formatCurrency(summary.dailyTotal)}（
                {Math.round(summary.dailyBudgetRatio * 100)}%）
              </p>
            </div>

            <div>
              <label
                htmlFor="budget-fixed"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                月度「固定周期账单」预估 (元/月)
              </label>
              <input
                id="budget-fixed"
                type="number"
                min="0"
                step="100"
                value={fixedBudget}
                onChange={(e) => setFixedBudget(e.target.value)}
                className="w-full px-3 py-2 text-base sm:text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md font-mono-num"
              />
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                当前周期已支出 {formatCurrency(summary.fixedTotal)}（
                {Math.round(summary.fixedBudgetRatio * 100)}%）
              </p>
            </div>

            <div>
              <label
                htmlFor="budget-durable"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                年度「一次性耐用品」专项额度 (元/年)
              </label>
              <input
                id="budget-durable"
                type="number"
                min="0"
                step="500"
                value={durableAnnualBudget}
                onChange={(e) => setDurableAnnualBudget(e.target.value)}
                className="w-full px-3 py-2 text-base sm:text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md font-mono-num"
              />
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                不计入月度日常预算考核
              </p>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto px-4 py-2 text-sm font-medium text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-md hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50 whitespace-nowrap"
            >
              {saving ? '保存中...' : '保存预算标准'}
            </button>
          </div>
        </form>
      </div>

      {/* Middle: Payer Breakdown */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-6 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            付款人与共同账户支出汇总
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            清晰记录每一笔是由谁支付或由共同账户支付，区分日常维持支出与耐用品购置（合单明细已分别计入）。
          </p>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden space-y-2.5">
          {payerSummaryRows.map((row) => (
            <div
              key={row.label}
              className={`p-3.5 rounded-md border border-slate-200 dark:border-slate-700 space-y-2 ${
                row.tinted
                  ? 'bg-slate-50 dark:bg-slate-800/70'
                  : 'bg-white dark:bg-slate-900'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className={`font-medium ${row.highlight}`}>{row.label}</span>
                <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                  {formatCurrency(row.data.totalExpense)}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                <div>
                  <div className="text-slate-400 dark:text-slate-500 truncate">
                    {settings.partnerA.name}
                  </div>
                  <div className="font-mono-num text-slate-700 dark:text-slate-200 mt-0.5">
                    {formatCurrency(row.data.paidByA)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400 dark:text-slate-500 truncate">
                    {settings.partnerB.name}
                  </div>
                  <div className="font-mono-num text-slate-700 dark:text-slate-200 mt-0.5">
                    {formatCurrency(row.data.paidByB)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400 dark:text-slate-500">共同账户</div>
                  <div className="font-mono-num text-slate-700 dark:text-slate-200 mt-0.5">
                    {formatCurrency(row.data.paidByShared)}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 whitespace-nowrap">统计范围</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">总金额</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">
                  {settings.partnerA.name} 支付
                </th>
                <th className="py-3 px-4 text-right whitespace-nowrap">
                  {settings.partnerB.name} 支付
                </th>
                <th className="py-3 px-4 text-right whitespace-nowrap">共同账户支付</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-900 dark:text-slate-100">
              {payerSummaryRows.map((row) => (
                <tr
                  key={row.label}
                  className={
                    row.tinted
                      ? 'bg-slate-50/80 dark:bg-slate-800/40 font-semibold'
                      : ''
                  }
                >
                  <td className={`py-3.5 px-4 font-medium whitespace-nowrap ${row.highlight}`}>
                    {row.label}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono-num whitespace-nowrap">
                    {formatCurrency(row.data.totalExpense)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono-num whitespace-nowrap">
                    {formatCurrency(row.data.paidByA)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono-num whitespace-nowrap">
                    {formatCurrency(row.data.paidByB)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono-num whitespace-nowrap">
                    {formatCurrency(row.data.paidByShared)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Channel & Account Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 pt-2">
          <div className="border border-slate-200 dark:border-slate-700 rounded-md p-4">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-3">
              本期支付渠道统计（微信 / 支付宝 / 银行卡等）
            </h3>
            {summary.paymentSummary.byChannel.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-slate-500 py-4 text-center">
                当前周期暂无支付数据
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {summary.paymentSummary.byChannel.map((ch) => (
                  <div key={ch.channel} className="py-2 flex items-center justify-between">
                    <span className="text-slate-700 dark:text-slate-300">
                      {ch.icon} {ch.label}
                      <span className="text-slate-400 dark:text-slate-500 ml-1.5">
                        ({ch.count} 笔)
                      </span>
                    </span>
                    <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                      {formatCurrency(ch.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border border-slate-200 dark:border-slate-700 rounded-md p-4">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-3">
              本期各银行卡 / 付款账户消费统计
            </h3>
            {summary.paymentSummary.byAccount.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-slate-500 py-4 text-center">
                当前周期暂无账户数据
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {summary.paymentSummary.byAccount.map((acc) => (
                  <div
                    key={acc.accountId}
                    className="py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 truncate">
                      <span className="text-slate-800 dark:text-slate-200 font-medium">
                        {acc.icon} {acc.accountName}
                      </span>
                      <span className="text-slate-400 dark:text-slate-500 ml-1.5">
                        · {getPayerLabel(acc.owner, settings)} · {acc.count} 笔
                      </span>
                    </div>
                    <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                      {formatCurrency(acc.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom: Account Manager */}
      <AccountManager
        settings={settings}
        onAddAccount={onAddAccount}
        onUpdateAccount={onUpdateAccount}
        onDeleteAccount={onDeleteAccount}
      />
    </div>
  );
}
