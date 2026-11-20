import { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import {
  getPeriodFilterShortLabel,
  parsePeriodFilter,
  shiftIsoDate,
} from '../utils/finance';

interface PeriodPickerProps {
  value: string;
  availableMonths: string[];
  onChange: (nextPeriodKey: string) => void;
}

type PickerTab = 'month' | 'day' | 'range';

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function PeriodPicker({
  value,
  availableMonths,
  onChange,
}: PeriodPickerProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const parsed = parsePeriodFilter(value);
  const today = getTodayIso();

  const [tab, setTab] = useState<PickerTab>(() => {
    if (parsed.kind === 'day') return 'day';
    if (parsed.kind === 'range') return 'range';
    return 'month';
  });

  const [singleDate, setSingleDate] = useState<string>(() =>
    parsed.kind === 'day' ? parsed.date : today
  );
  const [rangeStart, setRangeStart] = useState<string>(() =>
    parsed.kind === 'range'
      ? parsed.start
      : parsed.kind === 'month'
        ? `${parsed.month}-01`
        : shiftIsoDate(today, -6)
  );
  const [rangeEnd, setRangeEnd] = useState<string>(() =>
    parsed.kind === 'range' ? parsed.end : today
  );

  // Sync draft state whenever opening the popover
  useEffect(() => {
    if (!open) return;
    const current = parsePeriodFilter(value);
    if (current.kind === 'day') {
      setTab('day');
      setSingleDate(current.date);
    } else if (current.kind === 'range') {
      setTab('range');
      setRangeStart(current.start);
      setRangeEnd(current.end);
    } else {
      setTab('month');
      if (current.kind === 'month') {
        setRangeStart(`${current.month}-01`);
        const [y, m] = current.month.split('-').map(Number);
        if (y && m) {
          const lastDay = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
          setRangeEnd(lastDay);
        }
      }
    }
  }, [open, value]);

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const applySingleDay = (dateStr: string, closePopover = true) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return;
    onChange(`DAY:${dateStr}`);
    if (closePopover) setOpen(false);
  };

  const stepSingleDay = (baseDate: string, deltaDays: number, closePopover = false) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(baseDate)) return;
    const shifted = shiftIsoDate(baseDate, deltaDays);
    setSingleDate(shifted);
    onChange(`DAY:${shifted}`);
    if (closePopover) setOpen(false);
  };

  const applyRange = (start: string, end: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
      return;
    }
    const [a, b] = start <= end ? [start, end] : [end, start];
    onChange(`RANGE:${a}~${b}`);
    setOpen(false);
  };

  const fullLabel = getPeriodFilterShortLabel(value, false);
  const compactLabel = getPeriodFilterShortLabel(value, true);
  const isCustomActive = parsed.kind === 'day' || parsed.kind === 'range';
  const activeDayDate = parsed.kind === 'day' ? parsed.date : null;
  const prevSingleDate = singleDate ? shiftIsoDate(singleDate, -1) : '';
  const nextSingleDate = singleDate ? shiftIsoDate(singleDate, 1) : '';

  return (
    <div ref={containerRef} className="relative">
      {activeDayDate ? (
        <div
          data-testid="period-day-stepper"
          className="inline-flex items-center rounded-md border border-blue-500/70 dark:border-blue-400/70 bg-blue-50/80 dark:bg-blue-950/50 text-blue-700 dark:text-blue-200 overflow-hidden"
        >
          <button
            type="button"
            onClick={() => stepSingleDay(activeDayDate, -1)}
            aria-label={`上一天 (${shiftIsoDate(activeDayDate, -1)})`}
            title={`上一天 (${shiftIsoDate(activeDayDate, -1)})`}
            data-testid="period-prev-day-btn"
            className="px-1.5 sm:px-2 py-1.5 hover:bg-blue-100/80 dark:hover:bg-blue-900/60 transition-colors shrink-0"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span
            aria-hidden="true"
            className="w-px h-4 bg-blue-300/70 dark:bg-blue-700/80"
          />
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-label="选择查看时间范围"
            aria-expanded={open}
            aria-haspopup="dialog"
            data-testid="period-picker-trigger"
            className="inline-flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 py-1.5 text-xs font-medium font-mono-num whitespace-nowrap hover:bg-blue-100/60 dark:hover:bg-blue-900/40 transition-colors"
          >
            <Calendar className="hidden sm:inline w-3.5 h-3.5 shrink-0 opacity-75" />
            <span className="sm:hidden">{compactLabel}</span>
            <span className="hidden sm:inline">{fullLabel}</span>
            <ChevronDown
              className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 opacity-70 transition-transform ${
                open ? 'rotate-180' : ''
              }`}
            />
          </button>
          <span
            aria-hidden="true"
            className="w-px h-4 bg-blue-300/70 dark:bg-blue-700/80"
          />
          <button
            type="button"
            onClick={() => stepSingleDay(activeDayDate, 1)}
            aria-label={`下一天 (${shiftIsoDate(activeDayDate, 1)})`}
            title={`下一天 (${shiftIsoDate(activeDayDate, 1)})`}
            data-testid="period-next-day-btn"
            className="px-1.5 sm:px-2 py-1.5 hover:bg-blue-100/80 dark:hover:bg-blue-900/60 transition-colors shrink-0"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-label="选择查看时间范围"
          aria-expanded={open}
          aria-haspopup="dialog"
          data-testid="period-picker-trigger"
          className={`inline-flex items-center gap-1.5 px-2 sm:px-3 py-1.5 text-xs font-medium border rounded-md transition-colors font-mono-num whitespace-nowrap ${
            isCustomActive
              ? 'border-blue-500/70 dark:border-blue-400/70 bg-blue-50/80 dark:bg-blue-950/50 text-blue-700 dark:text-blue-200'
              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-900'
          }`}
        >
          <Calendar className="w-3.5 h-3.5 shrink-0 opacity-75" />
          <span className="sm:hidden max-w-[92px] truncate">{compactLabel}</span>
          <span className="hidden sm:inline">{fullLabel}</span>
          <ChevronDown
            className={`w-3.5 h-3.5 shrink-0 opacity-70 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>
      )}

      {open && (
        <>
          {/* Mobile dimmed backdrop */}
          <div
            className="fixed inset-0 bg-slate-950/40 z-40 sm:hidden"
            onClick={() => setOpen(false)}
          />

          <div
            role="dialog"
            aria-label="自定义时间范围筛选"
            data-testid="period-picker-popover"
            className="fixed inset-x-3 top-16 sm:inset-auto sm:absolute sm:right-0 sm:top-full sm:mt-2 sm:w-80 z-50 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl max-h-[calc(100dvh-5rem)] overflow-y-auto"
          >
            {/* Header + Tabs */}
            <div className="p-3 border-b border-slate-100 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  选择查看时间范围
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="关闭时间选择器"
                  className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => setTab('month')}
                  className={`py-1.5 rounded-md font-medium transition-colors ${
                    tab === 'month'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  按月份
                </button>
                <button
                  type="button"
                  onClick={() => setTab('day')}
                  className={`py-1.5 rounded-md font-medium transition-colors ${
                    tab === 'day'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  某一天
                </button>
                <button
                  type="button"
                  onClick={() => setTab('range')}
                  className={`py-1.5 rounded-md font-medium transition-colors ${
                    tab === 'range'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  自定义时段
                </button>
              </div>
            </div>

            {/* Tab 1: Monthly & All */}
            {tab === 'month' && (
              <div className="p-2 max-h-72 overflow-y-auto space-y-0.5">
                {availableMonths.map((m) => {
                  const selected = value === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        onChange(m);
                        setOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 text-xs rounded-lg font-mono-num transition-colors ${
                        selected
                          ? 'bg-blue-600 text-white font-medium'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{m}</span>
                      {selected && <Check className="w-3.5 h-3.5" />}
                    </button>
                  );
                })}
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                <button
                  type="button"
                  onClick={() => {
                    onChange('ALL');
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 text-xs rounded-lg transition-colors ${
                    value === 'ALL'
                      ? 'bg-blue-600 text-white font-medium'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>起租至今全部</span>
                  {value === 'ALL' && <Check className="w-3.5 h-3.5" />}
                </button>
              </div>
            )}

            {/* Tab 2: Specific Single Day */}
            {tab === 'day' && (
              <div className="p-3.5 space-y-3">
                <div>
                  <label
                    htmlFor="period-single-day"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
                  >
                    选择具体某一天
                  </label>
                  <input
                    id="period-single-day"
                    type="date"
                    value={singleDate}
                    onChange={(e) => setSingleDate(e.target.value)}
                    className="w-full px-3 py-2 text-base sm:text-xs font-mono-num border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>

                {/* Previous / Next Day relative to selected singleDate */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!singleDate}
                    onClick={() => stepSingleDay(singleDate, -1, false)}
                    data-testid="period-prev-day-in-picker"
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-2 sm:py-1.5 text-xs font-medium rounded-md border border-blue-200 dark:border-blue-800/80 bg-blue-50/70 dark:bg-blue-950/40 text-blue-700 dark:text-blue-200 hover:bg-blue-100/80 dark:hover:bg-blue-900/50 disabled:opacity-40 whitespace-nowrap"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      上一天{prevSingleDate ? ` (${prevSingleDate.slice(5)})` : ''}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={!singleDate}
                    onClick={() => stepSingleDay(singleDate, 1, false)}
                    data-testid="period-next-day-in-picker"
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-2 sm:py-1.5 text-xs font-medium rounded-md border border-blue-200 dark:border-blue-800/80 bg-blue-50/70 dark:bg-blue-950/40 text-blue-700 dark:text-blue-200 hover:bg-blue-100/80 dark:hover:bg-blue-900/50 disabled:opacity-40 whitespace-nowrap"
                  >
                    <span>
                      下一天{nextSingleDate ? ` (${nextSingleDate.slice(5)})` : ''}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSingleDate(today);
                      applySingleDay(today);
                    }}
                    className="px-2.5 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    今天 ({today.slice(5)})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const yest = shiftIsoDate(today, -1);
                      setSingleDate(yest);
                      applySingleDay(yest);
                    }}
                    className="px-2.5 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    昨天 ({shiftIsoDate(today, -1).slice(5)})
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => applySingleDay(singleDate)}
                  disabled={!singleDate}
                  className="w-full py-2.5 sm:py-2 text-sm sm:text-xs font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-md hover:bg-slate-800 dark:hover:bg-white disabled:opacity-40"
                >
                  查看该日明细
                </button>
              </div>
            )}

            {/* Tab 3: Custom Date Range */}
            {tab === 'range' && (
              <div className="p-3.5 space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="period-range-start"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                    >
                      开始日期
                    </label>
                    <input
                      id="period-range-start"
                      type="date"
                      value={rangeStart}
                      onChange={(e) => setRangeStart(e.target.value)}
                      className="w-full px-2.5 py-2 text-base sm:text-xs font-mono-num border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="period-range-end"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                    >
                      结束日期
                    </label>
                    <input
                      id="period-range-end"
                      type="date"
                      value={rangeEnd}
                      onChange={(e) => setRangeEnd(e.target.value)}
                      className="w-full px-2.5 py-2 text-base sm:text-xs font-mono-num border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const s = shiftIsoDate(today, -6);
                      setRangeStart(s);
                      setRangeEnd(today);
                      applyRange(s, today);
                    }}
                    className="px-2.5 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    近 7 天
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const s = shiftIsoDate(today, -29);
                      setRangeStart(s);
                      setRangeEnd(today);
                      applyRange(s, today);
                    }}
                    className="px-2.5 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    近 30 天
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const s = `${today.slice(0, 7)}-01`;
                      setRangeStart(s);
                      setRangeEnd(today);
                      applyRange(s, today);
                    }}
                    className="px-2.5 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    本月至今
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => applyRange(rangeStart, rangeEnd)}
                  disabled={!rangeStart || !rangeEnd}
                  className="w-full py-2 text-xs font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-md hover:bg-slate-800 dark:hover:bg-white disabled:opacity-40"
                >
                  应用自定义时间段
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
