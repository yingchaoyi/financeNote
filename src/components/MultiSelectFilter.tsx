import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface MultiSelectOption {
  value: string;
  label: string;
  hint?: string;
}

interface MultiSelectFilterProps {
  label: string;
  placeholder: string;
  options: MultiSelectOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  searchable?: boolean;
  align?: 'left' | 'right';
  testId?: string;
}

export function MultiSelectFilter({
  label,
  placeholder,
  options,
  selected,
  onChange,
  searchable,
  align = 'left',
  testId,
}: MultiSelectFilterProps) {
  const [open, setOpen] = useState(false);
  const [innerQuery, setInnerQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const showSearch = searchable ?? options.length > 8;

  useEffect(() => {
    if (!open) {
      setInnerQuery('');
      return;
    }
    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const optionLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const opt of options) {
      map.set(opt.value, opt.label);
    }
    return map;
  }, [options]);

  const filteredOptions = useMemo(() => {
    const q = innerQuery.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.hint && opt.hint.toLowerCase().includes(q))
    );
  }, [options, innerQuery]);

  const toggleValue = (value: string) => {
    if (selectedSet.has(value)) {
      onChange(selected.filter((v) => v !== value));
    } else {
      onChange([...selected, value]);
    }
  };

  const handleSelectAllFiltered = () => {
    const next = new Set(selected);
    for (const opt of filteredOptions) {
      next.add(opt.value);
    }
    onChange(Array.from(next));
  };

  const triggerText = useMemo(() => {
    if (selected.length === 0) return placeholder;
    const labels = selected.map((v) => optionLabelMap.get(v) || v);
    if (labels.length === 1) return labels[0];
    return `已选 ${labels.length} 项 · ${labels.join('、')}`;
  }, [selected, placeholder, optionLabelMap]);

  const isActive = selected.length > 0;

  return (
    <div ref={containerRef} className="relative" data-testid={testId}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`多选筛选：${label}`}
        aria-expanded={open}
        aria-haspopup="listbox"
        className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-base sm:text-xs border rounded-md transition-colors text-left ${
          isActive
            ? 'border-blue-500/70 dark:border-blue-400/70 bg-blue-50/60 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200 font-medium'
            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:border-slate-400 dark:hover:border-slate-600'
        }`}
      >
        <span className="truncate min-w-0">{triggerText}</span>
        <span className="inline-flex items-center gap-1 shrink-0">
          {isActive && (
            <span
              role="button"
              tabIndex={-1}
              aria-label={`清空${label}筛选`}
              onClick={(e) => {
                e.stopPropagation();
                onChange([]);
              }}
              className="p-0.5 rounded hover:bg-blue-200/60 dark:hover:bg-blue-900/60 text-blue-600 dark:text-blue-300"
            >
              <X className="w-3 h-3" />
            </span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 opacity-70 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </span>
      </button>

      {open && (
        <>
          {/* Mobile backdrop */}
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px] z-40 sm:hidden"
            onClick={() => setOpen(false)}
          />

          <div
            role="dialog"
            aria-label={`选择${label}（支持多选）`}
            className={`fixed inset-x-0 bottom-0 z-50 sm:inset-auto sm:absolute sm:top-full sm:mt-1.5 ${
              align === 'right' ? 'sm:right-0' : 'sm:left-0'
            } w-full sm:w-full sm:min-w-[240px] sm:max-w-[320px] bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-700 rounded-t-2xl sm:rounded-lg shadow-xl overflow-hidden flex flex-col max-h-[80dvh] sm:max-h-[340px]`}
          >
            {/* Header */}
            <div className="px-4 sm:px-3 py-3 sm:py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0 flex items-center gap-1.5">
                <span className="text-sm sm:text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {label}
                </span>
                <span className="text-xs sm:text-[11px] text-slate-400 dark:text-slate-500">
                  {selected.length > 0 ? `已选 ${selected.length} 项` : '可多选'}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {filteredOptions.length > 1 &&
                  selected.length < filteredOptions.length && (
                    <button
                      type="button"
                      onClick={handleSelectAllFiltered}
                      className="text-xs sm:text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      全选
                    </button>
                  )}
                {selected.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onChange([])}
                    className="text-xs sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    清空
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={`关闭${label}筛选`}
                  className="sm:hidden p-1 -mr-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Optional quick search inside long option list */}
            {showSearch && (
              <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 shrink-0">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={innerQuery}
                    onChange={(e) => setInnerQuery(e.target.value)}
                    placeholder={`快速查找${label}...`}
                    aria-label={`快速查找${label}`}
                    className="w-full pl-8 pr-7 py-1.5 text-base sm:text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  {innerQuery && (
                    <button
                      type="button"
                      onClick={() => setInnerQuery('')}
                      aria-label="清空选项搜索"
                      className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-2 top-1/2 -translate-y-1/2"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Options List */}
            <div
              role="listbox"
              aria-multiselectable="true"
              aria-label={label}
              className="flex-1 overflow-y-auto p-2 sm:p-1.5 space-y-0.5"
            >
              {filteredOptions.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400 dark:text-slate-500">
                  没有匹配的选项
                </div>
              ) : (
                filteredOptions.map((opt) => {
                  const checked = selectedSet.has(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={checked}
                      onClick={() => toggleValue(opt.value)}
                      className={`w-full flex items-center justify-between gap-2.5 px-3 sm:px-2.5 py-2.5 sm:py-1.5 text-sm sm:text-xs rounded-lg sm:rounded-md transition-colors text-left ${
                        checked
                          ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200 font-medium'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                            checked
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3 stroke-[2.5]" />}
                        </span>
                        <span className="truncate">{opt.label}</span>
                      </span>
                      {opt.hint && (
                        <span className="text-[11px] text-slate-400 dark:text-slate-500 shrink-0 truncate max-w-[96px]">
                          {opt.hint}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {/* Mobile footer action bar with additive safe-area bottom padding */}
            <div className="sm:hidden px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] border-t border-slate-100 dark:border-slate-800 flex items-center gap-2.5 shrink-0 bg-white dark:bg-slate-900">
              {selected.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChange([])}
                  className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                >
                  重置
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex-1 py-2.5 text-sm font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-lg"
              >
                {selected.length > 0 ? `完成（已选 ${selected.length} 项）` : '完成'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
