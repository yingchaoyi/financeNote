export type PartnerId = 'A' | 'B';
export type PayerType = 'A' | 'B' | 'shared';

export type AccountType = 'credit_card' | 'debit_card' | 'shared_account' | 'other';

export type PaymentChannel =
  | 'wechat'
  | 'alipay'
  | 'card_direct'
  | 'unionpay'
  | 'cash'
  | 'other';

export interface PaymentAccount {
  id: string;
  name: string; // e.g. 中国银行信用卡、中信储蓄卡
  accountType: AccountType;
  owner: PayerType; // 'A' | 'B' | 'shared' — 储存该账户归属谁
  lastFour?: string;
  notes?: string;
}

/**
 * Three strictly separated expense classes:
 * 1. daily: 日常消费 (groceries, takeout, dining, fruit/snacks, tissues, toiletries)
 * 2. fixed: 固定及周期性支出 (rent, water, electricity, gas, property fee, internet, parking)
 * 3. durable: 一次性购置及耐用品 (appliances, furniture, mattress, bed frame, bedding, kitchenware)
 */
export type MajorCategory = 'daily' | 'fixed' | 'durable';

export type StatDimensionRole = MajorCategory;

export type StatDimensionColorToken =
  | 'teal'
  | 'indigo'
  | 'amber'
  | 'rose'
  | 'emerald'
  | 'sky'
  | 'violet'
  | 'slate';

export interface StatDimension {
  id: string; // 'daily' | 'fixed' | 'durable' | custom dimension ID
  label: string; // e.g. '日常消费（计入月度生活预算）' or '宠物养育专项（独立核算）'
  shortLabel: string; // e.g. '归入日常消费' or '归入宠物专项'
  role: StatDimensionRole; // Controls routine-vs-durable separation & budget bucket
  colorToken: StatDimensionColorToken;
}

export interface CustomMajorCategory {
  id: string; // 'daily' | 'fixed' | 'durable' | custom ID
  statGroup: string; // StatDimension.id this category aggregates into
  icon: string;
  label: string; // e.g. 日常消费（餐饮/买菜/日用）
  shortLabel: string; // e.g. 日常消费
  subCategories: string[];
}

export interface LockState {
  lockByA: boolean;
  lockByB: boolean;
  lockedAtA?: string | null;
  lockedAtB?: string | null;
}

export interface SplitExpenseItem {
  id: string;
  title: string;
  majorCategory: MajorCategory;
  majorCategoryId?: string;
  majorCategoryLabel?: string;
  subCategory: string;
  amount: number;
  purchaseSource?: string;
  notes?: string;
  isRefunded?: boolean; // 是否已退货/退款（不计入总账）
  refundAmount?: number; // 实际退款金额（可能因优惠券叠加与原商品价不同）
}

export interface ExpenseRecord {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  majorCategory: MajorCategory;
  majorCategoryId?: string;
  majorCategoryLabel?: string;
  subCategory: string;
  amount: number; // 计入总账的实付净额（合单有退款时 = 原总额 - 退款合计，最低 0）
  originalAmount?: number; // 合单发生商品退款前的原始实付总额
  payer: PayerType; // 由谁支付：A / B / 共同账户
  paymentChannel?: PaymentChannel; // 支付渠道：微信支付 / 支付宝 / 银行卡直付等
  accountId?: string; // 关联付款账户 ID（如中国银行信用卡、中信储蓄卡）
  accountLabelSnapshot?: string; // 账户快照名称，防止后续删改账户丢失历史说明
  purchaseSource?: string; // 购买平台来源（如：小红书、京东、淘宝、天猫、拼多多、闲鱼；留空为无来源）
  notes?: string;
  isMerged?: boolean; // 是否为银行卡导入/合并支付的合单记录
  splitItems?: SplitExpenseItem[]; // 合单展开后的各条分单消费明细
  lockByA: boolean;
  lockByB: boolean;
  lockedAtA?: string | null;
  lockedAtB?: string | null;
  createdBy: PartnerId;
  createdAt: string;
  updatedAt: string;
}

export interface IncomeRecord {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  category: string;
  amount: number;
  recipient: PartnerId | 'shared';
  notes?: string;
  lockByA: boolean;
  lockByB: boolean;
  createdBy: PartnerId;
  createdAt: string;
}

export interface BudgetConfig {
  dailyBudget: number;
  fixedBudget: number;
  durableAnnualBudget: number;
  // Optional per-month overrides keyed by YYYY-MM
  monthlyOverrides?: Record<
    string,
    {
      dailyBudget?: number;
      fixedBudget?: number;
    }
  >;
}

export interface PartnerProfile {
  id: PartnerId;
  name: string;
  pin?: string; // Optional 4-digit PIN for unlocking dual-locked records
}

export interface HouseholdSettings {
  householdName: string;
  moveInDate: string; // YYYY-MM-DD
  partnerEmail?: string; // Optional verified Google email for partner multi-device sharing
  partnerA: PartnerProfile;
  partnerB: PartnerProfile;
  accounts: PaymentAccount[];
  budgets: BudgetConfig;
  statDimensions?: StatDimension[];
  customCategories?: CustomMajorCategory[];
  purchaseSources?: string[];
}

export interface LedgerState {
  settings: HouseholdSettings;
  expenses: ExpenseRecord[];
  incomes: IncomeRecord[];
}

export type LockStatus = 'unlocked' | 'locked_A' | 'locked_B' | 'dual_locked';
