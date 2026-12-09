import { useMemo, useState } from 'react';
import {
  CalendarRange,
  Droplets,
  Flame,
  Fuel,
  Lock,
  PlugZap,
  Plus,
  Zap,
} from 'lucide-react';
import {
  UTILITY_ENERGY_SERIES,
  calculateUtilityEnergyMonthlySummary,
  classifyUtilityEnergyExpense,
  expandExpensesForStats,
  formatCompactCurrency,
  formatCurrency,
  getChannelMeta,
  getDefaultUtilityMonthRange,
  getMonthKey,
  getPayerLabel,
  getSelectableUtilityMonths,
  isDualLocked,
  resolveExpenseAccountLabel,
  resolveExpensePayer,
  shiftMonthKey,
  type UtilityEnergySeriesId,
} from '../utils/finance';
import type {
  ExpenseRecord,
  HouseholdSettings,
  IncomeRecord,
} from '../types/ledger';

interface UtilityEnergyViewProps {
  expenses: ExpenseRecord[];
  incomes: IncomeRecord[];
  settings: HouseholdSettings;
  isDark?: boolean;
  onOpenNewEntry?: () => void;
}

const SERIES_ICONS: Record<UtilityEnergySeriesId, typeof Droplets> = {
  water: Droplets,
  electricity: Zap,
  gas: Flame,
  fuel: Fuel,
  ev_charging: PlugZap,
};

