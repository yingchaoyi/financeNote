import type {
  AccountType,
  BudgetConfig,
  CustomMajorCategory,
  ExpenseRecord,
  HouseholdSettings,
  IncomeRecord,
  LockState,
  LockStatus,
  MajorCategory,
  PartnerId,
  PayerType,
  PaymentAccount,
  PaymentChannel,
  SplitExpenseItem,
  StatDimension,
  StatDimensionColorToken,
  StatDimensionRole,
} from '../types/ledger';

export interface MajorCategoryMeta {
  id: MajorCategory;
  icon: string;
  label: string;
  shortLabel: string;
  description: string;
  color: string;
  bgTint: string;
  textColor: string;
  subCategories: string[];
}

export const MAJOR_CATEGORIES: Record<MajorCategory, MajorCategoryMeta> = {
  daily: {
    id: 'daily',
    icon: '🛒',
    label: '日常消费',
    shortLabel: '日常消费',
    description: '买菜、外卖、餐饮、水果、零食、纸巾、洗护用品等高频生活消耗',
    color: '#0D9488',
    bgTint: 'bg-teal-50',
    textColor: 'text-teal-700',
    subCategories: [
      '买菜生鲜',
      '外卖简餐',
      '外出餐饮',
      '水果零食',
      '纸巾日化',
      '洗护个护',
      '交通出行',
      '医疗健康',
      '其他日常',
    ],
  },
  fixed: {
    id: 'fixed',
    icon: '🏠',
    label: '固定及周期性支出',
    shortLabel: '固定周期',
    description: '房租、水费、电费、燃气费、物业费、网络费、停车费等周期账单',
    color: '#4F46E5',
    bgTint: 'bg-indigo-50',
    textColor: 'text-indigo-700',
    subCategories: [
      '房租',
      '水费',
      '电费',
      '燃气费',
      '物业管理费',
      '宽带网络',
      '停车费',
      '家庭订阅',
      '其他固定账单',
    ],
  },
  durable: {
    id: 'durable',
    icon: '🛋️',
    label: '一次性购置及耐用品',
    shortLabel: '耐用品/一次性',
    description: '家电、家具、床垫、床架、床上用品、厨房设备等大件或一次性安家支出',
    color: '#D97706',
    bgTint: 'bg-amber-50',
    textColor: 'text-amber-700',
    subCategories: [
      '大家电',
      '小家电',
      '床垫床架',
      '床上用品',
      '客厅家具',
      '厨房设备',
      '收纳软装',
      '搬家安装',
      '其他耐用品',
    ],
  },
};

export const INCOME_CATEGORIES = [
  '工资薪金',
  '住房公积金提取',
  '奖金津贴',
  '兼职副业',
  '押金/退款返还',
  '其他收入',
];

export const DEFAULT_PURCHASE_SOURCES: string[] = [
  '小红书',
  '京东',
  '淘宝',
  '天猫',
  '拼多多',
  '闲鱼',
];

export const STAT_DIMENSION_COLORS: Record<
  StatDimensionColorToken,
  { label: string; badgeClass: string; textClass: string; hex: string }
> = {
  teal: {
    label: '青绿色',
    badgeClass:
      'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800',
    textClass: 'text-teal-700 dark:text-teal-400',
    hex: '#0D9488',
  },
  indigo: {
    label: '靛蓝色',
    badgeClass:
      'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
    textClass: 'text-indigo-700 dark:text-indigo-400',
    hex: '#4F46E5',
  },
  amber: {
    label: '琥珀橙',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
    textClass: 'text-amber-700 dark:text-amber-400',
    hex: '#D97706',
  },
  rose: {
    label: '玫红色',
    badgeClass:
      'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800',
    textClass: 'text-rose-700 dark:text-rose-400',
    hex: '#E11D48',
  },
  emerald: {
    label: '翡翠绿',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    hex: '#059669',
  },
  sky: {
    label: '天蓝色',
    badgeClass:
      'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
    textClass: 'text-sky-700 dark:text-sky-400',
    hex: '#0284C7',
  },
  violet: {
    label: '紫罗兰',
    badgeClass:
      'bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800',
    textClass: 'text-violet-700 dark:text-violet-400',
    hex: '#7C3AED',
  },
  slate: {
    label: '中性灰',
    badgeClass:
      'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
    textClass: 'text-slate-700 dark:text-slate-300',
    hex: '#475569',
  },
};

export const STAT_DIMENSION_ROLE_OPTIONS: Array<{
  role: StatDimensionRole;
  label: string;
  shortHint: string;
}> = [
  {
    role: 'daily',
    label: '计入月度生活预算（日常维持）',
    shortHint: '归入日常维持 · 计入生活预算',
  },
  {
    role: 'fixed',
    label: '计入固定周期预算（日常维持）',
    shortHint: '归入日常维持 · 计入固定预算',
  },
  {
    role: 'durable',
    label: '独立剥离统计（不拉高日常均摊）',
    shortHint: '独立剥离 · 不计入日常维持',
  },
];

export const DEFAULT_STAT_DIMENSIONS: StatDimension[] = [
  {
    id: 'daily',
    label: '归入日常消费（计入月度生活预算）',
    shortLabel: '归入日常消费',
    role: 'daily',
    colorToken: 'teal',
  },
  {
    id: 'fixed',
    label: '归入固定及周期支出（计入固定预算）',
    shortLabel: '归入固定周期',
    role: 'fixed',
    colorToken: 'indigo',
  },
  {
    id: 'durable',
    label: '归入一次性耐用品（独立剥离统计）',
    shortLabel: '归入一次性耐用品',
    role: 'durable',
    colorToken: 'amber',
  },
];

export function getEffectiveStatDimensions(
  settings?: Partial<HouseholdSettings>
): StatDimension[] {
  if (settings?.statDimensions && settings.statDimensions.length > 0) {
    return settings.statDimensions;
  }
  return DEFAULT_STAT_DIMENSIONS.map((d) => ({ ...d }));
}

export function getDimensionDisplayName(shortLabel: string): string {
  return shortLabel.replace(/^归入/, '').trim() || shortLabel;
}

export function resolveStatDimensionMeta(
  statGroupId: string | undefined,
  settings?: Partial<HouseholdSettings>
): StatDimension {
  const dimensions = getEffectiveStatDimensions(settings);
  if (statGroupId) {
    const found = dimensions.find((d) => d.id === statGroupId);
    if (found) return found;
    const defaultFound = DEFAULT_STAT_DIMENSIONS.find((d) => d.id === statGroupId);
    if (defaultFound) return defaultFound;
  }
  return dimensions[0] || DEFAULT_STAT_DIMENSIONS[0];
}

export const DEFAULT_CUSTOM_CATEGORIES: CustomMajorCategory[] = [
  {
    id: 'daily',
    statGroup: 'daily',
    icon: MAJOR_CATEGORIES.daily.icon,
    label: '1. 日常消费（餐饮/买菜/日用）',
    shortLabel: MAJOR_CATEGORIES.daily.shortLabel,
    subCategories: [...MAJOR_CATEGORIES.daily.subCategories],
  },
  {
    id: 'fixed',
    statGroup: 'fixed',
    icon: MAJOR_CATEGORIES.fixed.icon,
    label: '2. 固定及周期性支出（房租/水电）',
    shortLabel: MAJOR_CATEGORIES.fixed.shortLabel,
    subCategories: [...MAJOR_CATEGORIES.fixed.subCategories],
  },
  {
    id: 'durable',
    statGroup: 'durable',
    icon: MAJOR_CATEGORIES.durable.icon,
    label: '3. 一次性购置及耐用品（家电/床垫）',
    shortLabel: MAJOR_CATEGORIES.durable.shortLabel,
    subCategories: [...MAJOR_CATEGORIES.durable.subCategories],
  },
];

export function getEffectiveCategories(
  settings?: Partial<HouseholdSettings>
): CustomMajorCategory[] {
  if (settings?.customCategories && settings.customCategories.length > 0) {
    return settings.customCategories;
  }
  return DEFAULT_CUSTOM_CATEGORIES.map((c) => ({
    ...c,
    subCategories: [...c.subCategories],
  }));
}

export function getEffectivePurchaseSources(
  settings?: Partial<HouseholdSettings>
): string[] {
  if (Array.isArray(settings?.purchaseSources)) {
    return settings.purchaseSources;
  }
  return [...DEFAULT_PURCHASE_SOURCES];
}

export function getPurchaseSourceLabel(source?: string): string {
  const clean = typeof source === 'string' ? source.trim() : '';
  return clean || '无来源';
}

export function resolveExpenseMajorCategoryMeta(
  exp: Pick<ExpenseRecord, 'majorCategory' | 'majorCategoryId' | 'majorCategoryLabel'>,
  settings?: Partial<HouseholdSettings>
): {
  id: string;
  statGroup: MajorCategory;
  statDimensionId: string;
  statDimensionLabel: string;
  statDimensionColor: StatDimensionColorToken;
  icon: string;
  label: string;
  shortLabel: string;
  textColor: string;
  color: string;
} {
  const categories = getEffectiveCategories(settings);
  const matched =
    (exp.majorCategoryId
      ? categories.find((c) => c.id === exp.majorCategoryId)
      : undefined) ||
    categories.find((c) => c.id === exp.majorCategory);
  const dimension = resolveStatDimensionMeta(
    matched?.statGroup || exp.majorCategory,
    settings
  );
  const effectiveStatGroup: MajorCategory = matched
    ? dimension.role
    : exp.majorCategory;
  const base = MAJOR_CATEGORIES[effectiveStatGroup];
  const colorMeta = STAT_DIMENSION_COLORS[dimension.colorToken] || STAT_DIMENSION_COLORS.teal;
  const label = matched?.label || exp.majorCategoryLabel?.trim() || base.label;
  const shortLabel =
    matched?.shortLabel ||
    exp.majorCategoryLabel?.trim() ||
    base.shortLabel;

  return {
    id: matched?.id || exp.majorCategory,
    statGroup: effectiveStatGroup,
    statDimensionId: dimension.id,
    statDimensionLabel: dimension.shortLabel,
    statDimensionColor: dimension.colorToken,
    icon: matched?.icon || base.icon,
    label,
    shortLabel,
    textColor: matched ? colorMeta.textClass : base.textColor,
    color: matched ? colorMeta.hex : base.color,
  };
}

export function isGiftSplitItem(item: Pick<SplitExpenseItem, 'amount'>): boolean {
  const num = Number(item.amount);
  return Number.isFinite(num) && Math.abs(num) < 0.005;
}

export function formatGiftCsvTitle(title: string): string {
  const clean = title.trim();
  if (/^(?:【赠品?】|\[赠品?\]|赠品[\s：:·-])/.test(clean) || clean.includes('赠品')) {
    return clean;
  }
  return `【赠品】${clean}`;
}

export function isRefundedSplitItem(
  item: Pick<SplitExpenseItem, 'isRefunded'>
): boolean {
  return Boolean(item.isRefunded);
}

