import { useEffect, useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Image as ImageIcon, X } from 'lucide-react';
import { ledgerApi } from '../api/client';
import { renderExportChartPng } from '../utils/exportChart';
import {
  expandExpensesForStats,
  filterExpensesByGranularity,
  filterIncomesByGranularity,
  formatCurrency,
  generateExpensesCsv,
  getAvailableYears,
  getIsoWeekKey,
  getPeriodLabel,
  getWeekRange,
  parsePeriodFilter,
  resolveExpenseMajorCategoryMeta,
  type ExportGranularity,
} from '../utils/finance';
import type {
  ExpenseRecord,
  HouseholdSettings,
  IncomeRecord,
} from '../types/ledger';

interface ExportModalProps {
  open: boolean;
  expenses: ExpenseRecord[];
  incomes: IncomeRecord[];
  settings: HouseholdSettings;
  defaultMonth: string;
  onClose: () => void;
  onToast: (text: string, type?: 'info' | 'error') => void;
}

const GRANULARITY_OPTIONS: Array<{ id: ExportGranularity; label: string }> = [
  { id: 'day', label: '按每日' },
  { id: 'week', label: '按星期' },
  { id: 'month', label: '按月份' },
  { id: 'year', label: '按年度' },
  { id: 'custom', label: '自定义周期' },
  { id: 'all', label: '全部记录' },
];

