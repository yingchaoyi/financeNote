import type {
  AccountType,
  BudgetConfig,
  CustomMajorCategory,
  MajorCategory,
  PartnerId,
  PayerType,
  PaymentChannel,
  SplitExpenseItem,
  StatDimension,
  StatDimensionColorToken,
} from '../types/ledger';
import {
  DEFAULT_CUSTOM_CATEGORIES,
  DEFAULT_PURCHASE_SOURCES,
  DEFAULT_STAT_DIMENSIONS,
} from '../utils/finance';

const ID_REGEX = /^[a-zA-Z0-9_\-]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const VALID_MAJOR_CATEGORIES: MajorCategory[] = ['daily', 'fixed', 'durable'];
const VALID_PAYERS: PayerType[] = ['A', 'B', 'shared'];
const VALID_CHANNELS: PaymentChannel[] = [
  'wechat',
  'alipay',
  'card_direct',
  'unionpay',
  'cash',
  'other',
];
const VALID_ACCOUNT_TYPES: AccountType[] = [
  'credit_card',
  'debit_card',
  'shared_account',
  'other',
];
const VALID_DIMENSION_COLORS: StatDimensionColorToken[] = [
  'teal',
  'indigo',
  'amber',
  'rose',
  'emerald',
  'sky',
  'violet',
  'slate',
];

export function clampString(val: unknown, maxLength: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLength);
}

export function assertValidId(id: string, fieldName = 'id'): string {
  const clean = typeof id === 'string' ? id.trim() : '';
  if (!clean || clean.length > 128 || !ID_REGEX.test(clean)) {
    throw new Error(`${fieldName} 格式无效，长度须在 1-128 字符内且仅允许字母、数字、下划线或短横线。`);
  }
  return clean;
}

export function sanitizeDateStr(date: unknown, fallback?: string): string {
  const clean = clampString(date, 10);
  if (DATE_REGEX.test(clean)) return clean;
  if (fallback && DATE_REGEX.test(fallback)) return fallback;
  throw new Error('日期格式必须为 YYYY-MM-DD。');
}

export function sanitizeMemberEmails(
  ownerEmail: string,
  partnerEmail?: string
): string[] {
  const owner = clampString(ownerEmail, 120).toLowerCase();
  if (!owner || owner.length < 3 || !owner.includes('@')) {
    throw new Error('缺少有效的创建者邮箱。');
  }
  const partner = clampString(partnerEmail, 120).toLowerCase();
  if (partner && partner.length >= 3 && partner.includes('@') && partner !== owner) {
    return [owner, partner];
  }
  return [owner];
}

export function sanitizePositiveAmount(raw: unknown, label = '金额'): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0 || num > 100_000_000) {
    throw new Error(`${label}必须大于 0 且不超过 100,000,000。`);
  }
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function sanitizeNonNegativeBudget(raw: unknown, fallback: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.min(10_000_000, Math.round((num + Number.EPSILON) * 100) / 100);
}

export function sanitizeBudgets(
  budgets: Partial<BudgetConfig> | undefined,
  fallback: BudgetConfig
): {
  dailyBudget: number;
  fixedBudget: number;
  durableAnnualBudget: number;
  monthlyOverrides: Record<string, { dailyBudget?: number; fixedBudget?: number }>;
} {
  const dailyBudget = sanitizeNonNegativeBudget(
    budgets?.dailyBudget,
    fallback.dailyBudget
  );
  const fixedBudget = sanitizeNonNegativeBudget(
    budgets?.fixedBudget,
    fallback.fixedBudget
  );
  const durableAnnualBudget = Math.min(
    100_000_000,
    Math.max(
      0,
      Number.isFinite(Number(budgets?.durableAnnualBudget))
        ? Math.round(Number(budgets?.durableAnnualBudget) * 100) / 100
        : fallback.durableAnnualBudget
    )
  );

  const rawOverrides = budgets?.monthlyOverrides || fallback.monthlyOverrides || {};
  const monthlyOverrides: Record<
    string,
    { dailyBudget?: number; fixedBudget?: number }
  > = {};
  for (const [key, val] of Object.entries(rawOverrides).slice(0, 120)) {
    if (!/^\d{4}-\d{2}$/.test(key) || !val || typeof val !== 'object') continue;
    monthlyOverrides[key] = {
      ...(val.dailyBudget !== undefined
        ? { dailyBudget: sanitizeNonNegativeBudget(val.dailyBudget, dailyBudget) }
        : {}),
      ...(val.fixedBudget !== undefined
        ? { fixedBudget: sanitizeNonNegativeBudget(val.fixedBudget, fixedBudget) }
        : {}),
    };
  }

  return {
    dailyBudget,
    fixedBudget,
    durableAnnualBudget,
    monthlyOverrides,
  };
}