export function getMergedOrderOriginalAmount(
  exp: Pick<ExpenseRecord, 'amount' | 'originalAmount'>
): number {
  const orig = Number(exp.originalAmount);
  if (Number.isFinite(orig) && orig > 0) {
    return roundCents(orig);
  }
  return roundCents(Math.max(0, Number(exp.amount) || 0));
}

export interface SplitRefundSelection {
  isRefunded: boolean;
  refundAmount: number;
}

export function recalculateMergedOrderTotals(
  exp: Pick<ExpenseRecord, 'amount' | 'originalAmount'>,
  splitItems: SplitExpenseItem[],
  overrideOriginalAmount?: number
): {
  amount: number;
  originalAmount: number | undefined;
  refundCount: number;
  refundTotal: number;
} {
  const grossAmount =
    overrideOriginalAmount !== undefined && Number.isFinite(overrideOriginalAmount)
      ? roundCents(Math.max(0, overrideOriginalAmount))
      : getMergedOrderOriginalAmount(exp);

  let refundCount = 0;
  let refundSum = 0;
  for (const item of splitItems) {
    if (isRefundedSplitItem(item)) {
      refundCount += 1;
      const rAmt = Number(item.refundAmount);
      refundSum += Number.isFinite(rAmt) && rAmt >= 0 ? rAmt : 0;
    }
  }

  const refundTotal = roundCents(refundSum);
  const netAmount =
    refundCount > 0 ? roundCents(Math.max(0, grossAmount - refundTotal)) : grossAmount;

  return {
    amount: netAmount,
    originalAmount: refundCount > 0 ? grossAmount : undefined,
    refundCount,
    refundTotal,
  };
}

export function applyMergedSplitRefunds(
  exp: Pick<ExpenseRecord, 'amount' | 'originalAmount' | 'splitItems'>,
  selections: Record<string, SplitRefundSelection>
): {
  amount: number;
  originalAmount: number | undefined;
  splitItems: SplitExpenseItem[];
  refundCount: number;
  refundTotal: number;
} {
  const items = Array.isArray(exp.splitItems) ? exp.splitItems : [];
  const nextSplitItems: SplitExpenseItem[] = items.map((item) => {
    const sel = selections[item.id];
    if (sel?.isRefunded) {
      const safeRefund = roundCents(Math.max(0, Number(sel.refundAmount) || 0));
      return {
        ...item,
        isRefunded: true,
        refundAmount: safeRefund,
      };
    }
    const rest = { ...item };
    delete rest.isRefunded;
    delete rest.refundAmount;
    return rest;
  });

  const totals = recalculateMergedOrderTotals(exp, nextSplitItems);
  return {
    ...totals,
    splitItems: nextSplitItems,
  };
}

export function getMergedSplitSummary(
  exp: Pick<ExpenseRecord, 'amount' | 'originalAmount' | 'isMerged' | 'splitItems'>
): {
  splitCount: number;
  giftCount: number;
  refundCount: number;
  refundTotal: number;
  originalAmount: number;
  netAmount: number;
  splitSum: number;
  remaining: number;
  isBalanced: boolean;
} {
  const items = Array.isArray(exp.splitItems) ? exp.splitItems : [];
  let giftCount = 0;
  let refundCount = 0;
  let refundSum = 0;
  let sum = 0;
  for (const item of items) {
    const amt = Number(item.amount) || 0;
    sum += amt;
    if (isGiftSplitItem(item)) {
      giftCount += 1;
    }
    if (isRefundedSplitItem(item)) {
      refundCount += 1;
      const rAmt = Number(item.refundAmount);
      refundSum += Number.isFinite(rAmt) && rAmt >= 0 ? rAmt : 0;
    }
  }
  const splitSum = roundCents(sum);
  const refundTotal = roundCents(refundSum);
  const netAmount = roundCents(Math.max(0, Number(exp.amount) || 0));
  const originalAmount =
    refundCount > 0
      ? getMergedOrderOriginalAmount(exp)
      : netAmount;
  const remaining = roundCents(originalAmount - splitSum);
  const isBalanced = items.length > 0 && Math.abs(remaining) < 0.01;
  return {
    splitCount: items.length,
    giftCount,
    refundCount,
    refundTotal,
    originalAmount,
    netAmount,
    splitSum,
    remaining,
    isBalanced,
  };
}

function allocateNetAmountToItems(
  items: SplitExpenseItem[],
  targetNetAmount: number
): number[] {
  const targetCents = Math.max(0, Math.round((targetNetAmount + Number.EPSILON) * 100));
  if (items.length === 0) return [];
  if (targetCents === 0) return items.map(() => 0);

  const nonGiftIndices = items
    .map((item, idx) => ({ idx, amt: Math.max(0, Number(item.amount) || 0) }))
    .filter((x) => x.amt >= 0.005);

  const pool =
    nonGiftIndices.length > 0
      ? nonGiftIndices
      : items.map((_, idx) => ({ idx, amt: 1 }));
  const totalWeight = pool.reduce((s, x) => s + x.amt, 0);

  const resultCents = items.map(() => 0);
  const remainders: Array<{ idx: number; frac: number }> = [];
  let assigned = 0;

  for (const entry of pool) {
    const exact = (targetCents * entry.amt) / totalWeight;
    const floored = Math.floor(exact);
    resultCents[entry.idx] = floored;
    assigned += floored;
    remainders.push({ idx: entry.idx, frac: exact - floored });
  }

  let left = targetCents - assigned;
  remainders.sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < remainders.length && left > 0; i += 1) {
    resultCents[remainders[i].idx] += 1;
    left -= 1;
  }

  return resultCents.map((c) => roundCents(c / 100));
}

/**
 * Expands merged orders into their individual split line items for category/chart/statistical aggregation.
 * Merged orders with 0 split items fall back to the parent record until split items are added.
 * Refunded split items are excluded from total ledger stats; when coupon stacking causes the
 * actual refund amount to differ from the refunded item's original price, kept items are
 * reconciled so their sum equals the merged order's exact net amount (exp.amount).
 */
export function expandExpensesForStats(expenses: ExpenseRecord[]): ExpenseRecord[] {
  const expanded: ExpenseRecord[] = [];
  for (const exp of expenses) {
    if (exp.isMerged && Array.isArray(exp.splitItems) && exp.splitItems.length > 0) {
      const hasRefund = exp.splitItems.some((item) => isRefundedSplitItem(item));
      if (!hasRefund) {
        for (const item of exp.splitItems) {
          expanded.push({
            ...exp,
            id: `${exp.id}::${item.id}`,
            title: item.title,
            majorCategory: item.majorCategory,
            majorCategoryId: item.majorCategoryId,
            majorCategoryLabel: item.majorCategoryLabel,
            subCategory: item.subCategory,
            amount: Number(item.amount) || 0,
            purchaseSource: item.purchaseSource || '',
            notes: item.notes || '',
            isMerged: false,
            splitItems: undefined,
          });
        }
        continue;
      }

      const netParentAmount = roundCents(Math.max(0, Number(exp.amount) || 0));
      if (netParentAmount < 0.005) {
        // Entire merged order refunded: excluded from total ledger stats
        continue;
      }

      const keptItems = exp.splitItems.filter((item) => !isRefundedSplitItem(item));
      if (keptItems.length === 0) {
        // All split items marked refunded, yet partial refund leaves positive net balance
        expanded.push({
          ...exp,
          amount: netParentAmount,
          isMerged: false,
          splitItems: undefined,
        });
        continue;
      }

      const keptSum = roundCents(
        keptItems.reduce((s, item) => s + (Number(item.amount) || 0), 0)
      );
      const effectiveAmounts =
        Math.abs(keptSum - netParentAmount) < 0.005
          ? keptItems.map((item) => roundCents(Number(item.amount) || 0))
          : allocateNetAmountToItems(keptItems, netParentAmount);

      keptItems.forEach((item, idx) => {
        expanded.push({
          ...exp,
          id: `${exp.id}::${item.id}`,
          title: item.title,
          majorCategory: item.majorCategory,
          majorCategoryId: item.majorCategoryId,
          majorCategoryLabel: item.majorCategoryLabel,
          subCategory: item.subCategory,
          amount: effectiveAmounts[idx],
          purchaseSource: item.purchaseSource || '',
          notes: item.notes || '',
          isMerged: false,
          splitItems: undefined,
        });
      });
    } else {
      expanded.push(exp);
    }
  }
  return expanded;
}