export function UtilityEnergyView({
  expenses,
  incomes,
  settings,
  isDark = false,
  onOpenNewEntry,
}: UtilityEnergyViewProps) {
  const selectableMonths = useMemo(
    () => getSelectableUtilityMonths(expenses, incomes),
    [expenses, incomes]
  );

  const defaultRange = useMemo(
    () => getDefaultUtilityMonthRange(expenses, settings),
    [expenses, settings]
  );

  const [customRange, setCustomRange] = useState<{
    startMonth: string;
    endMonth: string;
  } | null>(null);

  const activeStartMonth = customRange?.startMonth || defaultRange.startMonth;
  const activeEndMonth = customRange?.endMonth || defaultRange.endMonth;

  const [hiddenSeries, setHiddenSeries] = useState<
    Partial<Record<UtilityEnergySeriesId, boolean>>
  >({});
  const [showTotalLine, setShowTotalLine] = useState(false);
  const [hoveredMonthIndex, setHoveredMonthIndex] = useState<number | null>(null);
  const [pinnedMonthIndex, setPinnedMonthIndex] = useState<number | null>(null);
  const [detailFilter, setDetailFilter] = useState<UtilityEnergySeriesId | 'all'>(
    'all'
  );

  // Compute earliest & latest matched utility months for quick-range buttons
  const matchedBounds = useMemo(() => {
    const expanded = expandExpensesForStats(expenses);
    let earliest: string | null = null;
    let latest: string | null = null;
    for (const exp of expanded) {
      if (!classifyUtilityEnergyExpense(exp, settings)) continue;
      const mk = getMonthKey(exp.date);
      if (!/^\d{4}-\d{2}$/.test(mk)) continue;
      if (!earliest || mk < earliest) earliest = mk;
      if (!latest || mk > latest) latest = mk;
    }
    return { earliest, latest };
  }, [expenses, settings]);

  // Anchor month for "近6个月 / 近12个月" quick ranges: latest matched month or current month
  const quickRangeAnchorEnd = useMemo(() => {
    const nowMonth = new Date().toISOString().slice(0, 7);
    if (matchedBounds.latest && matchedBounds.latest > nowMonth) {
      return matchedBounds.latest;
    }
    return matchedBounds.latest || nowMonth;
  }, [matchedBounds.latest]);

  const summary = useMemo(
    () =>
      calculateUtilityEnergyMonthlySummary(
        expenses,
        { startMonth: activeStartMonth, endMonth: activeEndMonth },
        settings
      ),
    [expenses, activeStartMonth, activeEndMonth, settings]
  );

  const applyRange = (nextStart: string, nextEnd: string) => {
    const start = nextStart <= nextEnd ? nextStart : nextEnd;
    const end = nextStart <= nextEnd ? nextEnd : nextStart;
    setCustomRange({ startMonth: start, endMonth: end });
    setPinnedMonthIndex(null);
    setHoveredMonthIndex(null);
  };

  const handleStartMonthChange = (nextStart: string) => {
    if (nextStart > activeEndMonth) {
      applyRange(nextStart, nextStart);
    } else {
      applyRange(nextStart, activeEndMonth);
    }
  };

  const handleEndMonthChange = (nextEnd: string) => {
    if (nextEnd < activeStartMonth) {
      applyRange(nextEnd, nextEnd);
    } else {
      applyRange(activeStartMonth, nextEnd);
    }
  };

  const recent6Start = shiftMonthKey(quickRangeAnchorEnd, -5);
  const recent12Start = shiftMonthKey(quickRangeAnchorEnd, -11);
  const isRecent6 =
    activeStartMonth === recent6Start && activeEndMonth === quickRangeAnchorEnd;
  const isRecent12 =
    activeStartMonth === recent12Start && activeEndMonth === quickRangeAnchorEnd;
  const isAllMatchedRange =
    Boolean(matchedBounds.earliest && matchedBounds.latest) &&
    activeStartMonth === matchedBounds.earliest &&
    activeEndMonth === matchedBounds.latest;

  const visibleSeries = useMemo(
    () => summary.series.filter((s) => !hiddenSeries[s.id]),
    [summary.series, hiddenSeries]
  );

  const allVisible = visibleSeries.length === summary.series.length;
  const onlyHomeVisible = useMemo(
    () =>
      summary.series.every((s) =>
        s.group === 'home' ? !hiddenSeries[s.id] : Boolean(hiddenSeries[s.id])
      ),
    [summary.series, hiddenSeries]
  );
  const onlyVehicleVisible = useMemo(
    () =>
      summary.series.every((s) =>
        s.group === 'vehicle'
          ? !hiddenSeries[s.id]
          : Boolean(hiddenSeries[s.id])
      ),
    [summary.series, hiddenSeries]
  );

  const toggleSeries = (id: UtilityEnergySeriesId) => {
    setHiddenSeries((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const applyPreset = (preset: 'all' | 'home' | 'vehicle') => {
    if (preset === 'all') {
      setHiddenSeries({});
      return;
    }
    const next: Partial<Record<UtilityEnergySeriesId, boolean>> = {};
    for (const s of UTILITY_ENERGY_SERIES) {
      if (s.group !== preset) {
        next[s.id] = true;
      }
    }
    setHiddenSeries(next);
  };

  const safePinnedIndex =
    pinnedMonthIndex !== null && pinnedMonthIndex < summary.months.length
      ? pinnedMonthIndex
      : null;
  const safeHoveredIndex =
    hoveredMonthIndex !== null && hoveredMonthIndex < summary.months.length
      ? hoveredMonthIndex
      : null;
  const activeMonthIndex =
    safeHoveredIndex !== null ? safeHoveredIndex : safePinnedIndex;
  const inspectedMonth =
    activeMonthIndex !== null ? summary.months[activeMonthIndex] : null;

  const chartMax = useMemo(() => {
    let peak = 0;
    for (const m of summary.months) {
      let visibleSum = 0;
      for (const s of visibleSeries) {
        const val = m.bySeries[s.id] || 0;
        if (val > peak) peak = val;
        visibleSum += val;
      }
      if (showTotalLine && visibleSum > peak) {
        peak = visibleSum;
      }
    }
    if (peak <= 0) return 500;
    const raw = peak * 1.15;
    const step =
      raw <= 200
        ? 40
        : raw <= 500
          ? 100
          : raw <= 1200
            ? 200
            : raw <= 3000
              ? 500
              : 1000;
    return Math.ceil(raw / step) * step;
  }, [summary.months, visibleSeries, showTotalLine]);

  // Dynamic SVG geometry supporting 1..60 months smoothly (including cross-year spans)
  const monthCount = summary.months.length;
  const padLeft = 64;
  const padRight = 30;
  const padTop = 26;
  const padBottom = 38;
  const svgWidth = Math.max(
    860,
    padLeft + padRight + Math.max(1, monthCount - 1) * 66
  );
  const svgHeight = 320;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;
  const stepX = monthCount > 1 ? plotW / (monthCount - 1) : 0;

  const xPos = (monthIdx: number) =>
    monthCount <= 1 ? padLeft + plotW / 2 : padLeft + monthIdx * stepX;
  const yPos = (val: number) => padTop + plotH - (val / chartMax) * plotH;

  const gridLineColor = isDark ? '#334155' : '#E2E8F0';
  const axisTextColor = isDark ? '#94A3B8' : '#64748B';
  const yearDividerColor = isDark ? '#475569' : '#CBD5E1';
  const crosshairColor = isDark ? '#64748B' : '#94A3B8';
  const hoverBandColor = isDark
    ? 'rgba(30,41,59,0.75)'
    : 'rgba(241,245,249,0.85)';
  const pointHaloBg = isDark ? '#0F172A' : '#FFFFFF';
  const activeMonthColor = isDark ? '#F1F5F9' : '#0F172A';
  const inactiveMonthColor = isDark ? '#475569' : '#94A3B8';
  const totalLineColor = isDark ? '#E2E8F0' : '#334155';

  const activeMonths = useMemo(
    () => summary.months.filter((m) => m.hasActivity),
    [summary.months]
  );

  const filteredMatchedItems = useMemo(() => {
    if (detailFilter === 'all') return summary.matchedItems;
    return summary.matchedItems.filter((item) => item.seriesId === detailFilter);
  }, [summary.matchedItems, detailFilter]);

  const seriesColorMap = useMemo(
    () =>
      new Map(
        UTILITY_ENERGY_SERIES.map((s) => [
          s.id,
          { hex: isDark ? s.darkColorHex : s.colorHex, meta: s },
        ])
      ),
    [isDark]
  );

  const totalLinePoints = useMemo(() => {
    if (!showTotalLine || visibleSeries.length === 0 || monthCount <= 1) {
      return '';
    }
    return summary.months
      .map((m, idx) => {
        const sum = visibleSeries.reduce(
          (acc, s) => acc + (m.bySeries[s.id] || 0),
          0
        );
        return `${xPos(idx).toFixed(1)},${yPos(sum).toFixed(1)}`;
      })
      .join(' ');
  }, [showTotalLine, visibleSeries, summary.months, chartMax, monthCount, plotW]);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header + Cross-Year Custom Period Selector */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {summary.periodLabel} 水电燃气与加油充电月度趋势（共 {summary.monthCount} 个月）
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              仅统计「固定及周期性支出」下的水费、电费、燃气费、加油、充电五项分类（含合单内对应子明细），支持任意跨年自定义月份区间对比。
            </p>
          </div>

          <div
            className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-md self-start lg:self-auto"
            role="group"
            aria-label="能源分组预设"
          >
            <button
              type="button"
              onClick={() => applyPreset('all')}
              className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                allVisible
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              全部 5 项
            </button>
            <button
              type="button"
              onClick={() => applyPreset('home')}
              className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                onlyHomeVisible
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              仅水电燃气
            </button>
            <button
              type="button"
              onClick={() => applyPreset('vehicle')}
              className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                onlyVehicleVisible
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              仅加油充电
            </button>
          </div>
        </div>

        {/* Custom Cross-Year Month Range Bar */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
              <CalendarRange className="w-3.5 h-3.5 text-slate-400" />
              <span>自定义周期</span>
            </span>
            <div className="flex items-center gap-1.5">
              <select
                value={activeStartMonth}
                onChange={(e) => handleStartMonthChange(e.target.value)}
                aria-label="选择开始月份"
                data-testid="utility-start-month"
                className="px-2.5 py-1.5 text-xs font-mono-num font-medium bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200"
              >
                {selectableMonths.map((mk) => (
                  <option key={mk} value={mk}>
                    {mk}
                  </option>
                ))}
              </select>
              <span className="text-xs text-slate-400 dark:text-slate-500">至</span>
              <select
                value={activeEndMonth}
                onChange={(e) => handleEndMonthChange(e.target.value)}
                aria-label="选择结束月份"
                data-testid="utility-end-month"
                className="px-2.5 py-1.5 text-xs font-mono-num font-medium bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200"
              >
                {selectableMonths.map((mk) => (
                  <option key={mk} value={mk}>
                    {mk}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Quick Cross-Year Presets */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => applyRange(recent6Start, quickRangeAnchorEnd)}
              className={`px-2.5 py-1 rounded-md border transition-colors whitespace-nowrap ${
                isRecent6
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100 font-medium'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              近 6 个月
            </button>
            <button
              type="button"
              onClick={() => applyRange(recent12Start, quickRangeAnchorEnd)}
              className={`px-2.5 py-1 rounded-md border transition-colors whitespace-nowrap ${
                isRecent12
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100 font-medium'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              近 12 个月
            </button>
            {matchedBounds.earliest && matchedBounds.latest && (
              <button
                type="button"
                onClick={() =>
                  applyRange(matchedBounds.earliest!, matchedBounds.latest!)
                }
                className={`px-2.5 py-1 rounded-md border transition-colors whitespace-nowrap ${
                  isAllMatchedRange
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100 font-medium'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                全部有账单月份
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 5-Item Period Summary Strip (click any item to toggle its line) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        {summary.series.map((item) => {
          const Icon = SERIES_ICONS[item.id];
          const isChecked = !hiddenSeries[item.id];
          const peakLabel = item.maxMonth
            ? summary.spansMultipleYears
              ? item.maxMonth
              : `${item.maxMonth.slice(5)}月`
            : null;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => toggleSeries(item.id)}
              aria-pressed={isChecked}
              className={`text-left bg-white dark:bg-slate-900 border rounded-lg p-3.5 sm:p-4 transition-all ${
                isChecked
                  ? 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  : 'border-slate-200/70 dark:border-slate-800/70 opacity-55 hover:opacity-80'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${item.swatchClass}`}
                  />
                  <span>{item.label}</span>
                </span>
                <Icon className={`w-3.5 h-3.5 shrink-0 ${item.textClass}`} />
              </div>

              <div className="mt-2 text-lg sm:text-xl font-bold font-mono-num text-slate-900 dark:text-slate-100">
                {formatCurrency(item.total)}
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                <span>
                  {item.activeMonthCount > 0
                    ? `月均 ${formatCurrency(item.avgMonthly)}`
                    : '周期内无账单'}
                </span>
                <span>{item.count} 笔</span>
              </div>

              <div className="mt-1 text-[11px] text-slate-400 dark:text-slate-500 font-mono-num truncate">
                {peakLabel
                  ? `峰值 ${peakLabel} (${formatCurrency(item.maxAmount)})`
                  : item.group === 'home'
                    ? '固定周期 · 居家'
                    : '固定周期 · 用车'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Monthly Multi-Series Line Chart */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              月度支出折线对比（{summary.startMonth} – {summary.endMonth}）
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-num">
              周期五项合计 {formatCurrency(summary.grandTotal)}（水电燃{' '}
              {formatCurrency(summary.homeTotal)} · 油电{' '}
              {formatCurrency(summary.vehicleTotal)}）
            </p>
          </div>

          {/* Series Checkboxes + Total Line Toggle */}
          <div
            className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300"
            role="group"
            aria-label="勾选折线图显示项目"
          >
            {summary.series.map((s) => {
              const checked = !hiddenSeries[s.id];
              return (
                <label
                  key={s.id}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border cursor-pointer select-none transition-colors ${
                    checked
                      ? 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100'
                      : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 line-through'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSeries(s.id)}
                    aria-label={`显示${s.label}折线`}
                    className="w-3.5 h-3.5 rounded accent-slate-900 dark:accent-slate-200"
                  />
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${s.swatchClass}`}
                  />
                  <span className="font-medium whitespace-nowrap">{s.label}</span>
                </label>
              );
            })}

            <label
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border cursor-pointer select-none transition-colors ${
                showTotalLine
                  ? 'bg-slate-100 dark:bg-slate-800 border-slate-400 dark:border-slate-500 text-slate-900 dark:text-slate-100'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
              }`}
            >
              <input
                type="checkbox"
                checked={showTotalLine}
                onChange={() => setShowTotalLine((v) => !v)}
                aria-label="显示已选项月度合计虚线"
                className="w-3.5 h-3.5 rounded accent-slate-900 dark:accent-slate-200"
              />
              <span className="w-3 border-t-2 border-dashed border-slate-600 dark:border-slate-300" />
              <span className="whitespace-nowrap">月度合计线</span>
            </label>
          </div>
        </div>

        {/* Interactive Month Inspector Strip */}
        <div
          data-testid="utility-month-inspector"
          className="min-h-9 mb-3 px-3 py-2 bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 rounded-md flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs"
        >
          {inspectedMonth ? (
            <>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-semibold font-mono-num text-slate-900 dark:text-slate-100">
                  {inspectedMonth.month}
                  {safePinnedIndex === inspectedMonth.monthIndex && '（已锁定查看）'}
                </span>
                {visibleSeries.map((s) => (
                  <span key={s.id} className="inline-flex items-center gap-1 font-mono-num">
                    <span className={`w-2 h-2 rounded-full ${s.swatchClass}`} />
                    <span className="text-slate-500 dark:text-slate-400">{s.label}</span>
                    <span className="font-medium text-slate-800 dark:text-slate-100">
                      {formatCurrency(inspectedMonth.bySeries[s.id])}
                    </span>
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-3 font-mono-num">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  所选合计{' '}
                  {formatCurrency(
                    visibleSeries.reduce(
                      (sum, s) => sum + (inspectedMonth.bySeries[s.id] || 0),
                      0
                    )
                  )}
                </span>
                {safePinnedIndex !== null && (
                  <button
                    type="button"
                    onClick={() => setPinnedMonthIndex(null)}
                    className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 underline underline-offset-2"
                  >
                    取消锁定
                  </button>
                )}
              </div>
            </>
          ) : (
            <span className="text-slate-500 dark:text-slate-400">
              将鼠标悬停或点击图表任意月份，查看当月水电燃气与加油充电明细金额（点击可锁定月份，便于手机端查看）。
            </span>
          )}
        </div>

        {/* SVG Line Chart Container */}
        {visibleSeries.length === 0 ? (
          <div className="py-14 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-md">
            当前未勾选任何展示项目，请点击上方「水费 / 电费 / 燃气 / 加油 / 充电」复选框启用折线。
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className={`w-full h-auto select-none ${
                monthCount > 18
                  ? 'min-w-[1280px]'
                  : monthCount > 12
                    ? 'min-w-[920px]'
                    : 'min-w-[600px]'
              }`}
              role="img"
              data-testid="utility-energy-line-chart"
              aria-label={`${summary.periodLabel}水电燃气与加油充电月度折线图`}
              onMouseLeave={() => setHoveredMonthIndex(null)}
            >
              {/* Horizontal Y-Axis Gridlines */}
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const val = chartMax * ratio;
                const y = yPos(val);
                return (
                  <g key={ratio}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={svgWidth - padRight}
                      y2={y}
                      stroke={gridLineColor}
                      strokeWidth={1}
                    />
                    <text
                      x={padLeft - 10}
                      y={y + 4}
                      textAnchor="end"
                      fontSize={11}
                      fill={axisTextColor}
                      className="font-mono-num"
                    >
                      {formatCompactCurrency(val)}
                    </text>
                  </g>
                );
              })}

              {/* Year Boundary Divider when spanning across years (e.g. 2026-12 -> 2027-01) */}
              {summary.spansMultipleYears &&
                summary.months.map((m, idx) => {
                  if (idx === 0) return null;
                  const prevYear = summary.months[idx - 1].month.slice(0, 4);
                  const curYear = m.month.slice(0, 4);
                  if (curYear === prevYear) return null;
                  const divX = (xPos(idx - 1) + xPos(idx)) / 2;
                  return (
                    <g key={`year-div-${curYear}`}>
                      <line
                        x1={divX}
                        y1={padTop}
                        x2={divX}
                        y2={padTop + plotH}
                        stroke={yearDividerColor}
                        strokeWidth={1}
                        strokeDasharray="3 3"
                      />
                      <text
                        x={divX + 6}
                        y={padTop + 12}
                        fontSize={10}
                        fontWeight={600}
                        fill={axisTextColor}
                        className="font-mono-num"
                      >
                        {curYear}年
                      </text>
                    </g>
                  );
                })}

              {/* Active Month Highlight Band + Crosshair */}
              {activeMonthIndex !== null && (
                <g>
                  {monthCount > 1 && (
                    <rect
                      x={Math.max(padLeft, xPos(activeMonthIndex) - stepX / 2)}
                      y={padTop}
                      width={
                        activeMonthIndex === 0 || activeMonthIndex === monthCount - 1
                          ? stepX / 2
                          : stepX
                      }
                      height={plotH}
                      fill={hoverBandColor}
                    />
                  )}
                  <line
                    x1={xPos(activeMonthIndex)}
                    y1={padTop}
                    x2={xPos(activeMonthIndex)}
                    y2={padTop + plotH}
                    stroke={crosshairColor}
                    strokeWidth={1.25}
                    strokeDasharray="4 3"
                  />
                </g>
              )}

              {/* Optional Dashed Monthly Total Line */}
              {showTotalLine && totalLinePoints && (
                <polyline
                  fill="none"
                  stroke={totalLineColor}
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={totalLinePoints}
                  opacity={0.85}
                />
              )}

              {/* Individual Utility/Energy Series Polylines */}
              {visibleSeries.map((s) => {
                const strokeColor = isDark ? s.darkColorHex : s.colorHex;
                const points =
                  monthCount > 1
                    ? summary.months
                        .map(
                          (m, idx) =>
                            `${xPos(idx).toFixed(1)},${yPos(m.bySeries[s.id] || 0).toFixed(1)}`
                        )
                        .join(' ')
                    : '';

                return (
                  <g key={s.id} data-series={s.id}>
                    {points && (
                      <polyline
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={2.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={points}
                      />
                    )}
                    {summary.months.map((m, idx) => {
                      const val = m.bySeries[s.id] || 0;
                      const cx = xPos(idx);
                      const cy = yPos(val);
                      const isActive = activeMonthIndex === idx;
                      const hasValue = val > 0;
                      return (
                        <circle
                          key={m.month}
                          cx={cx}
                          cy={cy}
                          r={isActive ? 5.2 : hasValue ? 3.8 : 2.3}
                          fill={hasValue || isActive ? strokeColor : pointHaloBg}
                          stroke={isActive ? pointHaloBg : strokeColor}
                          strokeWidth={isActive ? 2 : 1.5}
                        />
                      );
                    })}
                  </g>
                );
              })}

              {/* Optional Total Line Dot on Active Month */}
              {showTotalLine && activeMonthIndex !== null && (
                <circle
                  cx={xPos(activeMonthIndex)}
                  cy={yPos(
                    visibleSeries.reduce(
                      (sum, s) =>
                        sum +
                        (summary.months[activeMonthIndex].bySeries[s.id] || 0),
                      0
                    )
                  )}
                  r={4.5}
                  fill={totalLineColor}
                  stroke={pointHaloBg}
                  strokeWidth={2}
                />
              )}

              {/* X-Axis Month Labels & Full-Column Interactive Hit Zones */}
              {summary.months.map((m, idx) => {
                const cx = xPos(idx);
                const isActive = activeMonthIndex === idx;
                const hitX =
                  monthCount <= 1
                    ? padLeft
                    : idx === 0
                      ? padLeft
                      : cx - stepX / 2;
                const hitW =
                  monthCount <= 1
                    ? plotW
                    : idx === 0 || idx === monthCount - 1
                      ? stepX / 2
                      : stepX;

                return (
                  <g key={m.month}>
                    <text
                      x={cx}
                      y={svgHeight - 12}
                      textAnchor="middle"
                      fontSize={11}
                      fontWeight={isActive || m.hasActivity ? 600 : 400}
                      fill={
                        isActive || m.hasActivity
                          ? activeMonthColor
                          : inactiveMonthColor
                      }
                      className="font-mono-num"
                    >
                      {m.label}
                    </text>

                    <rect
                      x={hitX}
                      y={padTop}
                      width={hitW}
                      height={plotH + padBottom}
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredMonthIndex(idx)}
                      onClick={() =>
                        setPinnedMonthIndex((prev) => (prev === idx ? null : idx))
                      }
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </div>

      {/* Monthly Breakdown Section: Mobile Cards + Desktop Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {summary.periodLabel} 各月水电与能源明细表
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              仅列出所选周期内产生账单的月份（共 {summary.activeMonthCount} 个月），点击行可在上方折线图锁定对应月份。
            </p>
          </div>
          {summary.activeMonthCount > 0 && (
            <span className="text-xs font-mono-num text-slate-600 dark:text-slate-300">
              有账单月均 {formatCurrency(summary.avgMonthlyTotal)}
            </span>
          )}
        </div>

        {activeMonths.length === 0 ? (
          <div className="px-5 py-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {summary.periodLabel} 内暂无匹配的固定周期水电与能源账单
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              仅统计归类在「固定及周期性支出」下的「水费、电费、燃气费、加油、充电」五项子分类记录（包含合单分拆子明细）。
            </p>
            {onOpenNewEntry && (
              <button
                type="button"
                onClick={onOpenNewEntry}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-md hover:bg-slate-800 dark:hover:bg-white transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>记一笔固定周期能耗账单</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {activeMonths.map((m) => (
                <div
                  key={m.month}
                  className="p-4 space-y-2.5"
                  onClick={() => setPinnedMonthIndex(m.monthIndex)}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100">
                      {m.month}
                    </span>
                    <span className="text-sm font-bold font-mono-num text-slate-900 dark:text-slate-100">
                      {formatCurrency(m.total)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                    {UTILITY_ENERGY_SERIES.map((s) => {
                      const val = m.bySeries[s.id];
                      return (
                        <div
                          key={s.id}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                            <span
                              className={`w-2 h-2 rounded-full ${s.swatchClass}`}
                            />
                            <span>{s.label}</span>
                          </span>
                          <span
                            className={`font-mono-num ${
                              val > 0
                                ? 'font-medium text-slate-800 dark:text-slate-200'
                                : 'text-slate-400 dark:text-slate-600'
                            }`}
                          >
                            {val > 0 ? formatCurrency(val) : '—'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop High-Density Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4">月份</th>
                    {UTILITY_ENERGY_SERIES.map((s) => (
                      <th key={s.id} className="py-2.5 px-3 text-right">
                        <span className="inline-flex items-center justify-end gap-1.5">
                          <span className={`w-2 h-2 rounded-full ${s.swatchClass}`} />
                          <span>{s.label}</span>
                        </span>
                      </th>
                    ))}
                    <th className="py-2.5 px-4 text-right">当月合计</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {activeMonths.map((m) => (
                    <tr
                      key={m.month}
                      onMouseEnter={() => setHoveredMonthIndex(m.monthIndex)}
                      onMouseLeave={() => setHoveredMonthIndex(null)}
                      onClick={() =>
                        setPinnedMonthIndex((prev) =>
                          prev === m.monthIndex ? null : m.monthIndex
                        )
                      }
                      className={`cursor-pointer transition-colors ${
                        activeMonthIndex === m.monthIndex
                          ? 'bg-slate-50 dark:bg-slate-800/70'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-2.5 px-4 font-mono-num font-medium text-slate-900 dark:text-slate-100">
                        {m.month}
                      </td>
                      {UTILITY_ENERGY_SERIES.map((s) => {
                        const val = m.bySeries[s.id];
                        return (
                          <td
                            key={s.id}
                            className={`py-2.5 px-3 text-right font-mono-num ${
                              val > 0
                                ? 'text-slate-800 dark:text-slate-200 font-medium'
                                : 'text-slate-400 dark:text-slate-600'
                            }`}
                          >
                            {val > 0 ? formatCurrency(val) : '—'}
                          </td>
                        );
                      })}
                      <td className="py-2.5 px-4 text-right font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                        {formatCurrency(m.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-950/60 text-xs font-semibold">
                    <td className="py-2.5 px-4 text-slate-700 dark:text-slate-200">
                      周期合计
                    </td>
                    {summary.series.map((s) => (
                      <td
                        key={s.id}
                        className="py-2.5 px-3 text-right font-mono-num text-slate-800 dark:text-slate-200"
                      >
                        {formatCurrency(s.total)}
                      </td>
                    ))}
                    <td className="py-2.5 px-4 text-right font-mono-num text-slate-900 dark:text-slate-100">
                      {formatCurrency(summary.grandTotal)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Matched Records Register for Verification */}
      {summary.matchedItems.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                已归集账单核对（{filteredMatchedItems.length} 笔）
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                仅包含「固定及周期性支出」下的水费、电费、燃气费、加油、充电五项子分类记录。
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDetailFilter('all')}
                className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                  detailFilter === 'all'
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100 font-medium'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                全部 ({summary.matchedItems.length})
              </button>
              {summary.series.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setDetailFilter(s.id)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border transition-colors ${
                    detailFilter === s.id
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100 font-medium'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${s.swatchClass}`} />
                  <span>
                    {s.label} ({s.count})
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredMatchedItems.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-400 dark:text-slate-500">
                该分项在 {summary.periodLabel} 暂无已匹配账单。
              </div>
            ) : (
              filteredMatchedItems.map(({ expense, seriesId, seriesLabel }) => {
                const colorInfo = seriesColorMap.get(seriesId);
                const payer = resolveExpensePayer(expense, settings.accounts);
                const channel = getChannelMeta(expense.paymentChannel);
                const accountLabel = resolveExpenseAccountLabel(expense, settings);
                const locked = isDualLocked(expense);

                return (
                  <div
                    key={expense.id}
                    className="px-4 sm:px-5 py-3 flex items-start sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                          {expense.date}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-medium ${colorInfo?.meta.textClass || ''}`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${colorInfo?.meta.swatchClass || ''}`}
                          />
                          {seriesLabel}
                        </span>
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {expense.title}
                        </span>
                        {locked && (
                          <Lock
                            className="w-3 h-3 text-slate-400 dark:text-slate-500 shrink-0"
                            aria-label="双方共锁"
                          />
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>固定周期 · {expense.subCategory}</span>
                        <span>·</span>
                        <span>
                          {getPayerLabel(payer, settings)} · {channel.icon}{' '}
                          {channel.label}
                        </span>
                        <span className="hidden sm:inline">·</span>
                        <span className="hidden sm:inline truncate">
                          {accountLabel}
                        </span>
                      </div>
                    </div>

                    <div className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100 shrink-0">
                      {formatCurrency(expense.amount)}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