export function sanitizeStatDimensions(
  raw: unknown,
  fallback: StatDimension[] = DEFAULT_STAT_DIMENSIONS
): StatDimension[] {
  const safeFallback =
    Array.isArray(fallback) && fallback.length > 0
      ? fallback
      : DEFAULT_STAT_DIMENSIONS;
  if (!Array.isArray(raw)) {
    return safeFallback.map((d) => ({ ...d }));
  }

  const seenIds = new Set<string>();
  const cleaned: StatDimension[] = [];

  for (const item of raw.slice(0, 20)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<StatDimension>;
    const rawId = clampString(obj.id, 40);
    const id = rawId && ID_REGEX.test(rawId) ? rawId : '';
    if (!id || seenIds.has(id)) continue;

    const label = clampString(obj.label, 60);
    if (!label) continue;

    const shortLabel = clampString(obj.shortLabel, 40) || label.slice(0, 40);
    const role: MajorCategory = VALID_MAJOR_CATEGORIES.includes(
      obj.role as MajorCategory
    )
      ? (obj.role as MajorCategory)
      : 'daily';
    const colorToken: StatDimensionColorToken = VALID_DIMENSION_COLORS.includes(
      obj.colorToken as StatDimensionColorToken
    )
      ? (obj.colorToken as StatDimensionColorToken)
      : 'teal';

    seenIds.add(id);
    cleaned.push({
      id,
      label,
      shortLabel,
      role,
      colorToken,
    });
  }

  if (cleaned.length === 0) {
    return safeFallback.map((d) => ({ ...d }));
  }
  return cleaned;
}

export function sanitizeCustomCategories(
  raw: unknown,
  fallback: CustomMajorCategory[] = DEFAULT_CUSTOM_CATEGORIES,
  allowedDimensions?: StatDimension[]
): CustomMajorCategory[] {
  if (!Array.isArray(raw)) {
    return fallback.map((c) => ({ ...c, subCategories: [...c.subCategories] }));
  }

  const seenIds = new Set<string>();
  const cleaned: CustomMajorCategory[] = [];
  const validDimSet =
    allowedDimensions && allowedDimensions.length > 0
      ? new Set(allowedDimensions.map((d) => d.id))
      : null;
  const fallbackStatGroup =
    allowedDimensions && allowedDimensions.length > 0
      ? allowedDimensions[0].id
      : 'daily';

  for (const item of raw.slice(0, 20)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<CustomMajorCategory>;
    const rawId = clampString(obj.id, 40);
    const id = rawId && ID_REGEX.test(rawId) ? rawId : '';
    if (!id || seenIds.has(id)) continue;

    const rawStatGroup = clampString(obj.statGroup, 40);
    const statGroup =
      rawStatGroup &&
      ID_REGEX.test(rawStatGroup) &&
      (!validDimSet || validDimSet.has(rawStatGroup))
        ? rawStatGroup
        : fallbackStatGroup;

    const label = clampString(obj.label, 60);
    if (!label) continue;

    const shortLabel = clampString(obj.shortLabel, 40) || label.slice(0, 40);
    const icon = clampString(obj.icon, 16) || '🏷️';

    const seenSubs = new Set<string>();
    const subCategories: string[] = [];
    if (Array.isArray(obj.subCategories)) {
      for (const s of obj.subCategories.slice(0, 40)) {
        const cleanSub = clampString(s, 40);
        if (cleanSub && !seenSubs.has(cleanSub)) {
          seenSubs.add(cleanSub);
          subCategories.push(cleanSub);
        }
      }
    }

    seenIds.add(id);
    cleaned.push({
      id,
      statGroup,
      icon,
      label,
      shortLabel,
      subCategories,
    });
  }

  if (cleaned.length === 0) {
    return fallback.map((c) => ({ ...c, subCategories: [...c.subCategories] }));
  }
  return cleaned;
}

export function sanitizePurchaseSources(
  raw: unknown,
  fallback: string[] = DEFAULT_PURCHASE_SOURCES
): string[] {
  if (!Array.isArray(raw)) {
    return [...fallback];
  }
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of raw.slice(0, 40)) {
    const val = clampString(item, 40);
    if (val && val !== '无来源' && !seen.has(val)) {
      seen.add(val);
      cleaned.push(val);
    }
  }
  return cleaned;
}