export function formatCurrency(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `¥${safe.toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatCompactCurrency(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  if (Math.abs(safe) >= 10000) {
    return `¥${(safe / 10000).toFixed(2)}万`;
  }
  return `¥${safe.toLocaleString('zh-CN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function getYearKey(dateStr: string): string {
  return dateStr.slice(0, 4);
}

/**
 * Lock state helpers
 */
export function getLockStatus(record: Pick<LockState, 'lockByA' | 'lockByB'>): LockStatus {
  if (record.lockByA && record.lockByB) return 'dual_locked';
  if (record.lockByA) return 'locked_A';
  if (record.lockByB) return 'locked_B';
  return 'unlocked';
}

export function isDualLocked(record: Pick<LockState, 'lockByA' | 'lockByB'>): boolean {
  return Boolean(record.lockByA && record.lockByB);
}

export function canDeleteRecord(
  record: Pick<LockState, 'lockByA' | 'lockByB'>,
  actor: PartnerId
): { allowed: boolean; reason?: string } {
  if (record.lockByA && record.lockByB) {
    return {
      allowed: false,
      reason: '该记录已由双方确认上锁，禁止任何一方单方面删除。请先发起双人协同解锁。',
    };
  }
  if (record.lockByA && actor !== 'A') {
    return {
      allowed: false,
      reason: '该记录已由付款方 A 锁定防止误删，需由其解锁或双方共同解锁后删除。',
    };
  }
  if (record.lockByB && actor !== 'B') {
    return {
      allowed: false,
      reason: '该记录已由付款方 B 锁定防止误删，需由其解锁或双方共同解锁后删除。',
    };
  }
  if (record.lockByA || record.lockByB) {
    return {
      allowed: false,
      reason: '该记录处于单方锁定保护状态，请先解除锁定后再删除。',
    };
  }
  return { allowed: true };
}

export function canUnilateralUnlock(
  record: Pick<LockState, 'lockByA' | 'lockByB'>,
  actor: PartnerId
): { allowed: boolean; requiresDualUnlock: boolean; reason?: string } {
  if (record.lockByA && record.lockByB) {
    return {
      allowed: false,
      requiresDualUnlock: true,
      reason: '双方已确认上锁，必须经双方共同验证后方可解锁。',
    };
  }
  if (record.lockByA && actor === 'A') {
    return { allowed: true, requiresDualUnlock: false };
  }
  if (record.lockByB && actor === 'B') {
    return { allowed: true, requiresDualUnlock: false };
  }
  return {
    allowed: false,
    requiresDualUnlock: false,
    reason: '仅锁定本人可解除单方锁定。',
  };
}

export interface PaymentChannelMeta {
  id: PaymentChannel;
  label: string;
  icon: string;
}

export const PAYMENT_CHANNELS: PaymentChannelMeta[] = [
  { id: 'wechat', label: '微信支付', icon: '💚' },
  { id: 'alipay', label: '支付宝', icon: '💙' },
  { id: 'card_direct', label: '银行卡直付', icon: '💳' },
  { id: 'unionpay', label: '云闪付', icon: '📱' },
  { id: 'cash', label: '现金', icon: '💵' },
  { id: 'other', label: '其他方式', icon: '🧾' },
];

export const ACCOUNT_TYPES: Array<{ id: AccountType; label: string; icon: string }> = [
  { id: 'credit_card', label: '信用卡', icon: '💳' },
  { id: 'debit_card', label: '储蓄卡', icon: '🏦' },
  { id: 'other', label: '其他账户', icon: '🪪' },
];

export function getChannelMeta(channel?: PaymentChannel): PaymentChannelMeta {
  return (
    PAYMENT_CHANNELS.find((c) => c.id === channel) || {
      id: 'other',
      label: '未指定渠道',
      icon: '🧾',
    }
  );
}

export function getAccountTypeMeta(accountType?: AccountType): {
  id: AccountType;
  label: string;
  icon: string;
} {
  return (
    ACCOUNT_TYPES.find((t) => t.id === accountType) || {
      id: 'other',
      label: '其他账户',
      icon: '🪪',
    }
  );
}

export function getPayerLabel(payer: PayerType, settings: HouseholdSettings): string {
  if (payer === 'A') return settings.partnerA.name;
  if (payer === 'B') return settings.partnerB.name;
  return '共同账户';
}

export function resolveExpensePayer(
  exp: Pick<ExpenseRecord, 'payer' | 'accountId'>,
  accounts: PaymentAccount[] = []
): PayerType {
  if (exp.payer === 'A' || exp.payer === 'B' || exp.payer === 'shared') {
    return exp.payer;
  }
  if (exp.accountId) {
    const matched = accounts.find((a) => a.id === exp.accountId);
    if (matched) return matched.owner;
  }
  return 'shared';
}

export function formatAccountDisplay(
  account: PaymentAccount,
  settings: HouseholdSettings
): string {
  const ownerLabel = getPayerLabel(account.owner, settings);
  const tail = account.lastFour ? ` (尾号${account.lastFour})` : '';
  return `${account.name}${tail} · ${ownerLabel}`;
}

export function resolveExpenseAccountLabel(
  exp: Pick<ExpenseRecord, 'accountId' | 'accountLabelSnapshot'>,
  settings: HouseholdSettings
): string {
  if (exp.accountId) {
    const matched = settings.accounts.find((a) => a.id === exp.accountId);
    if (matched) return formatAccountDisplay(matched, settings);
  }
  return exp.accountLabelSnapshot || '未绑定银行卡/账户';
}

export interface PaymentSummary {
  totalExpense: number;
  paidByA: number;
  paidByB: number;
  paidByShared: number;
  byChannel: Array<{
    channel: PaymentChannel;
    label: string;
    icon: string;
    amount: number;
    count: number;
  }>;
  byAccount: Array<{
    accountId: string;
    accountName: string;
    accountTypeLabel: string;
    icon: string;
    owner: PayerType;
    amount: number;
    count: number;
  }>;
}

export function calculatePaymentSummary(
  expenses: ExpenseRecord[],
  accounts: PaymentAccount[] = []
): PaymentSummary {
  let totalExpense = 0;
  let paidByA = 0;
  let paidByB = 0;
  let paidByShared = 0;

  const channelMap = new Map<
    PaymentChannel,
    { channel: PaymentChannel; label: string; icon: string; amount: number; count: number }
  >();
  const accountMap = new Map<
    string,
    {
      accountId: string;
      accountName: string;
      accountTypeLabel: string;
      icon: string;
      owner: PayerType;
      amount: number;
      count: number;
    }
  >();

  for (const item of expenses) {
    const amount = Number(item.amount) || 0;
    totalExpense += amount;

    const effectivePayer = resolveExpensePayer(item, accounts);
    if (effectivePayer === 'A') paidByA += amount;
    else if (effectivePayer === 'B') paidByB += amount;
    else paidByShared += amount;

    const ch = item.paymentChannel || 'other';
    const chMeta = getChannelMeta(ch);
    const existingCh = channelMap.get(ch);
    if (existingCh) {
      existingCh.amount = roundCents(existingCh.amount + amount);
      existingCh.count += 1;
    } else {
      channelMap.set(ch, {
        channel: ch,
        label: chMeta.label,
        icon: chMeta.icon,
        amount: roundCents(amount),
        count: 1,
      });
    }

    const matchedAcc = item.accountId
      ? accounts.find((a) => a.id === item.accountId)
      : undefined;
    const accKey = matchedAcc?.id || item.accountId || item.accountLabelSnapshot || '__unbound__';
    const accName = matchedAcc
      ? matchedAcc.lastFour
        ? `${matchedAcc.name} (${matchedAcc.lastFour})`
        : matchedAcc.name
      : item.accountLabelSnapshot || '未指定银行卡/账户';
    const typeMeta = matchedAcc
      ? getAccountTypeMeta(matchedAcc.accountType)
      : { label: '直接渠道', icon: '🧾' };
    const existingAcc = accountMap.get(accKey);
    if (existingAcc) {
      existingAcc.amount = roundCents(existingAcc.amount + amount);
      existingAcc.count += 1;
    } else {
      accountMap.set(accKey, {
        accountId: accKey,
        accountName: accName,
        accountTypeLabel: typeMeta.label,
        icon: typeMeta.icon,
        owner: matchedAcc?.owner || item.payer,
        amount: roundCents(amount),
        count: 1,
      });
    }
  }

  return {
    totalExpense: roundCents(totalExpense),
    paidByA: roundCents(paidByA),
    paidByB: roundCents(paidByB),
    paidByShared: roundCents(paidByShared),
    byChannel: Array.from(channelMap.values()).sort((a, b) => b.amount - a.amount),
    byAccount: Array.from(accountMap.values()).sort((a, b) => b.amount - a.amount),
  };
}

export interface PeriodSummary {
  monthKey: string;
  dailyTotal: number;
  fixedTotal: number;
  /**
   * True Routine Living Cost = dailyTotal + fixedTotal.
   * Explicitly EXCLUDES one-time durable goods so mattress/appliance purchases
   * never inflate routine monthly living cost.
   */
  routineLivingTotal: number;
  durableTotal: number;
  grandTotalOutflow: number;
  incomeTotal: number;
  routineNetSavings: number; // incomeTotal - routineLivingTotal
  totalNetSavings: number; // incomeTotal - grandTotalOutflow
  savingsRate: number; // 0..100 based on grand outflow when income > 0
  routineSavingsRate: number; // 0..100 excluding durable spikes
  dailyBudget: number;
  fixedBudget: number;
  routineBudget: number;
  dailyBudgetRatio: number;
  fixedBudgetRatio: number;
  routineBudgetRatio: number;
  subCategoryTotals: Array<{
    majorCategory: MajorCategory;
    statDimensionId: string;
    statDimensionLabel: string;
    statDimensionColor: StatDimensionColorToken;
    subCategory: string;
    amount: number;
    count: number;
  }>;
  dimensionTotals: Array<{
    id: string;
    label: string;
    shortLabel: string;
    role: StatDimensionRole;
    colorToken: StatDimensionColorToken;
    amount: number;
    count: number;
  }>;
  paymentSummary: PaymentSummary;
  lockedCount: number;
  dualLockedCount: number;
  itemCount: number;
}

export function getMonthBudgets(
  budgets: BudgetConfig,
  monthKey: string
): { dailyBudget: number; fixedBudget: number; routineBudget: number } {
  const override = budgets.monthlyOverrides?.[monthKey];
  const dailyBudget = override?.dailyBudget ?? budgets.dailyBudget;
  const fixedBudget = override?.fixedBudget ?? budgets.fixedBudget;
  return {
    dailyBudget,
    fixedBudget,
    routineBudget: dailyBudget + fixedBudget,
  };
}

export function calculatePeriodSummary(
  expenses: ExpenseRecord[],
  incomes: IncomeRecord[],
  budgets: BudgetConfig,
  monthKey: string, // 'YYYY-MM', 'ALL', 'DAY:YYYY-MM-DD', or 'RANGE:YYYY-MM-DD~YYYY-MM-DD'
  accounts: PaymentAccount[] = [],
  settings?: Partial<HouseholdSettings>
): PeriodSummary {
  const filteredExpenses = expenses.filter((e) =>
    matchesPeriodFilter(e.date, monthKey)
  );
  const filteredIncomes = incomes.filter((i) =>
    matchesPeriodFilter(i.date, monthKey)
  );

  const statExpenses = expandExpensesForStats(filteredExpenses);

  let dailyTotal = 0;
  let fixedTotal = 0;
  let durableTotal = 0;
  let lockedCount = 0;
  let dualLockedCount = 0;

  const subMap = new Map<
    string,
    {
      majorCategory: MajorCategory;
      statDimensionId: string;
      statDimensionLabel: string;
      statDimensionColor: StatDimensionColorToken;
      subCategory: string;
      amount: number;
      count: number;
    }
  >();
  const configuredDimensions = getEffectiveStatDimensions(settings);
  const dimMap = new Map<
    string,
    {
      id: string;
      label: string;
      shortLabel: string;
      role: StatDimensionRole;
      colorToken: StatDimensionColorToken;
      amount: number;
      count: number;
    }
  >();
  for (const dim of configuredDimensions) {
    dimMap.set(dim.id, {
      id: dim.id,
      label: dim.label,
      shortLabel: dim.shortLabel,
      role: dim.role,
      colorToken: dim.colorToken,
      amount: 0,
      count: 0,
    });
  }

  for (const exp of filteredExpenses) {
    if (exp.lockByA || exp.lockByB) lockedCount += 1;
    if (exp.lockByA && exp.lockByB) dualLockedCount += 1;
  }

  for (const exp of statExpenses) {
    const amount = Number(exp.amount) || 0;
    const resolvedMeta = resolveExpenseMajorCategoryMeta(exp, settings);
    const statGroup = resolvedMeta.statGroup;
    if (statGroup === 'daily') dailyTotal += amount;
    else if (statGroup === 'fixed') fixedTotal += amount;
    else if (statGroup === 'durable') durableTotal += amount;

    const existingDim = dimMap.get(resolvedMeta.statDimensionId);
    if (existingDim) {
      existingDim.amount = roundCents(existingDim.amount + amount);
      existingDim.count += 1;
    } else {
      dimMap.set(resolvedMeta.statDimensionId, {
        id: resolvedMeta.statDimensionId,
        label: resolvedMeta.statDimensionLabel,
        shortLabel: resolvedMeta.statDimensionLabel,
        role: statGroup,
        colorToken: resolvedMeta.statDimensionColor,
        amount: roundCents(amount),
        count: 1,
      });
    }

    const key = `${resolvedMeta.statDimensionId}::${exp.subCategory}`;
    const existing = subMap.get(key);
    if (existing) {
      existing.amount = roundCents(existing.amount + amount);
      existing.count += 1;
    } else {
      subMap.set(key, {
        majorCategory: statGroup,
        statDimensionId: resolvedMeta.statDimensionId,
        statDimensionLabel: resolvedMeta.statDimensionLabel,
        statDimensionColor: resolvedMeta.statDimensionColor,
        subCategory: exp.subCategory,
        amount: roundCents(amount),
        count: 1,
      });
    }
  }

  let incomeTotal = 0;
  for (const inc of filteredIncomes) {
    incomeTotal += Number(inc.amount) || 0;
  }

  dailyTotal = roundCents(dailyTotal);
  fixedTotal = roundCents(fixedTotal);
  durableTotal = roundCents(durableTotal);
  incomeTotal = roundCents(incomeTotal);

  const routineLivingTotal = roundCents(dailyTotal + fixedTotal);
  const grandTotalOutflow = roundCents(routineLivingTotal + durableTotal);
  const routineNetSavings = roundCents(incomeTotal - routineLivingTotal);
  const totalNetSavings = roundCents(incomeTotal - grandTotalOutflow);

  const parsedPeriod = parsePeriodFilter(monthKey);
  const monthCount =
    parsedPeriod.kind === 'all' || parsedPeriod.kind === 'range'
      ? Math.max(
          1,
          new Set([
            ...filteredExpenses.map((e) => getMonthKey(e.date)),
            ...filteredIncomes.map((i) => getMonthKey(i.date)),
          ]).size
        )
      : 1;

  const budgetMonthTarget =
    parsedPeriod.kind === 'month'
      ? parsedPeriod.month
      : parsedPeriod.kind === 'day'
        ? parsedPeriod.date.slice(0, 7)
        : parsedPeriod.kind === 'range'
          ? parsedPeriod.start.slice(0, 7)
          : '';
  const baseBudgets = getMonthBudgets(budgets, budgetMonthTarget);
  const dailyBudget = roundCents(baseBudgets.dailyBudget * monthCount);
  const fixedBudget = roundCents(baseBudgets.fixedBudget * monthCount);
  const routineBudget = roundCents(dailyBudget + fixedBudget);

  return {
    monthKey,
    dailyTotal,
    fixedTotal,
    routineLivingTotal,
    durableTotal,
    grandTotalOutflow,
    incomeTotal,
    routineNetSavings,
    totalNetSavings,
    savingsRate:
      incomeTotal > 0 ? Math.round((totalNetSavings / incomeTotal) * 1000) / 10 : 0,
    routineSavingsRate:
      incomeTotal > 0 ? Math.round((routineNetSavings / incomeTotal) * 1000) / 10 : 0,
    dailyBudget,
    fixedBudget,
    routineBudget,
    dailyBudgetRatio: dailyBudget > 0 ? dailyTotal / dailyBudget : 0,
    fixedBudgetRatio: fixedBudget > 0 ? fixedTotal / fixedBudget : 0,
    routineBudgetRatio: routineBudget > 0 ? routineLivingTotal / routineBudget : 0,
    subCategoryTotals: Array.from(subMap.values()).sort((a, b) => b.amount - a.amount),
    dimensionTotals: Array.from(dimMap.values()),
    paymentSummary: calculatePaymentSummary(statExpenses, accounts),
    lockedCount,
    dualLockedCount,
    itemCount: filteredExpenses.length,
  };
}

export interface AnnualDimensionSeries {
  id: string;
  label: string;
  shortLabel: string;
  displayName: string;
  role: StatDimensionRole;
  colorToken: StatDimensionColorToken;
  colorHex: string;
  total: number;
}

export interface AnnualMonthPoint {
  month: string; // 'YYYY-MM'
  monthLabel: string; // '1月'..'12月'
  daily: number;
  fixed: number;
  routine: number; // daily + fixed
  durable: number;
  byDimension: Record<string, number>;
  total: number;
  income: number;
  hasActivity: boolean;
}

export interface AnnualSummary {
  year: string;
  months: AnnualMonthPoint[];
  dimensions: AnnualDimensionSeries[];
  activeMonthCount: number;
  totalDaily: number;
  totalFixed: number;
  totalRoutine: number;
  totalDurable: number;
  totalOutflow: number;
  totalIncome: number;
  avgMonthlyRoutine: number; // Average of active months EXCLUDING durables
  avgMonthlyDaily: number;
  avgMonthlyTotalWithDurables: number;
  peakRoutineMonth: AnnualMonthPoint | null;
  peakDurableMonth: AnnualMonthPoint | null;
}

export function calculateAnnualSummary(
  expenses: ExpenseRecord[],
  incomes: IncomeRecord[],
  year: string,
  settings?: Partial<HouseholdSettings>
): AnnualSummary {
  const configuredDimensions = getEffectiveStatDimensions(settings);
  const dimSeriesMap = new Map<string, AnnualDimensionSeries>();
  for (const dim of configuredDimensions) {
    const colorMeta =
      STAT_DIMENSION_COLORS[dim.colorToken] || STAT_DIMENSION_COLORS.teal;
    dimSeriesMap.set(dim.id, {
      id: dim.id,
      label: dim.label,
      shortLabel: dim.shortLabel,
      displayName: getDimensionDisplayName(dim.shortLabel),
      role: dim.role,
      colorToken: dim.colorToken,
      colorHex: colorMeta.hex,
      total: 0,
    });
  }

  const months: AnnualMonthPoint[] = Array.from({ length: 12 }, (_, idx) => {
    const mm = String(idx + 1).padStart(2, '0');
    const byDimension: Record<string, number> = {};
    for (const dim of configuredDimensions) {
      byDimension[dim.id] = 0;
    }
    return {
      month: `${year}-${mm}`,
      monthLabel: `${idx + 1}月`,
      daily: 0,
      fixed: 0,
      routine: 0,
      durable: 0,
      byDimension,
      total: 0,
      income: 0,
      hasActivity: false,
    };
  });

  const statExpenses = expandExpensesForStats(expenses);
  for (const exp of statExpenses) {
    if (getYearKey(exp.date) !== year) continue;
    const monthIndex = Number(exp.date.slice(5, 7)) - 1;
    if (monthIndex < 0 || monthIndex > 11) continue;
    const bucket = months[monthIndex];
    const amt = Number(exp.amount) || 0;
    const resolvedMeta = resolveExpenseMajorCategoryMeta(exp, settings);
    const statGroup = resolvedMeta.statGroup;
    if (statGroup === 'daily') bucket.daily += amt;
    else if (statGroup === 'fixed') bucket.fixed += amt;
    else if (statGroup === 'durable') bucket.durable += amt;

    bucket.byDimension[resolvedMeta.statDimensionId] =
      (bucket.byDimension[resolvedMeta.statDimensionId] || 0) + amt;

    const existingSeries = dimSeriesMap.get(resolvedMeta.statDimensionId);
    if (existingSeries) {
      existingSeries.total = roundCents(existingSeries.total + amt);
    } else {
      const colorMeta =
        STAT_DIMENSION_COLORS[resolvedMeta.statDimensionColor] ||
        STAT_DIMENSION_COLORS.teal;
      dimSeriesMap.set(resolvedMeta.statDimensionId, {
        id: resolvedMeta.statDimensionId,
        label: resolvedMeta.statDimensionLabel,
        shortLabel: resolvedMeta.statDimensionLabel,
        displayName: getDimensionDisplayName(resolvedMeta.statDimensionLabel),
        role: statGroup,
        colorToken: resolvedMeta.statDimensionColor,
        colorHex: colorMeta.hex,
        total: roundCents(amt),
      });
    }

    bucket.hasActivity = true;
  }

  for (const inc of incomes) {
    if (getYearKey(inc.date) !== year) continue;
    const monthIndex = Number(inc.date.slice(5, 7)) - 1;
    if (monthIndex < 0 || monthIndex > 11) continue;
    const bucket = months[monthIndex];
    bucket.income += Number(inc.amount) || 0;
    bucket.hasActivity = true;
  }

  let totalDaily = 0;
  let totalFixed = 0;
  let totalDurable = 0;
  let totalIncome = 0;
  let activeMonths: AnnualMonthPoint[] = [];

  for (const m of months) {
    m.daily = roundCents(m.daily);
    m.fixed = roundCents(m.fixed);
    m.durable = roundCents(m.durable);
    for (const dimId of Object.keys(m.byDimension)) {
      m.byDimension[dimId] = roundCents(m.byDimension[dimId]);
    }
    m.routine = roundCents(m.daily + m.fixed);
    m.total = roundCents(m.routine + m.durable);
    m.income = roundCents(m.income);

    totalDaily += m.daily;
    totalFixed += m.fixed;
    totalDurable += m.durable;
    totalIncome += m.income;
    if (m.total > 0 || m.income > 0) {
      activeMonths.push(m);
    }
  }

  totalDaily = roundCents(totalDaily);
  totalFixed = roundCents(totalFixed);
  totalDurable = roundCents(totalDurable);
  const totalRoutine = roundCents(totalDaily + totalFixed);
  const totalOutflow = roundCents(totalRoutine + totalDurable);
  totalIncome = roundCents(totalIncome);

  const activeCount = Math.max(1, activeMonths.length);
  const avgMonthlyRoutine =
    activeMonths.length > 0 ? roundCents(totalRoutine / activeCount) : 0;
  const avgMonthlyDaily =
    activeMonths.length > 0 ? roundCents(totalDaily / activeCount) : 0;
  const avgMonthlyTotalWithDurables =
    activeMonths.length > 0 ? roundCents(totalOutflow / activeCount) : 0;

  const peakRoutineMonth =
    activeMonths.length > 0
      ? activeMonths.reduce((best, cur) => (cur.routine > best.routine ? cur : best))
      : null;

  const peakDurableMonth =
    activeMonths.some((m) => m.durable > 0)
      ? activeMonths.reduce((best, cur) => (cur.durable > best.durable ? cur : best))
      : null;

  return {
    year,
    months,
    dimensions: Array.from(dimSeriesMap.values()),
    activeMonthCount: activeMonths.length,
    totalDaily,
    totalFixed,
    totalRoutine,
    totalDurable,
    totalOutflow,
    totalIncome,
    avgMonthlyRoutine,
    avgMonthlyDaily,
    avgMonthlyTotalWithDurables,
    peakRoutineMonth,
    peakDurableMonth,
  };
}

export type ExportGranularity = 'day' | 'week' | 'month' | 'year' | 'custom' | 'all';

export const SUBCATEGORY_ICONS: Record<string, string> = {
  买菜生鲜: '🥬',
  外卖简餐: '🍱',
  外出餐饮: '🍽️',
  水果零食: '🍎',
  纸巾日化: '🧻',
  洗护个护: '🧴',
  交通出行: '🚇',
  医疗健康: '💊',
  其他日常: '🛒',
  房租: '🏠',
  水费: '💧',
  电费: '⚡',
  燃气费: '🔥',
  物业管理费: '🏢',
  宽带网络: '🌐',
  停车费: '🅿️',
  家庭订阅: '📺',
  其他固定账单: '📄',
  大家电: '🧊',
  小家电: '🔌',
  床垫床架: '🛏️',
  床上用品: '🛌',
  客厅家具: '🛋️',
  厨房设备: '🍳',
  收纳软装: '📦',
  搬家安装: '🚚',
  其他耐用品: '🪑',
};

export function getExpenseIcon(
  exp: Pick<
    ExpenseRecord,
    'majorCategory' | 'majorCategoryId' | 'majorCategoryLabel' | 'subCategory' | 'isMerged'
  >,
  settings?: Partial<HouseholdSettings>
): string {
  if (exp.isMerged) return '📦';
  return (
    SUBCATEGORY_ICONS[exp.subCategory] ||
    resolveExpenseMajorCategoryMeta(exp, settings).icon
  );
}

export function getLockIcon(record: Pick<LockState, 'lockByA' | 'lockByB'>): string {
  if (record.lockByA && record.lockByB) return '🔒';
  if (record.lockByA || record.lockByB) return '🔐';
  return '🔓';
}

export function getWeekdayLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return '';
  const dt = new Date(Date.UTC(y, m - 1, d));
  const names = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  return names[dt.getUTCDay()] || '';
}

/**
 * Compute ISO week string 'YYYY-Www' for a YYYY-MM-DD date string
 */
export function getIsoWeekKey(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return '';
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayNum = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((dt.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/**
 * Given 'YYYY-Www', returns Monday..Sunday bounds ['YYYY-MM-DD', 'YYYY-MM-DD']
 */
export function getWeekRange(weekKey: string): { start: string; end: string } | null {
  const match = /^(\d{4})-W(\d{2})$/.exec(weekKey);
  if (!match) return null;
  const year = Number(match[1]);
  const week = Number(match[2]);
  if (week < 1 || week > 53) return null;

  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7;
  const mondayWeek1 = new Date(jan4.getTime());
  mondayWeek1.setUTCDate(jan4.getUTCDate() - (jan4Day - 1));

  const monday = new Date(mondayWeek1.getTime());
  monday.setUTCDate(mondayWeek1.getUTCDate() + (week - 1) * 7);

  const sunday = new Date(monday.getTime());
  sunday.setUTCDate(monday.getUTCDate() + 6);

  return {
    start: monday.toISOString().slice(0, 10),
    end: sunday.toISOString().slice(0, 10),
  };
}

export function parseCustomDateRange(
  target: string
): { start: string; end: string } | null {
  const parts = target.split(/[~/,]/).map((s) => s.trim());
  if (parts.length !== 2) return null;
  const [rawStart, rawEnd] = parts;
  const isoRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!isoRegex.test(rawStart) || !isoRegex.test(rawEnd)) return null;
  return rawStart <= rawEnd
    ? { start: rawStart, end: rawEnd }
    : { start: rawEnd, end: rawStart };
}

export type ParsedPeriodFilter =
  | { kind: 'all' }
  | { kind: 'month'; month: string }
  | { kind: 'day'; date: string }
  | { kind: 'range'; start: string; end: string };

export function isCustomPeriodKey(periodKey: string): boolean {
  return periodKey.startsWith('DAY:') || periodKey.startsWith('RANGE:');
}

export function parsePeriodFilter(periodKey: string): ParsedPeriodFilter {
  if (!periodKey || periodKey === 'ALL') {
    return { kind: 'all' };
  }
  if (periodKey.startsWith('DAY:')) {
    const raw = periodKey.slice(4).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      return { kind: 'day', date: raw };
    }
    return { kind: 'all' };
  }
  if (periodKey.startsWith('RANGE:')) {
    const range = parseCustomDateRange(periodKey.slice(6).trim());
    if (range) {
      return { kind: 'range', start: range.start, end: range.end };
    }
    return { kind: 'all' };
  }
  return { kind: 'month', month: periodKey };
}

export function matchesPeriodFilter(dateStr: string, periodKey: string): boolean {
  const parsed = parsePeriodFilter(periodKey);
  if (parsed.kind === 'all') return true;
  if (parsed.kind === 'day') return dateStr === parsed.date;
  if (parsed.kind === 'range') {
    return dateStr >= parsed.start && dateStr <= parsed.end;
  }
  return getMonthKey(dateStr) === parsed.month;
}

export function getPeriodFilterShortLabel(
  periodKey: string,
  compact = false
): string {
  const parsed = parsePeriodFilter(periodKey);
  if (parsed.kind === 'all') return compact ? '全部' : '起租至今全部';
  if (parsed.kind === 'month') return parsed.month;
  if (parsed.kind === 'day') {
    return compact ? `${parsed.date.slice(5)}` : `${parsed.date} 单日`;
  }
  if (parsed.start === parsed.end) {
    return compact ? `${parsed.start.slice(5)}` : `${parsed.start} 单日`;
  }
  const sameYear = parsed.start.slice(0, 4) === parsed.end.slice(0, 4);
  if (compact) {
    return `${parsed.start.slice(5)}~${parsed.end.slice(5)}`;
  }
  return sameYear
    ? `${parsed.start} ~ ${parsed.end.slice(5)}`
    : `${parsed.start} ~ ${parsed.end}`;
}

export function getPeriodDefaultMonth(periodKey: string): string {
  const parsed = parsePeriodFilter(periodKey);
  if (parsed.kind === 'day') return parsed.date.slice(0, 7);
  if (parsed.kind === 'range') return parsed.start.slice(0, 7);
  if (parsed.kind === 'month') return parsed.month;
  return 'ALL';
}

export function calculateSelectedTotal(
  items: ReadonlyArray<{ id: string; amount: number }>,
  selectedMap: Record<string, boolean>
): { count: number; total: number } {
  let count = 0;
  let total = 0;
  for (const item of items) {
    if (selectedMap[item.id]) {
      count += 1;
      total += Number(item.amount) || 0;
    }
  }
  return {
    count,
    total: roundCents(total),
  };
}

export function parseSearchTerms(query: string): string[] {
  if (!query || !query.trim()) return [];
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const part of query.split(/[;；]+/)) {
    const clean = part.trim().toLowerCase();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      terms.push(clean);
    }
  }
  return terms;
}

