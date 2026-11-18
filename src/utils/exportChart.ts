import {
  MAJOR_CATEGORIES,
  expandExpensesForStats,
  formatCompactCurrency,
  formatCurrency,
  getPeriodLabel,
  getWeekRange,
  getWeekdayLabel,
  parseCustomDateRange,
  resolveExpenseMajorCategoryMeta,
  type ExportGranularity,
} from './finance';
import type { ExpenseRecord, HouseholdSettings, IncomeRecord } from '../types/ledger';

interface ChartBarBucket {
  label: string;
  daily: number;
  fixed: number;
  durable: number;
}

function buildChartBuckets(
  rawExpenses: ExpenseRecord[],
  granularity: ExportGranularity,
  target: string,
  settings?: Partial<HouseholdSettings>
): ChartBarBucket[] {
  const expenses = expandExpensesForStats(rawExpenses);
  if (granularity === 'year') {
    const buckets: ChartBarBucket[] = Array.from({ length: 12 }, (_, i) => ({
      label: `${i + 1}月`,
      daily: 0,
      fixed: 0,
      durable: 0,
    }));
    for (const e of expenses) {
      const idx = Number(e.date.slice(5, 7)) - 1;
      if (idx >= 0 && idx < 12) {
        const sg = resolveExpenseMajorCategoryMeta(e, settings).statGroup;
        buckets[idx][sg] += e.amount;
      }
    }
    return buckets;
  }

  if (granularity === 'week') {
    const range = getWeekRange(target);
    const days: string[] = [];
    if (range) {
      const start = new Date(`${range.start}T00:00:00Z`);
      for (let i = 0; i < 7; i++) {
        const d = new Date(start.getTime() + i * 86400000);
        days.push(d.toISOString().slice(0, 10));
      }
    }
    const buckets: ChartBarBucket[] = days.map((dateStr) => ({
      label: getWeekdayLabel(dateStr),
      daily: 0,
      fixed: 0,
      durable: 0,
    }));
    for (const e of expenses) {
      const idx = days.indexOf(e.date);
      if (idx >= 0) {
        const sg = resolveExpenseMajorCategoryMeta(e, settings).statGroup;
        buckets[idx][sg] += e.amount;
      }
    }
    return buckets;
  }

  if (granularity === 'month') {
    const buckets: ChartBarBucket[] = [
      { label: '1-7日', daily: 0, fixed: 0, durable: 0 },
      { label: '8-14日', daily: 0, fixed: 0, durable: 0 },
      { label: '15-21日', daily: 0, fixed: 0, durable: 0 },
      { label: '22-28日', daily: 0, fixed: 0, durable: 0 },
      { label: '29-31日', daily: 0, fixed: 0, durable: 0 },
    ];
    for (const e of expenses) {
      const day = Number(e.date.slice(8, 10));
      const idx = Math.min(4, Math.max(0, Math.floor((day - 1) / 7)));
      const sg = resolveExpenseMajorCategoryMeta(e, settings).statGroup;
      buckets[idx][sg] += e.amount;
    }
    return buckets;
  }

  if (granularity === 'day') {
    const map = new Map<string, ChartBarBucket>();
    for (const e of expenses) {
      const existing = map.get(e.subCategory) || {
        label: e.subCategory,
        daily: 0,
        fixed: 0,
        durable: 0,
      };
      const sg = resolveExpenseMajorCategoryMeta(e, settings).statGroup;
      existing[sg] += e.amount;
      map.set(e.subCategory, existing);
    }
    const list = Array.from(map.values()).slice(0, 8);
    if (list.length === 0) {
      return [{ label: target, daily: 0, fixed: 0, durable: 0 }];
    }
    return list;
  }

  if (granularity === 'custom') {
    const range = parseCustomDateRange(target);
    if (range) {
      const startMs = Date.parse(`${range.start}T00:00:00Z`);
      const endMs = Date.parse(`${range.end}T00:00:00Z`);
      const totalDays = Math.max(1, Math.round((endMs - startMs) / 86400000) + 1);

      if (totalDays <= 14) {
        const days: string[] = [];
        for (let i = 0; i < totalDays; i++) {
          days.push(new Date(startMs + i * 86400000).toISOString().slice(0, 10));
        }
        const buckets: ChartBarBucket[] = days.map((d) => ({
          label: d.slice(5),
          daily: 0,
          fixed: 0,
          durable: 0,
        }));
        for (const e of expenses) {
          const idx = days.indexOf(e.date);
          if (idx >= 0) {
            const sg = resolveExpenseMajorCategoryMeta(e, settings).statGroup;
            buckets[idx][sg] += e.amount;
          }
        }
        return buckets;
      }

      if (totalDays <= 45) {
        const numBuckets = Math.min(7, Math.ceil(totalDays / 5));
        const span = Math.ceil(totalDays / numBuckets);
        const buckets: ChartBarBucket[] = [];
        for (let i = 0; i < numBuckets; i++) {
          const bStartMs = startMs + i * span * 86400000;
          const bEndMs = Math.min(endMs, startMs + ((i + 1) * span - 1) * 86400000);
          if (bStartMs > endMs) break;
          const sStr = new Date(bStartMs).toISOString().slice(5, 10);
          const eStr = new Date(bEndMs).toISOString().slice(8, 10);
          buckets.push({
            label: sStr.slice(0, 5) === new Date(bEndMs).toISOString().slice(5, 10) ? sStr : `${sStr}~${eStr}`,
            daily: 0,
            fixed: 0,
            durable: 0,
          });
        }
        for (const e of expenses) {
          const eMs = Date.parse(`${e.date}T00:00:00Z`);
          const offsetDays = Math.floor((eMs - startMs) / 86400000);
          const idx = Math.min(buckets.length - 1, Math.max(0, Math.floor(offsetDays / span)));
          const sg = resolveExpenseMajorCategoryMeta(e, settings).statGroup;
          buckets[idx][sg] += e.amount;
        }
        return buckets;
      }
    }
  }

  const monthMap = new Map<string, ChartBarBucket>();
  for (const e of expenses) {
    const mk = e.date.slice(0, 7);
    const existing = monthMap.get(mk) || {
      label: mk.slice(2),
      daily: 0,
      fixed: 0,
      durable: 0,
    };
    const sg = resolveExpenseMajorCategoryMeta(e, settings).statGroup;
    existing[sg] += e.amount;
    monthMap.set(mk, existing);
  }
  const sorted = Array.from(monthMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([, v]) => v)
    .slice(-12);
  return sorted.length > 0
    ? sorted
    : [{ label: '暂无数据', daily: 0, fixed: 0, durable: 0 }];
}

