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

export interface CustomMajorCategory {
  id: string; // 'daily' | 'fixed' | 'durable' | custom ID
  statGroup: MajorCategory; // Which statistical bucket this category aggregates into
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

export interface ExpenseRecord {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  majorCategory: MajorCategory;
  majorCategoryId?: string;
  majorCategoryLabel?: string;
  subCategory: string;
  amount: number;
  payer: PayerType; // 由谁支付：A / B / 共同账户
  paymentChannel?: PaymentChannel; // 支付渠道：微信支付 / 支付宝 / 银行卡直付等
  accountId?: string; // 关联付款账户 ID（如中国银行信用卡、中信储蓄卡）
  accountLabelSnapshot?: string; // 账户快照名称，防止后续删改账户丢失历史说明
  purchaseSource?: string; // 购买平台来源（如：小红书、京东、淘宝、天猫、拼多多、闲鱼；留空为无来源）
  notes?: string;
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
  customCategories?: CustomMajorCategory[];
  purchaseSources?: string[];
}

export interface LedgerState {
  settings: HouseholdSettings;
  expenses: ExpenseRecord[];
  incomes: IncomeRecord[];
}

export type LockStatus = 'unlocked' | 'locked_A' | 'locked_B' | 'dual_locked';