export function ExportModal({
  open,
  expenses,
  incomes,
  settings,
  defaultMonth,
  onClose,
  onToast,
}: ExportModalProps) {
  const today = new Date().toISOString().slice(0, 10);
  const initialParsed = parsePeriodFilter(defaultMonth);
  const currentMonth =
    initialParsed.kind === 'month'
      ? initialParsed.month
      : initialParsed.kind === 'day'
        ? initialParsed.date.slice(0, 7)
        : initialParsed.kind === 'range'
          ? initialParsed.start.slice(0, 7)
          : today.slice(0, 7);
  const currentYear = currentMonth.slice(0, 4);
  const currentWeek = getIsoWeekKey(today);

  const [granularity, setGranularity] = useState<ExportGranularity>('month');
  const [dayTarget, setDayTarget] = useState(today);
  const [weekTarget, setWeekTarget] = useState(currentWeek);
  const [monthTarget, setMonthTarget] = useState(currentMonth);
  const [yearTarget, setYearTarget] = useState(currentYear);
  const [customStart, setCustomStart] = useState(`${currentMonth}-01`);
  const [customEnd, setCustomEnd] = useState(today);
  const [exportingXlsx, setExportingXlsx] = useState(false);

  const years = useMemo(
    () => getAvailableYears(expenses, incomes),
    [expenses, incomes]
  );

  useEffect(() => {
    if (!open) return;
    const parsed = parsePeriodFilter(defaultMonth);
    if (parsed.kind === 'day') {
      setGranularity('day');
      setDayTarget(parsed.date);
      setMonthTarget(parsed.date.slice(0, 7));
      setYearTarget(parsed.date.slice(0, 4));
      setCustomStart(parsed.date);
      setCustomEnd(parsed.date);
    } else if (parsed.kind === 'range') {
      setGranularity('custom');
      setCustomStart(parsed.start);
      setCustomEnd(parsed.end);
      setMonthTarget(parsed.start.slice(0, 7));
      setYearTarget(parsed.start.slice(0, 4));
    } else if (parsed.kind === 'all') {
      setGranularity('all');
    } else if (parsed.kind === 'month') {
      setGranularity('month');
      setMonthTarget(parsed.month);
      setYearTarget(parsed.month.slice(0, 4));
      setCustomStart(`${parsed.month}-01`);
      const [y, m] = parsed.month.split('-').map(Number);
      if (y && m) {
        const lastDay = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
        setCustomEnd(lastDay);
      }
    }
  }, [open, defaultMonth]);

  const activeTarget = useMemo(() => {
    if (granularity === 'day') return dayTarget;
    if (granularity === 'week') return weekTarget;
    if (granularity === 'month') return monthTarget;
    if (granularity === 'year') return yearTarget;
    if (granularity === 'custom') return `${customStart}~${customEnd}`;
    return 'all';
  }, [
    granularity,
    dayTarget,
    weekTarget,
    monthTarget,
    yearTarget,
    customStart,
    customEnd,
  ]);

  const matchedExpenses = useMemo(
    () => filterExpensesByGranularity(expenses, granularity, activeTarget),
    [expenses, granularity, activeTarget]
  );

  const matchedIncomes = useMemo(
    () => filterIncomesByGranularity(incomes, granularity, activeTarget),
    [incomes, granularity, activeTarget]
  );

  const chartPng = useMemo(() => {
    if (!open) return '';
    return renderExportChartPng(
      matchedExpenses,
      matchedIncomes,
      settings,
      granularity,
      activeTarget
    );
  }, [open, matchedExpenses, matchedIncomes, settings, granularity, activeTarget]);

  if (!open) return null;

  const periodLabel = getPeriodLabel(granularity, activeTarget);
  const weekRange = granularity === 'week' ? getWeekRange(weekTarget) : null;

  const expandedPreviewExpenses = expandExpensesForStats(matchedExpenses);
  const dailySum = expandedPreviewExpenses
    .filter((e) => resolveExpenseMajorCategoryMeta(e, settings).statGroup === 'daily')
    .reduce((s, e) => s + e.amount, 0);
  const fixedSum = expandedPreviewExpenses
    .filter((e) => resolveExpenseMajorCategoryMeta(e, settings).statGroup === 'fixed')
    .reduce((s, e) => s + e.amount, 0);
  const durableSum = expandedPreviewExpenses
    .filter((e) => resolveExpenseMajorCategoryMeta(e, settings).statGroup === 'durable')
    .reduce((s, e) => s + e.amount, 0);

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const csv = generateExpensesCsv(matchedExpenses, settings, {
      incomes: matchedIncomes,
      periodLabel,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(
      blob,
      `栖居账本_${granularity}_${activeTarget || 'all'}.csv`
    );
    onToast(`已导出 ${periodLabel} CSV 文件（含分类、合单子明细与锁定图标）`);
  };

  const handleExportXlsx = async () => {
    setExportingXlsx(true);
    try {
      const blob = await ledgerApi.exportXlsx({
        granularity,
        target: activeTarget,
        chartPngBase64: chartPng,
        expenses: matchedExpenses,
        incomes: matchedIncomes,
        settings,
      });
      triggerDownload(
        blob,
        `栖居账本_含图表_${granularity}_${activeTarget || 'all'}.xlsx`
      );
      onToast(`已导出 ${periodLabel} Excel 表格（含合单分单明细与可视化图表）`);
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : '导出 Excel 失败',
        'error'
      );
    } finally {
      setExportingXlsx(false);
    }
  };

  const handleDownloadChartPng = () => {
    if (!chartPng) return;
    const a = document.createElement('a');
    a.href = chartPng;
    a.download = `栖居账本图表_${granularity}_${activeTarget || 'all'}.png`;
    a.click();
    onToast(`已保存 ${periodLabel} 可视化图表图片`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 dark:bg-black/70 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-xl shadow-xl w-full max-w-3xl max-h-[92dvh] overflow-y-auto pb-[env(safe-area-inset-bottom,0px)] sm:pb-0">
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 sticky top-0 bg-white dark:bg-slate-900 z-10">
          <div className="min-w-0 pr-2">
            <h2
              id="export-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              按周期导出账单与可视化图表
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              支持按每日、星期、月份、年度及自定义周期筛选导出；合单与子商品明细均按网页结构保留导出。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭导出弹窗"
            className="p-1.5 -mr-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Granularity Selector */}
          <div className="flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div
                className="inline-flex flex-wrap p-1 bg-slate-100 dark:bg-slate-800 rounded-md"
                role="group"
                aria-label="选择导出时间维度"
              >
                {GRANULARITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setGranularity(opt.id)}
                    className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      granularity === opt.id
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="shrink-0">
                {granularity === 'day' && (
                  <input
                    aria-label="选择导出日期"
                    type="date"
                    value={dayTarget}
                    onChange={(e) => setDayTarget(e.target.value)}
                    className="w-full sm:w-auto px-3 py-1.5 text-base sm:text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md font-mono-num"
                  />
                )}
                {granularity === 'week' && (
                  <input
                    aria-label="选择导出星期"
                    type="week"
                    value={weekTarget}
                    onChange={(e) => setWeekTarget(e.target.value)}
                    className="w-full sm:w-auto px-3 py-1.5 text-base sm:text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md font-mono-num"
                  />
                )}
                {granularity === 'month' && (
                  <input
                    aria-label="选择导出月份"
                    type="month"
                    value={monthTarget}
                    onChange={(e) => setMonthTarget(e.target.value)}
                    className="w-full sm:w-auto px-3 py-1.5 text-base sm:text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md font-mono-num"
                  />
                )}
                {granularity === 'year' && (
                  <select
                    aria-label="选择导出年份"
                    value={yearTarget}
                    onChange={(e) => setYearTarget(e.target.value)}
                    className="w-full sm:w-auto px-3 py-1.5 text-base sm:text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono-num"
                  >
                    {years.map((y) => (
                      <option key={y} value={y}>
                        {y} 年
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {granularity === 'custom' && (
              <div className="flex flex-wrap items-center gap-3 px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  自定义起止日期：
                </span>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <span>开始日期</span>
                  <input
                    aria-label="自定义开始日期"
                    type="date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="px-2.5 py-1 text-base sm:text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono-num"
                  />
                </label>
                <span className="text-xs text-slate-400">至</span>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <span>结束日期</span>
                  <input
                    aria-label="自定义结束日期"
                    type="date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="px-2.5 py-1 text-base sm:text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono-num"
                  />
                </label>
                {customStart > customEnd && (
                  <span className="text-xs text-amber-700 dark:text-amber-400">
                    （已自动按先后顺序校正区间）
                  </span>
                )}
              </div>
            )}

            {weekRange && (
              <div className="text-xs text-slate-500 dark:text-slate-400">
                当前选中星期区间：
                <span className="font-mono-num text-slate-800 dark:text-slate-200 ml-1">
                  {weekRange.start} 至 {weekRange.end}
                </span>
              </div>
            )}
          </div>

          {/* Period Stats Preview */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
              <div className="text-slate-500 dark:text-slate-400">匹配记录数</div>
              <div
                data-testid="export-matched-count"
                className="mt-1 text-sm sm:text-base font-semibold font-mono-num text-slate-900 dark:text-slate-100"
              >
                {matchedExpenses.length} 笔支出 / {matchedIncomes.length} 笔收入
              </div>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
              <div className="text-slate-500 dark:text-slate-400">🛒 日常消费</div>
              <div className="mt-1 text-sm sm:text-base font-semibold font-mono-num text-teal-700 dark:text-teal-400">
                {formatCurrency(dailySum)}
              </div>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
              <div className="text-slate-500 dark:text-slate-400">🏠 固定周期</div>
              <div className="mt-1 text-sm sm:text-base font-semibold font-mono-num text-indigo-700 dark:text-indigo-400">
                {formatCurrency(fixedSum)}
              </div>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
              <div className="text-slate-500 dark:text-slate-400">🛋️ 一次性耐用品</div>
              <div className="mt-1 text-sm sm:text-base font-semibold font-mono-num text-amber-700 dark:text-amber-400">
                {formatCurrency(durableSum)}
              </div>
            </div>
          </div>

          {/* Live Chart Preview */}
          <div className="border border-slate-200 dark:border-slate-700 rounded-md overflow-hidden bg-slate-50 dark:bg-slate-800">
            <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
                随表格同步导出的统计图表预览（{periodLabel}）
              </span>
              <button
                type="button"
                onClick={handleDownloadChartPng}
                className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 font-medium whitespace-nowrap shrink-0"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>另存为 PNG 图表</span>
              </button>
            </div>
            {chartPng && (
              <img
                src={chartPng}
                alt={`${periodLabel} 消费统计图表预览`}
                className="w-full h-auto block bg-white"
              />
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 sm:gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm sm:text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg sm:rounded-md hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              关闭
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 text-sm sm:text-xs font-medium text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg sm:rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>导出 CSV（含分类图标）</span>
            </button>
            <button
              type="button"
              onClick={handleExportXlsx}
              disabled={exportingXlsx}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 text-sm sm:text-xs font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-lg sm:rounded-md hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>
                {exportingXlsx
                  ? '生成 Excel 中...'
                  : '导出 Excel 表格（含图表与图标 .xlsx）'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