export function sanitizeSplitItems(raw: unknown): SplitExpenseItem[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: SplitExpenseItem[] = [];
  const seenIds = new Set<string>();

  for (const entry of raw.slice(0, 50)) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const rawId = clampString(item.id, 128);
    const id =
      rawId && ID_REGEX.test(rawId)
        ? rawId
        : `sp-${Date.now()}-${cleaned.length}`;
    if (seenIds.has(id)) continue;

    const title = clampString(item.title, 120);
    const subCategory = clampString(item.subCategory, 40);
    if (!title || !subCategory) continue;

    const numAmount = Number(item.amount);
    if (!Number.isFinite(numAmount) || numAmount < 0 || numAmount > 100_000_000) {
      continue;
    }
    const amount = Math.round((numAmount + Number.EPSILON) * 100) / 100;

    const majorCategory: MajorCategory = VALID_MAJOR_CATEGORIES.includes(
      item.majorCategory as MajorCategory
    )
      ? (item.majorCategory as MajorCategory)
      : 'daily';

    const rawMajorId = clampString(item.majorCategoryId, 40);
    const majorCategoryId =
      rawMajorId && ID_REGEX.test(rawMajorId) ? rawMajorId : majorCategory;

    const rawSource = clampString(item.purchaseSource, 40);
    const purchaseSource = rawSource === '无来源' ? '' : rawSource;

    const isRefunded = Boolean(item.isRefunded);
    let refundAmount: number | undefined;
    if (isRefunded) {
      const rawRefund = Number(item.refundAmount);
      if (Number.isFinite(rawRefund) && rawRefund >= 0 && rawRefund <= 100_000_000) {
        refundAmount = Math.round((rawRefund + Number.EPSILON) * 100) / 100;
      } else {
        refundAmount = amount;
      }
    }

    seenIds.add(id);
    const cleanedItem: SplitExpenseItem = {
      id,
      title,
      majorCategory,
      majorCategoryId,
      majorCategoryLabel: clampString(item.majorCategoryLabel, 60),
      subCategory,
      amount,
      purchaseSource,
      notes: clampString(item.notes, 500),
    };
    if (isRefunded) {
      cleanedItem.isRefunded = true;
      cleanedItem.refundAmount = refundAmount ?? 0;
    }
    cleaned.push(cleanedItem);
  }

  return cleaned;
}

export interface SanitizedExpenseInput {
  date: string;
  title: string;
  majorCategory: MajorCategory;
  majorCategoryId: string;
  majorCategoryLabel: string;
  subCategory: string;
  amount: number;
  originalAmount?: number;
  payer: PayerType;
  paymentChannel: PaymentChannel;
  accountId: string;
  accountLabelSnapshot: string;
  purchaseSource: string;
  notes: string;
  isMerged: boolean;
  splitItems: SplitExpenseItem[];
  lockByA: boolean;
  lockByB: boolean;
  lockedAtA: string;
  lockedAtB: string;
}