export function matchesAnySearchTerm(
  fields: ReadonlyArray<string | undefined | null>,
  terms: ReadonlyArray<string>
): boolean {
  if (terms.length === 0) return true;
  const haystacks: string[] = [];
  for (const f of fields) {
    if (typeof f === 'string' && f.length > 0) {
      haystacks.push(f.toLowerCase());
    }
  }
  if (haystacks.length === 0) return false;
  return terms.some((term) => haystacks.some((h) => h.includes(term)));
}

export function filterExpensesByGranularity(
  expenses: ExpenseRecord[],
  granularity: ExportGranularity,
  target: string
): ExpenseRecord[] {
  return expenses
    .filter((e) => {
      if (granularity === 'all') return true;
      if (granularity === 'day') return e.date === target;
      if (granularity === 'week') {
        const range = getWeekRange(target);
        if (!range) return getIsoWeekKey(e.date) === target;
        return e.date >= range.start && e.date <= range.end;
      }
      if (granularity === 'month') return getMonthKey(e.date) === target;
      if (granularity === 'year') return getYearKey(e.date) === target;
      if (granularity === 'custom') {
        const range = parseCustomDateRange(target);
        if (!range) return true;
        return e.date >= range.start && e.date <= range.end;
      }
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function filterIncomesByGranularity(
  incomes: IncomeRecord[],
  granularity: ExportGranularity,
  target: string
): IncomeRecord[] {
  return incomes
    .filter((i) => {
      if (granularity === 'all') return true;
      if (granularity === 'day') return i.date === target;
      if (granularity === 'week') {
        const range = getWeekRange(target);
        if (!range) return getIsoWeekKey(i.date) === target;
        return i.date >= range.start && i.date <= range.end;
      }
      if (granularity === 'month') return getMonthKey(i.date) === target;
      if (granularity === 'year') return getYearKey(i.date) === target;
      if (granularity === 'custom') {
        const range = parseCustomDateRange(target);
        if (!range) return true;
        return i.date >= range.start && i.date <= range.end;
      }
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function getPeriodLabel(granularity: ExportGranularity, target: string): string {
  if (granularity === 'day') return `每日 (${target})`;
  if (granularity === 'week') {
    const range = getWeekRange(target);
    return range ? `星期 (${target} · ${range.start} 至 ${range.end})` : `星期 (${target})`;
  }
  if (granularity === 'month') return `月份 (${target})`;
  if (granularity === 'year') return `年度 (${target}年)`;
  if (granularity === 'custom') {
    const range = parseCustomDateRange(target);
    return range ? `自定义周期 (${range.start} 至 ${range.end})` : '自定义周期';
  }
  return '起租至今全部';
}

export function getAvailableMonths(
  expenses: ExpenseRecord[],
  incomes: IncomeRecord[],
  moveInDate?: string
): string[] {
  const set = new Set<string>();
  set.add(new Date().toISOString().slice(0, 7));
  for (const e of expenses) set.add(getMonthKey(e.date));
  for (const i of incomes) set.add(getMonthKey(i.date));
  if (moveInDate && moveInDate.length >= 7) {
    set.add(getMonthKey(moveInDate));
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

export function getAvailableYears(
  expenses: ExpenseRecord[],
  incomes: IncomeRecord[]
): string[] {
  const set = new Set<string>();
  set.add(String(new Date().getFullYear()));
  for (const e of expenses) set.add(getYearKey(e.date));
  for (const i of incomes) set.add(getYearKey(i.date));
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

export function generateExpensesCsv(
  expenses: ExpenseRecord[],
  settings: HouseholdSettings,
  options?: {
    incomes?: IncomeRecord[];
    periodLabel?: string;
  }
): string {
  const incomes = options?.incomes || [];
  const periodLabel = options?.periodLabel || '全部消费记录';

  const statExpenses = expandExpensesForStats(expenses);
  const dailyTotal = roundCents(
    statExpenses
      .filter((e) => resolveExpenseMajorCategoryMeta(e, settings).statGroup === 'daily')
      .reduce((s, e) => s + e.amount, 0)
  );
  const fixedTotal = roundCents(
    statExpenses
      .filter((e) => resolveExpenseMajorCategoryMeta(e, settings).statGroup === 'fixed')
      .reduce((s, e) => s + e.amount, 0)
  );
  const durableTotal = roundCents(
    statExpenses
      .filter((e) => resolveExpenseMajorCategoryMeta(e, settings).statGroup === 'durable')
      .reduce((s, e) => s + e.amount, 0)
  );
  const routineTotal = roundCents(dailyTotal + fixedTotal);
  const grandTotal = roundCents(routineTotal + durableTotal);
  const incomeTotal = roundCents(incomes.reduce((s, i) => s + i.amount, 0));
  const paymentSummary = calculatePaymentSummary(statExpenses, settings.accounts);

  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const summaryRows: Array<Array<string | number>> = [
    ['📊 账本导出汇总', settings.householdName, '统计范围', periodLabel],
    [
      '🛒 日常消费合计',
      dailyTotal.toFixed(2),
      '🏠 固定周期合计',
      fixedTotal.toFixed(2),
      '📌 日常维持合计(不含耐用品)',
      routineTotal.toFixed(2),
    ],
    [
      '🛋️ 一次性耐用品合计',
      durableTotal.toFixed(2),
      '💳 总支出合计',
      grandTotal.toFixed(2),
      '💰 周期收入合计',
      incomeTotal.toFixed(2),
    ],
    [
      `${settings.partnerA.name} 支付`,
      paymentSummary.paidByA.toFixed(2),
      `${settings.partnerB.name} 支付`,
      paymentSummary.paidByB.toFixed(2),
      '共同账户支付',
      paymentSummary.paidByShared.toFixed(2),
    ],
    [],
  ];

  const headers = [
    '图标',
    '日期',
    '星期',
    '消费项目',
    '支出大类',
    '细分分类',
    '金额(元)',
    '购买平台来源',
    '付款人',
    '支付渠道',
    '付款账户(含归属)',
    '锁定图标',
    `${settings.partnerA.name}锁定`,
    `${settings.partnerB.name}锁定`,
    '锁定状态',
    '备注',
  ];

  const rows: Array<Array<string | number>> = [];
  for (const e of expenses) {
    const lockIcon = getLockIcon(e);
    const payerLabel = getPayerLabel(resolveExpensePayer(e, settings.accounts), settings);
    const chMeta = getChannelMeta(e.paymentChannel);
    const accountLabel = resolveExpenseAccountLabel(e, settings);
    const lockLabel =
      e.lockByA && e.lockByB
        ? '双方确认锁定'
        : e.lockByA
          ? `${settings.partnerA.name}单方锁定`
          : e.lockByB
            ? `${settings.partnerB.name}单方锁定`
            : '未锁定';

    if (e.isMerged) {
      const splitItems = Array.isArray(e.splitItems) ? e.splitItems : [];
      const mergedSummary = getMergedSplitSummary(e);
      const tags: string[] = [];
      if (mergedSummary.giftCount > 0) {
        tags.push(`含 ${mergedSummary.giftCount} 赠品`);
      }
      if (mergedSummary.refundCount > 0) {
        tags.push(
          `含 ${mergedSummary.refundCount} 退货退款，已退 ¥${mergedSummary.refundTotal.toFixed(2)}`
        );
      }
      const parentDesc =
        tags.length > 0
          ? `📦 合单 (${splitItems.length} 笔明细，${tags.join('，')})`
          : `📦 合单 (${splitItems.length} 笔明细)`;
      const parentNotes =
        mergedSummary.refundCount > 0
          ? [
              `原合单总额 ¥${mergedSummary.originalAmount.toFixed(2)}，已退 ¥${mergedSummary.refundTotal.toFixed(2)}`,
              e.notes || '',
            ]
              .filter(Boolean)
              .join('；')
          : e.notes || '';

      rows.push([
        '📦',
        e.date,
        getWeekdayLabel(e.date),
        e.title,
        parentDesc,
        '合单汇总',
        e.amount.toFixed(2),
        getPurchaseSourceLabel(e.purchaseSource),
        payerLabel,
        `${chMeta.icon} ${chMeta.label}`,
        accountLabel,
        lockIcon,
        e.lockByA ? '是' : '否',
        e.lockByB ? '是' : '否',
        `${lockIcon} ${lockLabel}`,
        parentNotes,
      ]);

      for (const item of splitItems) {
        const isGift = isGiftSplitItem(item);
        const isRefunded = isRefundedSplitItem(item);
        const childIcon = getExpenseIcon(
          {
            majorCategory: item.majorCategory,
            majorCategoryId: item.majorCategoryId,
            majorCategoryLabel: item.majorCategoryLabel,
            subCategory: item.subCategory,
          },
          settings
        );
        const childMajor = resolveExpenseMajorCategoryMeta(
          {
            majorCategory: item.majorCategory,
            majorCategoryId: item.majorCategoryId,
            majorCategoryLabel: item.majorCategoryLabel,
          },
          settings
        );
        const baseTitle = isGift ? formatGiftCsvTitle(item.title) : item.title;
        const displayTitle = isRefunded ? `【已退货退款】${baseTitle}` : baseTitle;
        const refundAmt = Number(item.refundAmount) || 0;
        const childNotes = isRefunded
          ? [
              `原价 ¥${item.amount.toFixed(2)}，实退 ¥${refundAmt.toFixed(2)}（不计入总账）`,
              item.notes || '',
            ]
              .filter(Boolean)
              .join('；')
          : item.notes || '';
        rows.push([
          isRefunded ? '↩️' : isGift ? '🎁' : childIcon,
          e.date,
          getWeekdayLabel(e.date),
          `  ↳ ${displayTitle}`,
          `${childMajor.icon} ${childMajor.shortLabel}`,
          `${childIcon} ${item.subCategory}`,
          isRefunded ? '0.00' : item.amount.toFixed(2),
          getPurchaseSourceLabel(item.purchaseSource),
          payerLabel,
          `${chMeta.icon} ${chMeta.label}`,
          accountLabel,
          lockIcon,
          e.lockByA ? '是' : '否',
          e.lockByB ? '是' : '否',
          `${lockIcon} ${lockLabel}`,
          childNotes,
        ]);
      }
      continue;
    }

    const icon = getExpenseIcon(e, settings);
    const majorMeta = resolveExpenseMajorCategoryMeta(e, settings);
    const sourceLabel = getPurchaseSourceLabel(e.purchaseSource);
    rows.push([
      icon,
      e.date,
      getWeekdayLabel(e.date),
      e.title,
      `${majorMeta.icon} ${majorMeta.shortLabel}`,
      `${icon} ${e.subCategory}`,
      e.amount.toFixed(2),
      sourceLabel,
      payerLabel,
      `${chMeta.icon} ${chMeta.label}`,
      accountLabel,
      lockIcon,
      e.lockByA ? '是' : '否',
      e.lockByB ? '是' : '否',
      `${lockIcon} ${lockLabel}`,
      e.notes || '',
    ]);
  }

  const allLines = [
    ...summaryRows.map((r) => r.map(escape).join(',')),
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ];

  return '\uFEFF' + allLines.join('\n');
}

export interface LedgerFilterCriteria {
  selectedMonth: string;
  searchTerms: string[];
  majorIds: string[];
  subCategories: string[];
  sources: string[];
  payers: PayerType[];
  channels: PaymentChannel[];
  accountIds: string[];
  lockStatuses: LockStatus[];
}

export function matchesMultiSource(
  purchaseSource: string | undefined,
  selectedSources: string[]
): boolean {
  if (selectedSources.length === 0) return true;
  const trimmed = (purchaseSource || '').trim();
  return selectedSources.some((src) =>
    src === 'NONE' ? trimmed === '' : trimmed === src
  );
}

export function getMajorCategoryIdsByRoles(
  roles: MajorCategory[],
  settings?: Partial<HouseholdSettings>
): string[] {
  const categories = getEffectiveCategories(settings);
  const matched = categories
    .filter((cat) =>
      roles.includes(resolveStatDimensionMeta(cat.statGroup, settings).role)
    )
    .map((cat) => cat.id);
  return matched.length > 0 ? matched : [...roles];
}

function matchesMajorCategoryFilter(
  exp: Pick<ExpenseRecord, 'majorCategory' | 'majorCategoryId' | 'majorCategoryLabel'>,
  majorIds: string[],
  settings: HouseholdSettings
): boolean {
  if (majorIds.length === 0) return true;
  const resolved = resolveExpenseMajorCategoryMeta(exp, settings);
  const rawId = exp.majorCategoryId || exp.majorCategory;
  return majorIds.includes(resolved.id) || majorIds.includes(rawId);
}

export function matchesSplitItemFilters(
  item: SplitExpenseItem,
  criteria: Pick<
    LedgerFilterCriteria,
    'majorIds' | 'subCategories' | 'sources' | 'searchTerms'
  >,
  settings: HouseholdSettings,
  options?: {
    ignoreSourceCheck?: boolean;
    ignoreSearchCheck?: boolean;
  }
): boolean {
  if (!matchesMajorCategoryFilter(item, criteria.majorIds, settings)) {
    return false;
  }

  if (
    criteria.subCategories.length > 0 &&
    !criteria.subCategories.includes(item.subCategory)
  ) {
    return false;
  }

  if (
    !options?.ignoreSourceCheck &&
    !matchesMultiSource(item.purchaseSource, criteria.sources)
  ) {
    return false;
  }

  if (!options?.ignoreSearchCheck && criteria.searchTerms.length > 0) {
    const itemMeta = resolveExpenseMajorCategoryMeta(
      {
        majorCategory: item.majorCategory,
        majorCategoryId: item.majorCategoryId,
        majorCategoryLabel: item.majorCategoryLabel,
      },
      settings
    );
    const hit = matchesAnySearchTerm(
      [
        item.title,
        item.subCategory,
        itemMeta.shortLabel,
        itemMeta.label,
        item.purchaseSource || '无来源',
        item.notes,
      ],
      criteria.searchTerms
    );
    if (!hit) return false;
  }

  return true;
}

export function filterLedgerExpenses(
  expenses: ExpenseRecord[],
  criteria: LedgerFilterCriteria,
  settings: HouseholdSettings
): ExpenseRecord[] {
  return expenses
    .filter((e) => {
      if (!matchesPeriodFilter(e.date, criteria.selectedMonth)) {
        return false;
      }

      const effectivePayer = resolveExpensePayer(e, settings.accounts);
      if (
        criteria.payers.length > 0 &&
        !criteria.payers.includes(effectivePayer)
      ) {
        return false;
      }

      if (
        criteria.channels.length > 0 &&
        !criteria.channels.includes(e.paymentChannel || 'other')
      ) {
        return false;
      }

      if (
        criteria.accountIds.length > 0 &&
        (!e.accountId || !criteria.accountIds.includes(e.accountId))
      ) {
        return false;
      }

      if (
        criteria.lockStatuses.length > 0 &&
        !criteria.lockStatuses.includes(getLockStatus(e))
      ) {
        return false;
      }

      const payerLabel = getPayerLabel(effectivePayer, settings);
      const chMeta = getChannelMeta(e.paymentChannel);
      const accountLabel = resolveExpenseAccountLabel(e, settings);

      if (e.isMerged) {
        const splitItems = Array.isArray(e.splitItems) ? e.splitItems : [];
        const parentSourceHit = matchesMultiSource(
          e.purchaseSource,
          criteria.sources
        );
        const parentSearchHit =
          criteria.searchTerms.length === 0 ||
          matchesAnySearchTerm(
            [
              e.title,
              e.date,
              e.purchaseSource || '无来源',
              e.notes,
              payerLabel,
              chMeta.label,
              accountLabel,
              '合单',
            ],
            criteria.searchTerms
          );

        const hasCategoryFilter =
          criteria.majorIds.length > 0 || criteria.subCategories.length > 0;

        if (hasCategoryFilter) {
          return splitItems.some((item) =>
            matchesSplitItemFilters(item, criteria, settings, {
              ignoreSourceCheck: parentSourceHit,
              ignoreSearchCheck: parentSearchHit,
            })
          );
        }

        if (criteria.sources.length > 0 && !parentSourceHit) {
          const anyChildSourceHit = splitItems.some((item) =>
            matchesSplitItemFilters(item, criteria, settings, {
              ignoreSearchCheck: parentSearchHit,
            })
          );
          if (!anyChildSourceHit) return false;
        }

        if (criteria.searchTerms.length > 0 && !parentSearchHit) {
          const anyChildSearchHit = splitItems.some((item) =>
            matchesSplitItemFilters(item, criteria, settings, {
              ignoreSourceCheck: parentSourceHit,
            })
          );
          if (!anyChildSearchHit) return false;
        }

        return true;
      }

      if (!matchesMajorCategoryFilter(e, criteria.majorIds, settings)) {
        return false;
      }

      if (
        criteria.subCategories.length > 0 &&
        !criteria.subCategories.includes(e.subCategory)
      ) {
        return false;
      }

      if (!matchesMultiSource(e.purchaseSource, criteria.sources)) {
        return false;
      }

      if (criteria.searchTerms.length > 0) {
        const expMeta = resolveExpenseMajorCategoryMeta(e, settings);
        const hit = matchesAnySearchTerm(
          [
            e.title,
            e.date,
            e.subCategory,
            expMeta.shortLabel,
            expMeta.label,
            e.purchaseSource || '无来源',
            e.notes,
            payerLabel,
            chMeta.label,
            accountLabel,
          ],
          criteria.searchTerms
        );
        if (!hit) return false;
      }

      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function filterLedgerIncomes(
  incomes: IncomeRecord[],
  criteria: Pick<
    LedgerFilterCriteria,
    'selectedMonth' | 'searchTerms' | 'lockStatuses'
  >,
  settings: HouseholdSettings
): IncomeRecord[] {
  return incomes
    .filter((inc) => {
      if (!matchesPeriodFilter(inc.date, criteria.selectedMonth)) {
        return false;
      }
      if (
        criteria.lockStatuses.length > 0 &&
        !criteria.lockStatuses.includes(getLockStatus(inc))
      ) {
        return false;
      }
      if (criteria.searchTerms.length > 0) {
        const recipientLabel =
          inc.recipient === 'A'
            ? settings.partnerA.name
            : inc.recipient === 'B'
              ? settings.partnerB.name
              : '共同账户';
        const hit = matchesAnySearchTerm(
          [inc.title, inc.date, inc.category, recipientLabel, inc.notes],
          criteria.searchTerms
        );
        if (!hit) return false;
      }
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

export interface MergedOrderDraft {
  title: string;
  date: string;
  amount: number;
  payer: PayerType;
  paymentChannel: PaymentChannel;
  accountId: string;
  purchaseSource: string;
  splitItems: SplitExpenseItem[];
  sourceIds: string[];
  lockedExpenses: ExpenseRecord[];
}

export function buildMergedOrderDraft(
  selectedExpenses: ExpenseRecord[],
  settings: HouseholdSettings
): MergedOrderDraft {
  const sorted = [...selectedExpenses].sort((a, b) =>
    b.date.localeCompare(a.date)
  );
  const lockedExpenses = sorted.filter((e) => e.lockByA || e.lockByB);

  const splitItems: SplitExpenseItem[] = [];
  let seq = 1;
  for (const exp of sorted) {
    if (exp.isMerged && Array.isArray(exp.splitItems) && exp.splitItems.length > 0) {
      for (const child of exp.splitItems) {
        splitItems.push({
          ...child,
          id: `sp-merge-${seq++}-${child.id.slice(-6)}`,
        });
      }
    } else {
      const meta = resolveExpenseMajorCategoryMeta(exp, settings);
      splitItems.push({
        id: `sp-merge-${seq++}-${exp.id.slice(-6)}`,
        title: exp.title,
        majorCategory: meta.statGroup,
        majorCategoryId: meta.id,
        majorCategoryLabel: meta.label,
        subCategory: exp.subCategory || '其他',
        amount: roundCents(exp.amount),
        purchaseSource: exp.purchaseSource?.trim() || undefined,
        notes: exp.notes?.trim() || undefined,
      });
    }
  }

  const grossTotal = roundCents(
    splitItems.reduce((sum, item) => sum + item.amount, 0)
  );
  const refundTotal = roundCents(
    splitItems.reduce(
      (sum, item) =>
        sum + (isRefundedSplitItem(item) ? Math.max(0, Number(item.refundAmount) || 0) : 0),
      0
    )
  );
  const totalAmount = roundCents(Math.max(0, grossTotal - refundTotal));

  // Pick latest date among selected expenses
  const latestDate = sorted[0]?.date || new Date().toISOString().slice(0, 10);

  // Determine common purchase source if all non-empty sources match
  const nonEmptySources = Array.from(
    new Set(
      sorted
        .map((e) => (e.purchaseSource || '').trim())
        .filter((s) => s !== '' && s !== '无来源')
    )
  );
  const commonSource = nonEmptySources.length === 1 ? nonEmptySources[0] : '';

  // Pick most frequent payer, channel, and accountId among selected expenses
  const pickMostFrequent = <T extends string>(values: T[], fallback: T): T => {
    const counts = new Map<T, number>();
    for (const v of values) {
      counts.set(v, (counts.get(v) || 0) + 1);
    }
    let best = fallback;
    let bestCount = -1;
    for (const [val, count] of counts.entries()) {
      if (count > bestCount) {
        best = val;
        bestCount = count;
      }
    }
    return best;
  };

  const resolvedPayers = sorted.map((e) =>
    resolveExpensePayer(e, settings.accounts)
  );
  const defaultPayer = pickMostFrequent<PayerType>(resolvedPayers, 'A');
  const defaultChannel = pickMostFrequent<PaymentChannel>(
    sorted.map((e) => e.paymentChannel || 'wechat'),
    'wechat'
  );
  const nonEmptyAccountIds = sorted
    .map((e) => e.accountId || '')
    .filter(Boolean);
  const defaultAccountId =
    nonEmptyAccountIds.length > 0
      ? pickMostFrequent(nonEmptyAccountIds, nonEmptyAccountIds[0])
      : '';

  const defaultTitle = commonSource
    ? `${commonSource}合单 (${splitItems.length}笔)`
    : `合并消费 (${splitItems.length}笔)`;

  return {
    title: defaultTitle,
    date: latestDate,
    amount: totalAmount,
    payer: defaultPayer,
    paymentChannel: defaultChannel,
    accountId: defaultAccountId,
    purchaseSource: commonSource,
    splitItems,
    sourceIds: sorted.map((e) => e.id),
    lockedExpenses,
  };
}

export type UtilityEnergySeriesId =
  | 'water'
  | 'electricity'
  | 'gas'
  | 'fuel'
  | 'ev_charging';

export type UtilityEnergyGroup = 'home' | 'vehicle';

export interface UtilityEnergySeriesMeta {
  id: UtilityEnergySeriesId;
  label: string;
  shortLabel: string;
  group: UtilityEnergyGroup;
  colorHex: string;
  darkColorHex: string;
  swatchClass: string;
  textClass: string;
}

export const UTILITY_ENERGY_SERIES: UtilityEnergySeriesMeta[] = [
  {
    id: 'water',
    label: '水费',
    shortLabel: '水费',
    group: 'home',
    colorHex: '#0284C7',
    darkColorHex: '#38BDF8',
    swatchClass: 'bg-sky-600 dark:bg-sky-400',
    textClass: 'text-sky-700 dark:text-sky-400',
  },
  {
    id: 'electricity',
    label: '电费',
    shortLabel: '电费',
    group: 'home',
    colorHex: '#D97706',
    darkColorHex: '#FBBF24',
    swatchClass: 'bg-amber-600 dark:bg-amber-400',
    textClass: 'text-amber-700 dark:text-amber-400',
  },
  {
    id: 'gas',
    label: '燃气',
    shortLabel: '燃气',
    group: 'home',
    colorHex: '#E11D48',
    darkColorHex: '#FB7185',
    swatchClass: 'bg-rose-600 dark:bg-rose-400',
    textClass: 'text-rose-700 dark:text-rose-400',
  },
  {
    id: 'fuel',
    label: '加油',
    shortLabel: '加油',
    group: 'vehicle',
    colorHex: '#7C3AED',
    darkColorHex: '#A78BFA',
    swatchClass: 'bg-violet-600 dark:bg-violet-400',
    textClass: 'text-violet-700 dark:text-violet-400',
  },
  {
    id: 'ev_charging',
    label: '充电',
    shortLabel: '充电',
    group: 'vehicle',
    colorHex: '#059669',
    darkColorHex: '#34D399',
    swatchClass: 'bg-emerald-600 dark:bg-emerald-400',
    textClass: 'text-emerald-700 dark:text-emerald-400',
  },
];

const STRICT_FIXED_SUBCATEGORY_MAP: Record<string, UtilityEnergySeriesId> = {
  水费: 'water',
  电费: 'electricity',
  燃气费: 'gas',
  燃气: 'gas',
  加油: 'fuel',
  加油费: 'fuel',
  充电: 'ev_charging',
  充电费: 'ev_charging',
};

/**
 * Strictly classifies an expense (or expanded merged split item) ONLY when:
 * 1) It belongs to「固定及周期性支出」(statGroup === 'fixed'), AND
 * 2) Its subCategory is strictly one of the 5 tracked subcategories:
 *    水费 / 电费 / 燃气费(燃气) / 加油(加油费) / 充电(充电费).
 * Title keywords are never used, preventing false matches such as 接线板 or 充电宝.
 */
export function classifyUtilityEnergyExpense(
  exp: Pick<
    ExpenseRecord,
    'majorCategory' | 'majorCategoryId' | 'majorCategoryLabel' | 'subCategory'
  >,
  settings?: Partial<HouseholdSettings>
): UtilityEnergySeriesId | null {
  const resolved = resolveExpenseMajorCategoryMeta(exp, settings);
  if (resolved.statGroup !== 'fixed') {
    return null;
  }
  const sub = (exp.subCategory || '').trim();
  return STRICT_FIXED_SUBCATEGORY_MAP[sub] || null;
}

const MONTH_KEY_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const match = MONTH_KEY_RE.exec(monthKey.trim());
  if (!match) return monthKey;
  const totalMonths =
    Number(match[1]) * 12 + (Number(match[2]) - 1) + deltaMonths;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = ((totalMonths % 12) + 12) % 12 + 1;
  return `${String(nextYear).padStart(4, '0')}-${String(nextMonth).padStart(2, '0')}`;
}

export function listMonthsInRange(
  startMonth: string,
  endMonth: string,
  maxMonths = 60
): string[] {
  const startOk = MONTH_KEY_RE.test(startMonth.trim());
  const endOk = MONTH_KEY_RE.test(endMonth.trim());
  if (!startOk || !endOk) return [];

  let from = startMonth.trim();
  let to = endMonth.trim();
  if (from > to) {
    [from, to] = [to, from];
  }

  const months: string[] = [];
  let cursor = from;
  while (cursor <= to && months.length < maxMonths) {
    months.push(cursor);
    if (cursor === to) break;
    cursor = shiftMonthKey(cursor, 1);
  }
  return months;
}

export interface UtilityMonthRange {
  startMonth: string;
  endMonth: string;
}

export function getSelectableUtilityMonths(
  expenses: ExpenseRecord[],
  incomes: IncomeRecord[],
  referenceMonth?: string
): string[] {
  const nowMonth =
    referenceMonth && MONTH_KEY_RE.test(referenceMonth)
      ? referenceMonth
      : new Date().toISOString().slice(0, 7);
  const currentYear = Number(nowMonth.slice(0, 4));
  let minYear = currentYear - 1;
  let maxYear = currentYear + 1;

  for (const e of expenses) {
    const y = Number(e.date?.slice(0, 4));
    if (Number.isFinite(y) && y >= 2000 && y <= 2100) {
      if (y < minYear) minYear = y;
      if (y > maxYear) maxYear = y;
    }
  }
  for (const inc of incomes) {
    const y = Number(inc.date?.slice(0, 4));
    if (Number.isFinite(y) && y >= 2000 && y <= 2100) {
      if (y < minYear) minYear = y;
      if (y > maxYear) maxYear = y;
    }
  }

  return listMonthsInRange(`${minYear}-01`, `${maxYear}-12`, 180);
}

export function getDefaultUtilityMonthRange(
  expenses: ExpenseRecord[],
  settings?: Partial<HouseholdSettings>,
  referenceMonth?: string
): UtilityMonthRange {
  const nowMonth =
    referenceMonth && MONTH_KEY_RE.test(referenceMonth)
      ? referenceMonth
      : new Date().toISOString().slice(0, 7);

  const expanded = expandExpensesForStats(expenses);
  const matchedMonths: string[] = [];
  for (const exp of expanded) {
    if (!classifyUtilityEnergyExpense(exp, settings)) continue;
    const mk = getMonthKey(exp.date);
    if (MONTH_KEY_RE.test(mk)) matchedMonths.push(mk);
  }

  if (matchedMonths.length > 0) {
    matchedMonths.sort();
    const earliest = matchedMonths[0];
    const latest = matchedMonths[matchedMonths.length - 1];
    const span = listMonthsInRange(earliest, latest);
    if (span.length >= 2 && span.length <= 12) {
      return { startMonth: earliest, endMonth: latest };
    }
    if (span.length > 12) {
      return {
        startMonth: shiftMonthKey(latest, -11),
        endMonth: latest,
      };
    }
    // Single active month: display 6-month window ending on that month for readable trend context
    return {
      startMonth: shiftMonthKey(latest, -5),
      endMonth: latest,
    };
  }

  // Fallback when no matched utility bills exist yet
  const allExpenseMonths = expenses
    .map((e) => getMonthKey(e.date))
    .filter((m) => MONTH_KEY_RE.test(m))
    .sort();
  const endMonth =
    allExpenseMonths.length > 0
      ? allExpenseMonths[allExpenseMonths.length - 1]
      : nowMonth;
  return {
    startMonth: shiftMonthKey(endMonth, -5),
    endMonth,
  };
}

export interface UtilityEnergyMonthPoint {
  month: string; // YYYY-MM
  monthIndex: number; // 0..N-1 in selected range
  label: string; // e.g. '7月' (same year) or '26/07' (cross-year)
  bySeries: Record<UtilityEnergySeriesId, number>;
  countsBySeries: Record<UtilityEnergySeriesId, number>;
  homeTotal: number;
  vehicleTotal: number;
  total: number;
  count: number;
  hasActivity: boolean;
}

export interface UtilityEnergySeriesSummary extends UtilityEnergySeriesMeta {
  total: number;
  count: number;
  activeMonthCount: number;
  avgMonthly: number;
  maxMonth: string | null;
  maxAmount: number;
}

export interface UtilityEnergyMatchedItem {
  expense: ExpenseRecord;
  seriesId: UtilityEnergySeriesId;
  seriesLabel: string;
}

export interface UtilityEnergyMonthlySummary {
  startMonth: string;
  endMonth: string;
  monthCount: number;
  spansMultipleYears: boolean;
  periodLabel: string;
  series: UtilityEnergySeriesSummary[];
  months: UtilityEnergyMonthPoint[];
  grandTotal: number;
  homeTotal: number;
  vehicleTotal: number;
  activeMonthCount: number;
  avgMonthlyTotal: number;
  matchedItems: UtilityEnergyMatchedItem[];
}

export function calculateUtilityEnergyMonthlySummary(
  expenses: ExpenseRecord[],
  periodOrYear: string | UtilityMonthRange,
  settings?: Partial<HouseholdSettings>
): UtilityEnergyMonthlySummary {
  const rawStart =
    typeof periodOrYear === 'string'
      ? `${periodOrYear}-01`
      : periodOrYear.startMonth;
  const rawEnd =
    typeof periodOrYear === 'string'
      ? `${periodOrYear}-12`
      : periodOrYear.endMonth;

  const monthKeys = listMonthsInRange(rawStart, rawEnd);
  const startMonth = monthKeys[0] || rawStart;
  const endMonth = monthKeys[monthKeys.length - 1] || rawEnd;
  const spansMultipleYears =
    startMonth.slice(0, 4) !== endMonth.slice(0, 4);

  const isFullSingleYear =
    !spansMultipleYears &&
    startMonth.endsWith('-01') &&
    endMonth.endsWith('-12') &&
    monthKeys.length === 12;

  const periodLabel = isFullSingleYear
    ? `${startMonth.slice(0, 4)} 年全年`
    : startMonth === endMonth
      ? startMonth
      : `${startMonth} 至 ${endMonth}`;

  const months: UtilityEnergyMonthPoint[] = monthKeys.map((mk, idx) => {
    const mmNum = Number(mk.slice(5, 7));
    const label = spansMultipleYears
      ? `${mk.slice(2, 4)}/${mk.slice(5, 7)}`
      : `${mmNum}月`;
    return {
      month: mk,
      monthIndex: idx,
      label,
      bySeries: {
        water: 0,
        electricity: 0,
        gas: 0,
        fuel: 0,
        ev_charging: 0,
      },
      countsBySeries: {
        water: 0,
        electricity: 0,
        gas: 0,
        fuel: 0,
        ev_charging: 0,
      },
      homeTotal: 0,
      vehicleTotal: 0,
      total: 0,
      count: 0,
      hasActivity: false,
    };
  });

  const monthBucketMap = new Map<string, UtilityEnergyMonthPoint>(
    months.map((m) => [m.month, m])
  );
  const seriesLabelMap = new Map<UtilityEnergySeriesId, string>(
    UTILITY_ENERGY_SERIES.map((s) => [s.id, s.label])
  );
  const matchedItems: UtilityEnergyMatchedItem[] = [];

  const expanded = expandExpensesForStats(expenses);
  for (const exp of expanded) {
    const mk = getMonthKey(exp.date);
    const bucket = monthBucketMap.get(mk);
    if (!bucket) continue;

    const seriesId = classifyUtilityEnergyExpense(exp, settings);
    if (!seriesId) continue;

    const amt = roundCents(Number(exp.amount) || 0);
    bucket.bySeries[seriesId] = roundCents(bucket.bySeries[seriesId] + amt);
    bucket.countsBySeries[seriesId] += 1;
    bucket.count += 1;
    bucket.hasActivity = true;

    matchedItems.push({
      expense: exp,
      seriesId,
      seriesLabel: seriesLabelMap.get(seriesId) || seriesId,
    });
  }

  let grandTotal = 0;
  let homeTotal = 0;
  let vehicleTotal = 0;
  let activeMonthCount = 0;

  for (const m of months) {
    m.homeTotal = roundCents(
      m.bySeries.water + m.bySeries.electricity + m.bySeries.gas
    );
    m.vehicleTotal = roundCents(m.bySeries.fuel + m.bySeries.ev_charging);
    m.total = roundCents(m.homeTotal + m.vehicleTotal);
    grandTotal = roundCents(grandTotal + m.total);
    homeTotal = roundCents(homeTotal + m.homeTotal);
    vehicleTotal = roundCents(vehicleTotal + m.vehicleTotal);
    if (m.hasActivity) activeMonthCount += 1;
  }

  const series: UtilityEnergySeriesSummary[] = UTILITY_ENERGY_SERIES.map((meta) => {
    let total = 0;
    let count = 0;
    let seriesActiveMonths = 0;
    let maxAmount = 0;
    let maxMonth: string | null = null;

    for (const m of months) {
      const val = m.bySeries[meta.id];
      const cnt = m.countsBySeries[meta.id];
      total = roundCents(total + val);
      count += cnt;
      if (cnt > 0) {
        seriesActiveMonths += 1;
      }
      if (val > maxAmount) {
        maxAmount = val;
        maxMonth = m.month;
      }
    }

    return {
      ...meta,
      total,
      count,
      activeMonthCount: seriesActiveMonths,
      avgMonthly:
        seriesActiveMonths > 0 ? roundCents(total / seriesActiveMonths) : 0,
      maxMonth,
      maxAmount: roundCents(maxAmount),
    };
  });

  matchedItems.sort((a, b) => b.expense.date.localeCompare(a.expense.date));

  return {
    startMonth,
    endMonth,
    monthCount: months.length,
    spansMultipleYears,
    periodLabel,
    series,
    months,
    grandTotal,
    homeTotal,
    vehicleTotal,
    activeMonthCount,
    avgMonthlyTotal:
      activeMonthCount > 0 ? roundCents(grandTotal / activeMonthCount) : 0,
    matchedItems,
  };
}

function roundCents(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}
