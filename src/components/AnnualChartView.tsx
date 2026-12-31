import { useMemo, useState } from 'react';
import { ChevronRight, Lock } from 'lucide-react';
import {
  STAT_DIMENSION_COLORS,
  calculateAnnualSummary,
  expandExpensesForStats,
  formatCompactCurrency,
  formatCurrency,
  getAvailableYears,
  getChannelMeta,
  getLockStatus,
  getMajorCategoryIdsByRoles,
  getPayerLabel,
  getPurchaseSourceLabel,
  getYearKey,
  resolveExpenseAccountLabel,
  resolveExpenseMajorCategoryMeta,
  resolveExpensePayer,
} from '../utils/finance';
import type {
  ExpenseRecord,
  HouseholdSettings,
  IncomeRecord,
} from '../types/ledger';

interface AnnualChartViewProps {
  expenses: ExpenseRecord[];
  incomes: IncomeRecord[];
  settings: HouseholdSettings;
  isDark?: boolean;
  onDrillDownToLedger?: (preset: {
    periodKey: string;
    majorIds: string[];
    label: string;
  }) => void;
}

export function AnnualChartView({
  expenses,
  incomes,
  settings,
  isDark = false,
  onDrillDownToLedger,
}: AnnualChartViewProps) {
  const years = useMemo(
    () => getAvailableYears(expenses, incomes),
    [expenses, incomes]
  );
  const [selectedYear, setSelectedYear] = useState(years[0] || '2026');
  const [hiddenDimensionIds, setHiddenDimensionIds] = useState<
    Record<string, boolean>
  >({});
  const [hoveredMonthIndex, setHoveredMonthIndex] = useState<number | null>(null);

  const annual = useMemo(
    () => calculateAnnualSummary(expenses, incomes, selectedYear, settings),
    [expenses, incomes, selectedYear, settings]
  );

  const visibleDimensions = useMemo(
    () => annual.dimensions.filter((d) => !hiddenDimensionIds[d.id]),
    [annual.dimensions, hiddenDimensionIds]
  );

  const allDimensionsVisible =
    visibleDimensions.length === annual.dimensions.length;

  const onlyRoutineVisible = useMemo(() => {
    if (annual.dimensions.length === 0) return false;
    return annual.dimensions.every((d) =>
      d.role === 'durable' ? Boolean(hiddenDimensionIds[d.id]) : !hiddenDimensionIds[d.id]
    );
  }, [annual.dimensions, hiddenDimensionIds]);

  const toggleDimension = (dimId: string) => {
    setHiddenDimensionIds((prev) => ({ ...prev, [dimId]: !prev[dimId] }));
  };

  const handleShowAll = () => {
    setHiddenDimensionIds({});
  };

  const handleOnlyRoutine = () => {
    const next: Record<string, boolean> = {};
    for (const d of annual.dimensions) {
      if (d.role === 'durable') {
        next[d.id] = true;
      }
    }
    setHiddenDimensionIds(next);
  };

  const durableAssetList = useMemo(
    () =>
      expandExpensesForStats(expenses)
        .filter(
          (e) =>
            resolveExpenseMajorCategoryMeta(e, settings).statGroup === 'durable' &&
            getYearKey(e.date) === selectedYear
        )
        .sort((a, b) => b.date.localeCompare(a.date)),
    [expenses, selectedYear, settings]
  );

  const chartMax = useMemo(() => {
    const maxBar = Math.max(
      1000,
      ...annual.months.map((m) =>
        visibleDimensions.reduce(
          (sum, dim) => sum + (m.byDimension[dim.id] || 0),
          0
        )
      )
    );
    const step = maxBar > 12000 ? 4000 : 2000;
    return Math.ceil((maxBar * 1.1) / step) * step;
  }, [annual.months, visibleDimensions]);

  const svgWidth = 860;
  const svgHeight = 320;
  const padLeft = 64;
  const padRight = 24;
  const padTop = 24;
  const padBottom = 38;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;
  const slotW = plotW / 12;
  const barW = Math.min(34, slotW * 0.52);

  const yPos = (val: number) => padTop + plotH - (val / chartMax) * plotH;
  const avgRoutineY = yPos(annual.avgMonthlyRoutine);

  const hoveredMonth =
    hoveredMonthIndex !== null ? annual.months[hoveredMonthIndex] : null;

  const gridLineColor = isDark ? '#334155' : '#E2E8F0';
  const axisTextColor = isDark ? '#94A3B8' : '#64748B';
  const hoverBgColor = isDark ? '#1E293B' : '#F1F5F9';
  const activeMonthColor = isDark ? '#F1F5F9' : '#0F172A';
  const inactiveMonthColor = isDark ? '#475569' : '#94A3B8';
  const baselineColor = isDark ? '#E2E8F0' : '#0F172A';

  const activeMonths = annual.months.filter((m) => m.hasActivity);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header Controls + Annual Principle */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {selectedYear} 年度生活成本与多维度趋势图表（{annual.dimensions.length}类）
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            支持自由勾选下方任意统计维度（包括新增大类维度），单独叠层或剔除对比，真实评估每月常规生活开销（合单明细已按各自品类拆分计入）。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
            <button
              type="button"
              onClick={handleShowAll}
              className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                allDimensionsVisible
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              全部显示 ({annual.dimensions.length}类)
            </button>
            <button
              type="button"
              onClick={handleOnlyRoutine}
              className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                onlyRoutineVisible && !allDimensionsVisible
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              仅日常维持（剔除剥离项）
            </button>
          </div>

          <select
            aria-label="选择统计年份"
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="px-3 py-2 text-base sm:text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono-num"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y} 年
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Annual 4-KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-4">
        <button
          type="button"
          data-testid="annual-card-avg-routine"
          onClick={() =>
            onDrillDownToLedger?.({
              periodKey: `RANGE:${selectedYear}-01-01~${selectedYear}-12-31`,
              majorIds: getMajorCategoryIdsByRoles(['daily', 'fixed'], settings),
              label: `${selectedYear}年日常维持成本`,
            })
          }
          className="w-full text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-xs active:scale-[0.99] rounded-lg p-4 sm:p-5 transition-all cursor-pointer group focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-slate-400/25"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>月均日常维持成本（剔除剥离项）</span>
            <span className="inline-flex items-center gap-0.5 text-slate-400 dark:text-slate-500 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors shrink-0">
              <span>明细</span>
              <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </div>
          <div
            data-testid="annual-avg-routine"
            className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono-num"
          >
            {formatCurrency(annual.avgMonthlyRoutine)}
          </div>
          <div className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            按 {annual.activeMonthCount} 个活跃共居月平均，其中纯日常{' '}
            <span className="font-mono-num text-teal-700 dark:text-teal-400">
              {formatCurrency(annual.avgMonthlyDaily)}
            </span>
          </div>
        </button>

        <button
          type="button"
          data-testid="annual-card-total-routine"
          onClick={() =>
            onDrillDownToLedger?.({
              periodKey: `RANGE:${selectedYear}-01-01~${selectedYear}-12-31`,
              majorIds: getMajorCategoryIdsByRoles(['daily', 'fixed'], settings),
              label: `${selectedYear}年日常维持总支出`,
            })
          }
          className="w-full text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-300 dark:hover:border-teal-700/80 hover:shadow-xs active:scale-[0.99] rounded-lg p-4 sm:p-5 transition-all cursor-pointer group focus:outline-none focus:ring-2 focus:ring-teal-500/20"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>年度日常维持总支出</span>
            <span className="inline-flex items-center gap-0.5 text-slate-400 dark:text-slate-500 group-hover:text-teal-700 dark:group-hover:text-teal-300 transition-colors shrink-0">
              <span>明细</span>
              <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono-num">
            {formatCurrency(annual.totalRoutine)}
          </div>
          <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            日常 {formatCurrency(annual.totalDaily)} · 固定{' '}
            {formatCurrency(annual.totalFixed)}
          </div>
        </button>

        <button
          type="button"
          data-testid="annual-card-total-durable"
          onClick={() =>
            onDrillDownToLedger?.({
              periodKey: `RANGE:${selectedYear}-01-01~${selectedYear}-12-31`,
              majorIds: getMajorCategoryIdsByRoles(['durable'], settings),
              label: `${selectedYear}年一次性购置及耐用品`,
            })
          }
          className="w-full text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-300 dark:hover:border-amber-700/80 hover:shadow-xs active:scale-[0.99] rounded-lg p-4 sm:p-5 transition-all cursor-pointer group focus:outline-none focus:ring-2 focus:ring-amber-500/20"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>年度独立剥离支出（含耐用品等）</span>
            <span className="inline-flex items-center gap-0.5 text-amber-700 dark:text-amber-400 font-medium shrink-0">
              <span>明细</span>
              <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </div>
          <div
            data-testid="annual-total-durable"
            className="mt-2 text-2xl font-bold text-amber-700 dark:text-amber-400 font-mono-num"
          >
            {formatCurrency(annual.totalDurable)}
          </div>
          <div className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            若计入月均总开销将虚增至{' '}
            <span className="font-mono-num text-slate-800 dark:text-slate-200">
              {formatCurrency(annual.avgMonthlyTotalWithDurables)}
            </span>
          </div>
        </button>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">年度总收入与净结余</div>
          <div className="mt-2 text-2xl font-bold text-emerald-700 dark:text-emerald-400 font-mono-num">
            {formatCurrency(annual.totalIncome - annual.totalOutflow)}
          </div>
          <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            总收入 {formatCurrency(annual.totalIncome)} · 总支出{' '}
            {formatCurrency(annual.totalOutflow)}
          </div>
        </div>
      </div>

      {/* Annual 12-Month Stacked Bar & Baseline Chart */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-6">
        <div className="flex flex-col gap-3 mb-4">
          {/* Interactive Multi-Category Checkboxes */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
              勾选图表显示维度：
            </span>
            {annual.dimensions.map((dim) => {
              const isVisible = !hiddenDimensionIds[dim.id];
              return (
                <label
                  key={dim.id}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs cursor-pointer select-none transition-colors ${
                    isVisible
                      ? 'border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800/80 text-slate-800 dark:text-slate-100 font-medium'
                      : 'border-dashed border-slate-200 dark:border-slate-800 bg-transparent text-slate-400 dark:text-slate-500 opacity-70 hover:opacity-100'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isVisible}
                    onChange={() => toggleDimension(dim.id)}
                    aria-label={`在年度图表中显示${dim.displayName}`}
                    className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 accent-slate-900 dark:accent-slate-200"
                  />
                  <span
                    className="w-2.5 h-2.5 rounded-xs inline-block shrink-0"
                    style={{ backgroundColor: dim.colorHex }}
                  />
                  <span>{dim.displayName}</span>
                  <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                    ({formatCompactCurrency(dim.total)})
                  </span>
                </label>
              );
            })}
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 ml-1">
              <span className="w-4 border-t-2 border-dashed border-slate-700 dark:border-slate-300 inline-block" />
              月均日常维持基线 ({formatCurrency(annual.avgMonthlyRoutine)})
            </span>
          </div>

          {/* Hover / Active Month Inspector */}
          <div className="text-xs font-mono-num text-slate-700 dark:text-slate-300 min-h-[1.25rem]">
            {hoveredMonth ? (
              <span>
                {hoveredMonth.month}：
                {visibleDimensions.length > 0
                  ? visibleDimensions
                      .map(
                        (d) =>
                          `${d.displayName} ${formatCurrency(
                            hoveredMonth.byDimension[d.id] || 0
                          )}`
                      )
                      .join(' · ')
                  : '未勾选支出维度'}
                {' · '}收入 {formatCurrency(hoveredMonth.income)}
              </span>
            ) : (
              <span className="text-slate-400 dark:text-slate-500">
                点击或悬停柱状图可查看单月明细
              </span>
            )}
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full min-w-[600px] h-auto select-none"
            role="img"
            aria-label={`${selectedYear}年度12个月各统计维度对比柱状图`}
            data-testid="annual-svg-chart"
          >
            {/* Horizontal grid lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
              const val = Math.round(chartMax * tick);
              const y = yPos(val);
              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={svgWidth - padRight}
                    y2={y}
                    stroke={gridLineColor}
                    strokeWidth="1"
                  />
                  <text
                    x={padLeft - 10}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="11"
                    fill={axisTextColor}
                    className="font-mono-num"
                  >
                    {formatCompactCurrency(val)}
                  </text>
                </g>
              );
            })}

            {/* Stacked bars for 12 months across checked dimensions */}
            {annual.months.map((m, i) => {
              const cx = padLeft + i * slotW + slotW / 2;
              const x = cx - barW / 2;
              const baseBottom = padTop + plotH;
              const isHovered = hoveredMonthIndex === i;

              let currentBottomY = baseBottom;
              const segments = visibleDimensions.map((dim, idx) => {
                const amt = m.byDimension[dim.id] || 0;
                const segH = (amt / chartMax) * plotH;
                const segY = currentBottomY - segH;
                currentBottomY = segY;
                const isTop = idx === visibleDimensions.length - 1;
                return {
                  id: dim.id,
                  colorHex: dim.colorHex,
                  segH,
                  segY,
                  isTop,
                };
              });

              return (
                <g
                  key={m.month}
                  onMouseEnter={() => setHoveredMonthIndex(i)}
                  onMouseLeave={() => setHoveredMonthIndex(null)}
                  onClick={() =>
                    setHoveredMonthIndex((prev) => (prev === i ? null : i))
                  }
                  className="cursor-pointer"
                >
                  {/* Hover column highlight */}
                  <rect
                    x={padLeft + i * slotW + 2}
                    y={padTop}
                    width={slotW - 4}
                    height={plotH}
                    fill={isHovered ? hoverBgColor : 'transparent'}
                    rx="4"
                  />

                  {segments.map((seg) =>
                    seg.segH > 0 ? (
                      <rect
                        key={seg.id}
                        x={x}
                        y={seg.segY}
                        width={barW}
                        height={seg.segH}
                        fill={seg.colorHex}
                        rx={seg.isTop ? '2' : undefined}
                      />
                    ) : null
                  )}

                  {/* Month X-axis label */}
                  <text
                    x={cx}
                    y={baseBottom + 20}
                    textAnchor="middle"
                    fontSize="12"
                    fill={m.hasActivity ? activeMonthColor : inactiveMonthColor}
                    fontWeight={m.hasActivity ? '600' : '400'}
                  >
                    {m.monthLabel}
                  </text>
                </g>
              );
            })}

            {/* Routine monthly average reference line */}
            {annual.avgMonthlyRoutine > 0 && (
              <line
                x1={padLeft}
                y1={avgRoutineY}
                x2={svgWidth - padRight}
                y2={avgRoutineY}
                stroke={baselineColor}
                strokeWidth="1.5"
                strokeDasharray="5 4"
              />
            )}
          </svg>
        </div>

        {/* Monthly breakdown: Mobile cards */}
        <div className="md:hidden mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          {activeMonths.map((m) => (
            <div
              key={m.month}
              className="p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-md space-y-1.5 text-xs"
            >
              <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-slate-100">
                <span>{m.month}</span>
                <span className="font-mono-num">总支出 {formatCurrency(m.total)}</span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono-num text-[11px]">
                {annual.dimensions.map((dim) => {
                  const val = m.byDimension[dim.id] || 0;
                  const cMeta =
                    STAT_DIMENSION_COLORS[dim.colorToken] ||
                    STAT_DIMENSION_COLORS.teal;
                  return (
                    <div key={dim.id} className={cMeta.textClass}>
                      {dim.displayName} {val > 0 ? formatCurrency(val) : '—'}
                    </div>
                  );
                })}
                <div className="text-slate-800 dark:text-slate-200 font-medium">
                  日常维持 {formatCurrency(m.routine)}
                </div>
                <div className="text-emerald-700 dark:text-emerald-400">
                  收入 {formatCurrency(m.income)}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Monthly breakdown table (Desktop) */}
        <div className="hidden md:block mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2 px-3">月份</th>
                {annual.dimensions.map((dim) => (
                  <th key={dim.id} className="py-2 px-3 text-right whitespace-nowrap">
                    {dim.displayName}
                  </th>
                ))}
                <th className="py-2 px-3 text-right whitespace-nowrap">日常维持合计</th>
                <th className="py-2 px-3 text-right whitespace-nowrap">总支出</th>
                <th className="py-2 px-3 text-right whitespace-nowrap">收入</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-num">
              {activeMonths.map((m) => (
                <tr key={m.month} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 px-3 font-sans font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {m.month}
                  </td>
                  {annual.dimensions.map((dim) => {
                    const val = m.byDimension[dim.id] || 0;
                    const cMeta =
                      STAT_DIMENSION_COLORS[dim.colorToken] ||
                      STAT_DIMENSION_COLORS.teal;
                    return (
                      <td
                        key={dim.id}
                        className={`py-2.5 px-3 text-right whitespace-nowrap ${cMeta.textClass}`}
                      >
                        {val > 0 ? formatCurrency(val) : '—'}
                      </td>
                    );
                  })}
                  <td className="py-2.5 px-3 text-right font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {formatCurrency(m.routine)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {formatCurrency(m.total)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                    {formatCurrency(m.income)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Durable / Isolated Asset Register */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {selectedYear} 年独立剥离与耐用品大件台账
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              独立归档床垫、家电及自定义独立剥离维度的支出（含合单内拆出的明细），不干扰月度日常消费统计
            </p>
          </div>
          <span className="text-xs font-mono-num font-semibold text-amber-700 dark:text-amber-400 shrink-0">
            合计 {formatCurrency(annual.totalDurable)} ({durableAssetList.length} 件)
          </span>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
          {durableAssetList.map((item) => {
            const lockStatus = getLockStatus(item);
            const payerName = getPayerLabel(
              resolveExpensePayer(item, settings.accounts),
              settings
            );
            const chMeta = getChannelMeta(item.paymentChannel);
            const accLabel = resolveExpenseAccountLabel(item, settings);
            const majorMeta = resolveExpenseMajorCategoryMeta(item, settings);
            const sourceLabel = getPurchaseSourceLabel(item.purchaseSource);
            return (
              <div key={item.id} className="p-4 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-sm text-slate-900 dark:text-slate-100">
                      {item.title}
                    </div>
                    <div className={`text-xs mt-0.5 ${majorMeta.textColor}`}>
                      {majorMeta.shortLabel} · {item.subCategory} · 来源：{sourceLabel}
                    </div>
                    <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                      <span className="font-mono-num">{item.date}</span> · {payerName} · {chMeta.icon}{' '}
                      {chMeta.label} · {accLabel}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-num font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {formatCurrency(item.amount)}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {lockStatus === 'dual_locked'
                        ? '🔒 双方已锁'
                        : lockStatus === 'unlocked'
                          ? '未锁定'
                          : '单方已锁'}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          {durableAssetList.length === 0 && (
            <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              该年份暂无独立剥离/耐用品购置记录
            </div>
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-4">消费日期</th>
                <th className="py-2.5 px-4">项目名称</th>
                <th className="py-2.5 px-4">分类与来源</th>
                <th className="py-2.5 px-4">付款信息（付款人 / 渠道账户）</th>
                <th className="py-2.5 px-4">锁定状态</th>
                <th className="py-2.5 px-4 text-right">金额</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {durableAssetList.map((item) => {
                const lockStatus = getLockStatus(item);
                const payerName = getPayerLabel(
                  resolveExpensePayer(item, settings.accounts),
                  settings
                );
                const chMeta = getChannelMeta(item.paymentChannel);
                const accLabel = resolveExpenseAccountLabel(item, settings);
                const majorMeta = resolveExpenseMajorCategoryMeta(item, settings);
                const sourceLabel = getPurchaseSourceLabel(item.purchaseSource);
                return (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 font-mono-num whitespace-nowrap">
                      {item.date}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                      {item.title}
                      {item.notes && (
                        <span className="block text-xs font-normal text-slate-400 dark:text-slate-500 mt-0.5">
                          {item.notes}
                        </span>
                      )}
                    </td>
                    <td className={`py-3 px-4 text-xs whitespace-nowrap ${majorMeta.textColor}`}>
                      <div>
                        {majorMeta.shortLabel} · {item.subCategory}
                      </div>
                      <div className="text-slate-400 dark:text-slate-500 mt-0.5">
                        来源：{sourceLabel}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {payerName} · {chMeta.icon} {chMeta.label}
                      </div>
                      <div className="text-slate-400 dark:text-slate-500 mt-0.5">{accLabel}</div>
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      {lockStatus === 'dual_locked' ? (
                        <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-400 font-medium">
                          <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          双方已锁定
                        </span>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">
                          {lockStatus === 'unlocked' ? '未锁定' : '单方已锁'}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatCurrency(item.amount)}
                    </td>
                  </tr>
                );
              })}
              {durableAssetList.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    该年份暂无独立剥离/耐用品购置记录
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