export function sanitizeExpenseInput(input: {
  date: unknown;
  title: unknown;
  majorCategory: unknown;
  majorCategoryId?: unknown;
  majorCategoryLabel?: unknown;
  subCategory: unknown;
  amount: unknown;
  originalAmount?: unknown;
  payer: unknown;
  paymentChannel?: unknown;
  accountId?: unknown;
  accountLabelSnapshot?: unknown;
  purchaseSource?: unknown;
  notes?: unknown;
  isMerged?: unknown;
  splitItems?: unknown;
  lockByA?: unknown;
  lockByB?: unknown;
  lockedAtA?: unknown;
  lockedAtB?: unknown;
}): SanitizedExpenseInput {
  const title = clampString(input.title, 120);
  if (!title) throw new Error('请填写消费项目名称。');

  const isMerged = Boolean(input.isMerged);
  const rawSub = clampString(input.subCategory, 40);
  const subCategory = rawSub || (isMerged ? '合单汇总' : '');
  if (!subCategory) throw new Error('请选择消费细分分类。');

  const majorCategory = VALID_MAJOR_CATEGORIES.includes(
    input.majorCategory as MajorCategory
  )
    ? (input.majorCategory as MajorCategory)
    : 'daily';

  const payer = VALID_PAYERS.includes(input.payer as PayerType)
    ? (input.payer as PayerType)
    : 'A';

  const paymentChannel = VALID_CHANNELS.includes(
    input.paymentChannel as PaymentChannel
  )
    ? (input.paymentChannel as PaymentChannel)
    : 'wechat';

  const rawAccountId = clampString(input.accountId, 128);
  const accountId = rawAccountId && ID_REGEX.test(rawAccountId) ? rawAccountId : '';

  const rawMajorId = clampString(input.majorCategoryId, 40);
  const majorCategoryId =
    rawMajorId && ID_REGEX.test(rawMajorId) ? rawMajorId : majorCategory;

  const rawSource = clampString(input.purchaseSource, 40);
  const purchaseSource = rawSource === '无来源' ? '' : rawSource;

  const splitItems = sanitizeSplitItems(input.splitItems);
  const hasRefundedSplit = isMerged && splitItems.some((item) => Boolean(item.isRefunded));

  let amount: number;
  if (hasRefundedSplit) {
    const num = Number(input.amount);
    if (!Number.isFinite(num) || num < 0 || num > 100_000_000) {
      throw new Error('合单扣减退款后的实付净额必须大于等于 0 且不超过 100,000,000。');
    }
    amount = Math.round((num + Number.EPSILON) * 100) / 100;
  } else {
    amount = sanitizePositiveAmount(input.amount, '消费金额');
  }

  let originalAmount: number | undefined;
  if (hasRefundedSplit && input.originalAmount !== undefined && input.originalAmount !== null) {
    const rawOrig = Number(input.originalAmount);
    if (Number.isFinite(rawOrig) && rawOrig > 0 && rawOrig <= 100_000_000) {
      originalAmount = Math.round((rawOrig + Number.EPSILON) * 100) / 100;
    }
  }

  const sanitized: SanitizedExpenseInput = {
    date: sanitizeDateStr(input.date),
    title,
    majorCategory,
    majorCategoryId,
    majorCategoryLabel: clampString(input.majorCategoryLabel, 60),
    subCategory,
    amount,
    payer,
    paymentChannel,
    accountId,
    accountLabelSnapshot: clampString(input.accountLabelSnapshot, 120),
    purchaseSource,
    notes: clampString(input.notes, 500),
    isMerged,
    splitItems,
    lockByA: Boolean(input.lockByA),
    lockByB: Boolean(input.lockByB),
    lockedAtA: clampString(input.lockedAtA, 40),
    lockedAtB: clampString(input.lockedAtB, 40),
  };

  if (originalAmount !== undefined) {
    sanitized.originalAmount = originalAmount;
  }

  return sanitized;
}

export function sanitizeIncomeInput(input: {
  date: unknown;
  title: unknown;
  category: unknown;
  amount: unknown;
  recipient: unknown;
  notes?: unknown;
  lockByA?: unknown;
  lockByB?: unknown;
}) {
  const title = clampString(input.title, 120);
  if (!title) throw new Error('请填写收入名称。');
  const category = clampString(input.category, 40);
  if (!category) throw new Error('请选择收入类别。');
  const recipient = VALID_PAYERS.includes(input.recipient as PayerType)
    ? (input.recipient as PayerType)
    : 'A';

  return {
    date: sanitizeDateStr(input.date),
    title,
    category,
    amount: sanitizePositiveAmount(input.amount, '收入金额'),
    recipient,
    notes: clampString(input.notes, 500),
    lockByA: Boolean(input.lockByA),
    lockByB: Boolean(input.lockByB),
  };
}

export function sanitizeAccountInput(input: {
  name: unknown;
  accountType: unknown;
  owner: unknown;
  lastFour?: unknown;
  notes?: unknown;
}) {
  const name = clampString(input.name, 60);
  if (!name) throw new Error('请填写账户或银行卡名称。');

  const accountType = VALID_ACCOUNT_TYPES.includes(
    input.accountType as AccountType
  )
    ? (input.accountType as AccountType)
    : 'other';

  const owner = VALID_PAYERS.includes(input.owner as PayerType)
    ? (input.owner as PayerType)
    : 'A';

  const rawLastFour = clampString(input.lastFour, 12).replace(/\D/g, '');
  const lastFour = rawLastFour.slice(-4);

  return {
    name,
    accountType,
    owner,
    lastFour,
    notes: clampString(input.notes, 200),
  };
}

export function sanitizeActor(actor: unknown): PartnerId {
  return actor === 'B' ? 'B' : 'A';
}