/**
 * Render a crisp 960x440 PNG chart using HTML5 Canvas for preview & Excel embedding.
 */
export function renderExportChartPng(
  expenses: ExpenseRecord[],
  incomes: IncomeRecord[],
  settings: HouseholdSettings,
  granularity: ExportGranularity,
  target: string
): string {
  const width = 960;
  const height = 440;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Outer hairline border
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  // Title & Period
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 20px "Plus Jakarta Sans", "Noto Sans SC", sans-serif';
  ctx.fillText(`${settings.householdName} · 消费结构与趋势图表`, 28, 38);

  ctx.fillStyle = '#64748B';
  ctx.font = '13px "Plus Jakarta Sans", "Noto Sans SC", sans-serif';
  ctx.fillText(`统计范围：${getPeriodLabel(granularity, target)}`, 28, 62);

  const statExpenses = expandExpensesForStats(expenses);
  const dailyTotal = statExpenses
    .filter((e) => resolveExpenseMajorCategoryMeta(e, settings).statGroup === 'daily')
    .reduce((s, e) => s + e.amount, 0);
  const fixedTotal = statExpenses
    .filter((e) => resolveExpenseMajorCategoryMeta(e, settings).statGroup === 'fixed')
    .reduce((s, e) => s + e.amount, 0);
  const durableTotal = statExpenses
    .filter((e) => resolveExpenseMajorCategoryMeta(e, settings).statGroup === 'durable')
    .reduce((s, e) => s + e.amount, 0);
  const routineTotal = dailyTotal + fixedTotal;
  const incomeTotal = incomes.reduce((s, i) => s + i.amount, 0);

  // Left Panel: Category Composition Breakdown
  const leftX = 28;
  const leftY = 90;
  const leftW = 285;
  const leftH = 315;

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(leftX, leftY, leftW, leftH);
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.strokeRect(leftX, leftY, leftW, leftH);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 14px "Plus Jakarta Sans", "Noto Sans SC", sans-serif';
  ctx.fillText('三大支出分离统计', leftX + 16, leftY + 28);

  const metrics = [
    {
      label: `${MAJOR_CATEGORIES.daily.icon} 日常消费`,
      value: dailyTotal,
      color: '#0D9488',
    },
    {
      label: `${MAJOR_CATEGORIES.fixed.icon} 固定周期`,
      value: fixedTotal,
      color: '#4F46E5',
    },
    {
      label: `${MAJOR_CATEGORIES.durable.icon} 一次性耐用品`,
      value: durableTotal,
      color: '#D97706',
    },
  ];

  const grandTotal = Math.max(1, dailyTotal + fixedTotal + durableTotal);
  let yCursor = leftY + 62;
  for (const m of metrics) {
    ctx.fillStyle = '#334155';
    ctx.font = '13px "Plus Jakarta Sans", "Noto Sans SC", sans-serif';
    ctx.fillText(m.label, leftX + 16, yCursor);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(formatCurrency(m.value), leftX + leftW - 16, yCursor);
    ctx.textAlign = 'left';

    const barBgW = leftW - 32;
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(leftX + 16, yCursor + 8, barBgW, 8);
    ctx.fillStyle = m.color;
    const fillW = Math.min(barBgW, (m.value / grandTotal) * barBgW);
    if (fillW > 0) ctx.fillRect(leftX + 16, yCursor + 8, fillW, 8);

    yCursor += 54;
  }

  // Summary footer inside left box
  ctx.strokeStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.moveTo(leftX + 16, leftY + 225);
  ctx.lineTo(leftX + leftW - 16, leftY + 225);
  ctx.stroke();

  ctx.fillStyle = '#475569';
  ctx.font = '12px "Plus Jakarta Sans", "Noto Sans SC", sans-serif';
  ctx.fillText('日常维持小计 (不含耐用品)', leftX + 16, leftY + 250);
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 14px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(formatCurrency(routineTotal), leftX + leftW - 16, leftY + 250);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#475569';
  ctx.font = '12px "Plus Jakarta Sans", "Noto Sans SC", sans-serif';
  ctx.fillText('💰 周期收入合计', leftX + 16, leftY + 282);
  ctx.fillStyle = '#15803D';
  ctx.font = 'bold 14px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(formatCurrency(incomeTotal), leftX + leftW - 16, leftY + 282);
  ctx.textAlign = 'left';

  // Right Panel: Stacked Bar Chart
  const chartX = 335;
  const chartY = 90;
  const chartW = 595;
  const chartH = 315;
  const padLeft = 58;
  const padRight = 18;
  const padTop = 36;
  const padBottom = 38;
  const plotW = chartW - padLeft - padRight;
  const plotH = chartH - padTop - padBottom;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(chartX, chartY, chartW, chartH);
  ctx.strokeStyle = '#E2E8F0';
  ctx.strokeRect(chartX, chartY, chartW, chartH);

  // Legend
  const legendItems = [
    { text: '固定周期', color: '#4F46E5' },
    { text: '日常消费', color: '#0D9488' },
    { text: '一次性耐用品', color: '#D97706' },
  ];
  let lx = chartX + 18;
  for (const leg of legendItems) {
    ctx.fillStyle = leg.color;
    ctx.fillRect(lx, chartY + 12, 10, 10);
    ctx.fillStyle = '#475569';
    ctx.font = '12px "Plus Jakarta Sans", "Noto Sans SC", sans-serif';
    ctx.fillText(leg.text, lx + 15, chartY + 21);
    lx += 96;
  }

  const buckets = buildChartBuckets(expenses, granularity, target, settings);
  const maxVal = Math.max(
    1000,
    ...buckets.map((b) => b.daily + b.fixed + b.durable)
  );
  const niceStep = maxVal > 10000 ? 4000 : 1000;
  const yMax = Math.ceil((maxVal * 1.15) / niceStep) * niceStep;

  // Grid lines
  for (let i = 0; i <= 4; i++) {
    const val = (yMax * i) / 4;
    const gy = chartY + padTop + plotH - (val / yMax) * plotH;
    ctx.strokeStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(chartX + padLeft, gy);
    ctx.lineTo(chartX + chartW - padRight, gy);
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = '11px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(formatCompactCurrency(val), chartX + padLeft - 8, gy + 4);
  }
  ctx.textAlign = 'left';

  // Bars
  const slotW = plotW / Math.max(1, buckets.length);
  const barW = Math.min(34, slotW * 0.54);
  const baseY = chartY + padTop + plotH;

  buckets.forEach((b, idx) => {
    const cx = chartX + padLeft + idx * slotW + slotW / 2;
    const bx = cx - barW / 2;
    const fixedH = (b.fixed / yMax) * plotH;
    const dailyH = (b.daily / yMax) * plotH;
    const durableH = (b.durable / yMax) * plotH;

    let curY = baseY;
    if (fixedH > 0) {
      ctx.fillStyle = '#4F46E5';
      ctx.fillRect(bx, curY - fixedH, barW, fixedH);
      curY -= fixedH;
    }
    if (dailyH > 0) {
      ctx.fillStyle = '#0D9488';
      ctx.fillRect(bx, curY - dailyH, barW, dailyH);
      curY -= dailyH;
    }
    if (durableH > 0) {
      ctx.fillStyle = '#D97706';
      ctx.fillRect(bx, curY - durableH, barW, durableH);
    }

    ctx.fillStyle = '#334155';
    ctx.font = '11px "Plus Jakarta Sans", "Noto Sans SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.label.slice(0, 7), cx, baseY + 18);
  });
  ctx.textAlign = 'left';

  return canvas.toDataURL('image/png');
}
