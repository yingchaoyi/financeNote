import { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';

interface MonthPickerFieldProps {
  value: string; // YYYY-MM
  onChange: (nextMonth: string) => void;
  label: string;
  rangeStart?: string;
  rangeEnd?: string;
  activeMonths?: Set<string>;
  align?: 'left' | 'right';
  testId?: string;
}

const MIN_YEAR = 2000;
const MAX_YEAR = 2099;

function parseYear(monthKey: string): number {
  const y = Number(monthKey.slice(0, 4));
  if (Number.isFinite(y) && y >= MIN_YEAR && y <= MAX_YEAR) return y;
  return new Date().getFullYear();
}

function getCurrentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function MonthPickerField({
  value,
  onChange,
  label,
  rangeStart,
  rangeEnd,
  activeMonths,
  align = 'left',
  testId,
}: MonthPickerFieldProps) {
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState<number>(() => parseYear(value));
  const [mode, setMode] = useState<'month' | 'year'>('month');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setViewYear(parseYear(value));
      setMode('month');
    }
  }, [open, value]);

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

  const currentMonthKey = getCurrentMonthKey();
  const decadeStart = Math.max(
    MIN_YEAR,
    Math.min(MAX_YEAR - 11, Math.floor(viewYear / 10) * 10)
  );
  const yearGrid = Array.from({ length: 12 }, (_, idx) => decadeStart + idx).filter(
    (y) => y >= MIN_YEAR && y <= MAX_YEAR
  );

  const stepPrev = () => {
    if (mode === 'year') {
      setViewYear((y) => Math.max(MIN_YEAR, y - 10));
    } else {
      setViewYear((y) => Math.max(MIN_YEAR, y - 1));
    }
  };

  const stepNext = () => {
    if (mode === 'year') {
      setViewYear((y) => Math.min(MAX_YEAR, y + 10));
    } else {
      setViewYear((y) => Math.min(MAX_YEAR, y + 1));
    }
  };

  const selectMonth = (monthNum: number) => {
    const mm = String(monthNum).padStart(2, '0');
    onChange(`${viewYear}-${mm}`);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        data-testid={testId}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono-num font-medium rounded-md border transition-colors whitespace-nowrap ${
          open
            ? 'border-slate-900 dark:border-slate-200 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900'
        }`}
      >
        <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <span>{value}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <>
          {/* Mobile backdrop */}
          <div
            className="fixed inset-0 bg-slate-950/40 z-40 sm:hidden"
            onClick={() => setOpen(false)}
          />

          <div
            role="dialog"
            aria-label={label}
            data-testid={testId ? `${testId}-popover` : undefined}
            className={`fixed inset-x-4 top-24 sm:inset-auto sm:absolute sm:top-full sm:mt-1.5 sm:w-64 z-50 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-3 space-y-2.5 ${
              align === 'right' ? 'sm:right-0' : 'sm:left-0'
            }`}
          >
            {/* Mobile title + close */}
            <div className="flex items-center justify-between sm:hidden pb-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {label}
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="关闭月份选择器"
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Year Navigation Header */}
            <div className="flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={stepPrev}
                disabled={viewYear <= MIN_YEAR}
                aria-label={mode === 'year' ? '前十二年' : '上一年'}
                data-testid={testId ? `${testId}-prev-year` : undefined}
                className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() =>
                  setMode((m) => (m === 'month' ? 'year' : 'month'))
                }
                data-testid={testId ? `${testId}-year-toggle` : undefined}
                className="px-2.5 py-1 text-xs font-semibold font-mono-num text-slate-900 dark:text-slate-100 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {mode === 'year'
                  ? `${yearGrid[0] ?? MIN_YEAR} – ${yearGrid[yearGrid.length - 1] ?? MAX_YEAR}`
                  : `${viewYear} 年`}
              </button>

              <button
                type="button"
                onClick={stepNext}
                disabled={viewYear >= MAX_YEAR}
                aria-label={mode === 'year' ? '后十二年' : '下一年'}
                data-testid={testId ? `${testId}-next-year` : undefined}
                className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* 3x4 Grid: Months OR Years */}
            {mode === 'year' ? (
              <div className="grid grid-cols-3 gap-1.5">
                {yearGrid.map((yr) => {
                  const isSelectedYear = yr === parseYear(value);
                  const isCurrentYear = yr === new Date().getFullYear();
                  return (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => {
                        setViewYear(yr);
                        setMode('month');
                      }}
                      className={`py-2 text-xs font-mono-num rounded-md transition-colors ${
                        isSelectedYear
                          ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold'
                          : isCurrentYear
                            ? 'border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 font-medium hover:bg-slate-100 dark:hover:bg-slate-800'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {yr}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-1.5">
                {Array.from({ length: 12 }, (_, idx) => {
                  const monthNum = idx + 1;
                  const mk = `${viewYear}-${String(monthNum).padStart(2, '0')}`;
                  const isSelected = mk === value;
                  const isInRange =
                    Boolean(rangeStart && rangeEnd) &&
                    mk >= rangeStart! &&
                    mk <= rangeEnd!;
                  const isCurrent = mk === currentMonthKey;
                  const hasData = Boolean(activeMonths?.has(mk));

                  return (
                    <button
                      key={mk}
                      type="button"
                      onClick={() => selectMonth(monthNum)}
                      data-month={mk}
                      className={`relative py-2 text-xs rounded-md transition-colors flex flex-col items-center justify-center ${
                        isSelected
                          ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold'
                          : isInRange
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium hover:bg-slate-200/80 dark:hover:bg-slate-700'
                            : isCurrent
                              ? 'border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{monthNum}月</span>
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 w-1 h-1 rounded-full ${
                          hasData
                            ? isSelected
                              ? 'bg-emerald-400 dark:bg-emerald-600'
                              : 'bg-emerald-500 dark:bg-emerald-400'
                            : 'bg-transparent'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            )}

            {/* Footer Shortcuts */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1 text-slate-400 dark:text-slate-500">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                <span>有账单</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  onChange(currentMonthKey);
                  setOpen(false);
                }}
                className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-medium px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                回到本月 ({currentMonthKey})
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
