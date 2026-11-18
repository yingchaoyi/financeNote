import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACCOUNT_TYPES,
  DEFAULT_PURCHASE_SOURCES,
  calculateAnnualSummary,
  calculatePaymentSummary,
  calculatePeriodSummary,
  canDeleteRecord,
  canUnilateralUnlock,
  filterExpensesByGranularity,
  filterIncomesByGranularity,
  generateExpensesCsv,
  getAccountTypeMeta,
  getEffectiveCategories,
  getEffectivePurchaseSources,
  getIsoWeekKey,
  getLockStatus,
  getPeriodLabel,
  getPurchaseSourceLabel,
  getWeekRange,
  parseCustomDateRange,
  resolveExpenseMajorCategoryMeta,
  resolveExpensePayer,
} from './finance';
import type {
  BudgetConfig,
  ExpenseRecord,
  HouseholdSettings,
  IncomeRecord,
  PaymentAccount,
} from '../types/ledger';

const baseBudgets: BudgetConfig = {
  dailyBudget: 3500,
  fixedBudget: 5000,
  durableAnnualBudget: 20000,
};

const sampleAccounts: PaymentAccount[] = [
  {
    id: 'acc-boc',
    name: '中国银行信用卡',
    accountType: 'credit_card',
    owner: 'A',
    lastFour: '8821',
  },
  {
    id: 'acc-citic',
    name: '中信储蓄卡',
    accountType: 'debit_card',
    owner: 'B',
    lastFour: '3309',
  },
  {
    id: 'acc-shared',
    name: '共同生活账户',
    accountType: 'shared_account',
    owner: 'shared',
  },
];

function makeExpense(overrides: Partial<ExpenseRecord>): ExpenseRecord {
  return {
    id: 'exp-1',
    date: '2026-11-10',
    title: '测试支出',
    majorCategory: 'daily',
    subCategory: '买菜生鲜',
    amount: 100,
    payer: 'A',
    paymentChannel: 'wechat',
    lockByA: false,
    lockByB: false,
    createdBy: 'A',
    createdAt: '2026-11-10T10:00:00Z',
    updatedAt: '2026-11-10T10:00:00Z',
    ...overrides,
  };
}

test('separates routine living cost from one-time durable purchases', () => {
  const expenses: ExpenseRecord[] = [
    makeExpense({ id: '1', majorCategory: 'daily', subCategory: '买菜生鲜', amount: 850 }),
    makeExpense({ id: '2', majorCategory: 'fixed', subCategory: '房租', amount: 4200 }),
    makeExpense({ id: '3', majorCategory: 'durable', subCategory: '床垫床架', amount: 5600 }),
  ];
  const incomes: IncomeRecord[] = [
    {
      id: 'inc-1',
      date: '2026-11-05',
      title: '11月工资',
      category: '工资薪金',
      amount: 18000,
      recipient: 'A',
      lockByA: false,
      lockByB: false,
      createdBy: 'A',
      createdAt: '2026-11-05T10:00:00Z',
    },
  ];

  const summary = calculatePeriodSummary(
    expenses,
    incomes,
    baseBudgets,
    '2026-11',
    sampleAccounts
  );

  assert.equal(summary.dailyTotal, 850);
  assert.equal(summary.fixedTotal, 4200);
  // Routine living cost MUST exclude the 5600 mattress
  assert.equal(summary.routineLivingTotal, 5050);
  assert.equal(summary.durableTotal, 5600);
  assert.equal(summary.grandTotalOutflow, 10650);
  assert.equal(summary.routineNetSavings, 18000 - 5050);
  assert.equal(summary.totalNetSavings, 18000 - 10650);
  assert.ok(summary.dailyBudgetRatio < 0.3);
});

test('dual-lock blocks unilateral delete and unilateral unlock', () => {
  const unlocked = makeExpense({ lockByA: false, lockByB: false });
  assert.equal(getLockStatus(unlocked), 'unlocked');
  assert.equal(canDeleteRecord(unlocked, 'A').allowed, true);
  assert.equal(canDeleteRecord(unlocked, 'B').allowed, true);

  const lockedByA = makeExpense({ lockByA: true, lockByB: false });
  assert.equal(getLockStatus(lockedByA), 'locked_A');
  assert.equal(canDeleteRecord(lockedByA, 'A').allowed, false);
  assert.equal(canDeleteRecord(lockedByA, 'B').allowed, false);
  assert.equal(canUnilateralUnlock(lockedByA, 'A').allowed, true);
  assert.equal(canUnilateralUnlock(lockedByA, 'B').allowed, false);

  const dualLocked = makeExpense({ lockByA: true, lockByB: true });
  assert.equal(getLockStatus(dualLocked), 'dual_locked');
  assert.equal(canDeleteRecord(dualLocked, 'A').allowed, false);
  assert.equal(canDeleteRecord(dualLocked, 'B').allowed, false);
  const unlockA = canUnilateralUnlock(dualLocked, 'A');
  const unlockB = canUnilateralUnlock(dualLocked, 'B');
  assert.equal(unlockA.allowed, false);
  assert.equal(unlockA.requiresDualUnlock, true);
  assert.equal(unlockB.allowed, false);
  assert.equal(unlockB.requiresDualUnlock, true);
});

test('calculates payment totals by payer, channel (WeChat/Alipay), and owned accounts', () => {
  const expenses: ExpenseRecord[] = [
    makeExpense({
      id: '1',
      amount: 1000,
      payer: 'A',
      paymentChannel: 'wechat',
      accountId: 'acc-boc',
    }),
    makeExpense({
      id: '2',
      amount: 400,
      payer: 'B',
      paymentChannel: 'alipay',
      accountId: 'acc-citic',
    }),
    makeExpense({
      id: '3',
      amount: 600,
      payer: 'shared',
      paymentChannel: 'alipay',
      accountId: 'acc-shared',
    }),
  ];

  const paymentSummary = calculatePaymentSummary(expenses, sampleAccounts);
  assert.equal(paymentSummary.totalExpense, 2000);
  assert.equal(paymentSummary.paidByA, 1000);
  assert.equal(paymentSummary.paidByB, 400);
  assert.equal(paymentSummary.paidByShared, 600);

  const alipayRow = paymentSummary.byChannel.find((c) => c.channel === 'alipay');
  const wechatRow = paymentSummary.byChannel.find((c) => c.channel === 'wechat');
  assert.equal(alipayRow?.amount, 1000);
  assert.equal(alipayRow?.count, 2);
  assert.equal(wechatRow?.amount, 1000);

  const bocRow = paymentSummary.byAccount.find((a) => a.accountId === 'acc-boc');
  assert.equal(bocRow?.owner, 'A');
  assert.equal(bocRow?.amount, 1000);
});

test('annual summary isolates average monthly routine cost from durable spikes', () => {
  const expenses: ExpenseRecord[] = [
    makeExpense({ id: '1', date: '2026-06-05', majorCategory: 'fixed', amount: 4000 }),
    makeExpense({ id: '2', date: '2026-06-08', majorCategory: 'daily', amount: 2000 }),
    makeExpense({ id: '3', date: '2026-06-12', majorCategory: 'durable', amount: 12000 }),
    makeExpense({ id: '4', date: '2026-07-05', majorCategory: 'fixed', amount: 4000 }),
    makeExpense({ id: '5', date: '2026-07-10', majorCategory: 'daily', amount: 2000 }),
  ];

  const annual = calculateAnnualSummary(expenses, [], '2026');
  assert.equal(annual.activeMonthCount, 2);
  assert.equal(annual.totalRoutine, 12000);
  assert.equal(annual.totalDurable, 12000);
  assert.equal(annual.avgMonthlyRoutine, 6000);
  assert.equal(annual.avgMonthlyTotalWithDurables, 12000);
  assert.equal(annual.peakDurableMonth?.month, '2026-06');
});

test('filters expenses accurately by day, week, month, and year', () => {
  const expenses: ExpenseRecord[] = [
    makeExpense({ id: 'd1', date: '2026-11-16', title: '周一买菜', amount: 120 }),
    makeExpense({ id: 'd2', date: '2026-11-17', title: '周二外卖', amount: 68 }),
    makeExpense({ id: 'd3', date: '2026-11-24', title: '下周买菜', amount: 90 }),
    makeExpense({ id: 'd4', date: '2026-10-05', title: '十月房租', amount: 4200, majorCategory: 'fixed', subCategory: '房租' }),
  ];

  const weekKey = getIsoWeekKey('2026-11-16');
  assert.equal(weekKey, '2026-W47');
  assert.deepEqual(getWeekRange('2026-W47'), {
    start: '2026-11-16',
    end: '2026-11-22',
  });

  assert.equal(filterExpensesByGranularity(expenses, 'day', '2026-11-17').length, 1);
  assert.equal(filterExpensesByGranularity(expenses, 'week', '2026-W47').length, 2);
  assert.equal(filterExpensesByGranularity(expenses, 'month', '2026-11').length, 3);
  assert.equal(filterExpensesByGranularity(expenses, 'year', '2026').length, 4);
});

test('generates CSV with payment channel, account owner, icons, and no split columns', () => {
  const settings: HouseholdSettings = {
    householdName: '测试账本',
    moveInDate: '2026-11-01',
    partnerA: { id: 'A', name: '林屿' },
    partnerB: { id: 'B', name: '苏禾' },
    accounts: sampleAccounts,
    budgets: baseBudgets,
  };
  const expenses: ExpenseRecord[] = [
    makeExpense({
      id: 'c1',
      date: '2026-11-17',
      title: '独立弹簧床垫',
      majorCategory: 'durable',
      subCategory: '床垫床架',
      amount: 3000,
      payer: 'A',
      paymentChannel: 'alipay',
      accountId: 'acc-boc',
      lockByA: true,
      lockByB: true,
    }),
  ];

  const csv = generateExpensesCsv(expenses, settings, {
    periodLabel: '每日 (2026-11-17)',
  });
  assert.ok(csv.includes('每日 (2026-11-17)'));
  assert.ok(csv.includes('🛏️'));
  assert.ok(csv.includes('🔒'));
  assert.ok(csv.includes('支付宝'));
  assert.ok(csv.includes('中国银行信用卡'));
  assert.ok(!csv.includes('分摊方式'));
  assert.ok(!csv.includes('结算差额'));
});

test('supports custom date-range filtering, reversed date auto-correction, and labeling', () => {
  assert.deepEqual(parseCustomDateRange('2026-11-05~2026-11-18'), {
    start: '2026-11-05',
    end: '2026-11-18',
  });
  // Reversed order auto-swaps cleanly
  assert.deepEqual(parseCustomDateRange('2026-11-18~2026-11-05'), {
    start: '2026-11-05',
    end: '2026-11-18',
  });
  assert.equal(parseCustomDateRange('invalid'), null);

  const expenses: ExpenseRecord[] = [
    makeExpense({ id: 'c1', date: '2026-10-31', amount: 50 }),
    makeExpense({ id: 'c2', date: '2026-11-05', amount: 120 }),
    makeExpense({ id: 'c3', date: '2026-11-12', amount: 240 }),
    makeExpense({ id: 'c4', date: '2026-11-18', amount: 80 }),
    makeExpense({ id: 'c5', date: '2026-11-19', amount: 90 }),
  ];

  const incomes: IncomeRecord[] = [
    {
      id: 'i1',
      date: '2026-11-10',
      title: '工资',
      category: '工资薪金',
      amount: 10000,
      recipient: 'A',
      lockByA: false,
      lockByB: false,
      createdBy: 'A',
      createdAt: '2026-11-10T00:00:00Z',
    },
    {
      id: 'i2',
      date: '2026-11-25',
      title: '奖金',
      category: '奖金津贴',
      amount: 2000,
      recipient: 'B',
      lockByA: false,
      lockByB: false,
      createdBy: 'B',
      createdAt: '2026-11-25T00:00:00Z',
    },
  ];

  const matchedExp = filterExpensesByGranularity(
    expenses,
    'custom',
    '2026-11-05~2026-11-18'
  );
  assert.deepEqual(
    matchedExp.map((e) => e.id),
    ['c4', 'c3', 'c2']
  );

  const matchedInc = filterIncomesByGranularity(
    incomes,
    'custom',
    '2026-11-05~2026-11-18'
  );
  assert.deepEqual(
    matchedInc.map((i) => i.id),
    ['i1']
  );

  assert.equal(
    getPeriodLabel('custom', '2026-11-05~2026-11-18'),
    '自定义周期 (2026-11-05 至 2026-11-18)'
  );
});

test('supports custom major categories, optional purchase platform sources, and 无来源 fallback', () => {
  assert.deepEqual(DEFAULT_PURCHASE_SOURCES, [
    '小红书',
    '京东',
    '淘宝',
    '天猫',
    '拼多多',
    '闲鱼',
  ]);
  assert.equal(getPurchaseSourceLabel(''), '无来源');
  assert.equal(getPurchaseSourceLabel(undefined), '无来源');
  assert.equal(getPurchaseSourceLabel('  京东  '), '京东');

  const customSettings: HouseholdSettings = {
    householdName: '测试账本',
    moveInDate: '2026-11-01',
    partnerA: { id: 'A', name: '林屿' },
    partnerB: { id: 'B', name: '苏禾' },
    accounts: sampleAccounts,
    budgets: baseBudgets,
    customCategories: [
      {
        id: 'cat_pets',
        statGroup: 'daily',
        icon: '🐾',
        label: '宠物开销',
        shortLabel: '宠物开销',
        subCategories: ['猫粮', '猫砂'],
      },
    ],
    purchaseSources: ['小红书', '山姆'],
  };

  assert.equal(getEffectiveCategories(customSettings)[0].id, 'cat_pets');
  assert.deepEqual(getEffectivePurchaseSources(customSettings), ['小红书', '山姆']);

  // Empty array of purchaseSources should be respected (not replaced by defaults)
  assert.deepEqual(
    getEffectivePurchaseSources({ ...customSettings, purchaseSources: [] }),
    []
  );

  const customExp = makeExpense({
    id: 'pet-1',
    title: '冻干猫粮',
    majorCategory: 'daily',
    majorCategoryId: 'cat_pets',
    majorCategoryLabel: '宠物开销',
    subCategory: '猫粮',
    purchaseSource: '',
  });

  const resolvedMeta = resolveExpenseMajorCategoryMeta(customExp, customSettings);
  assert.equal(resolvedMeta.shortLabel, '宠物开销');
  assert.equal(resolvedMeta.icon, '🐾');
  assert.equal(resolvedMeta.statGroup, 'daily');

  const csvNoSource = generateExpensesCsv([customExp], customSettings);
  assert.ok(csvNoSource.includes('购买平台来源'));
  assert.ok(csvNoSource.includes('无来源'));
  assert.ok(csvNoSource.includes('宠物开销'));

  const csvWithSource = generateExpensesCsv(
    [{ ...customExp, purchaseSource: '京东' }],
    customSettings
  );
  assert.ok(csvWithSource.includes('京东'));
});

test('bank card types only keep credit_card, debit_card, and other while safely mapping legacy shared_account', () => {
  assert.deepEqual(
    ACCOUNT_TYPES.map((t) => t.id),
    ['credit_card', 'debit_card', 'other']
  );
  const legacyMeta = getAccountTypeMeta('shared_account');
  assert.equal(legacyMeta.id, 'other');
  assert.equal(legacyMeta.label, '其他账户');
});

test('account owner and custom category edits propagate dynamically to existing and locked records', () => {
  // Initially expense snapshot says payer: 'A' tied to acc-boc-7515
  const existingExpenses: ExpenseRecord[] = [
    makeExpense({
      id: 'exp-locked',
      date: '2026-11-12',
      title: '宜家书桌',
      amount: 6076.04,
      payer: 'A',
      paymentChannel: 'alipay',
      accountId: 'acc-boc-7515',
      majorCategory: 'daily',
      majorCategoryId: 'cat_living',
      majorCategoryLabel: '旧大类名称',
      subCategory: '书桌',
      lockByA: true,
      lockByB: true,
    }),
  ];

  // After editing China Bank 7515 owner from 'A' to 'shared' and editing category label/statGroup
  const updatedAccounts: PaymentAccount[] = [
    {
      id: 'acc-boc-7515',
      name: '中国银行',
      accountType: 'other',
      owner: 'shared',
      lastFour: '7515',
    },
  ];
  const updatedSettings: HouseholdSettings = {
    householdName: '测试账本',
    moveInDate: '2026-11-01',
    partnerA: { id: 'A', name: '比卡超' },
    partnerB: { id: 'B', name: '波加曼' },
    accounts: updatedAccounts,
    budgets: baseBudgets,
    customCategories: [
      {
        id: 'cat_living',
        statGroup: 'durable',
        icon: '🛋️',
        label: '大件耐用品（新名称）',
        shortLabel: '大件耐用品（新名称）',
        subCategories: ['书桌'],
      },
    ],
  };

  assert.equal(resolveExpensePayer(existingExpenses[0], updatedAccounts), 'shared');

  const paySummary = calculatePaymentSummary(existingExpenses, updatedAccounts);
  assert.equal(paySummary.paidByA, 0);
  assert.equal(paySummary.paidByShared, 6076.04);

  const periodSummary = calculatePeriodSummary(
    existingExpenses,
    [],
    baseBudgets,
    '2026-11',
    updatedAccounts,
    updatedSettings
  );
  assert.equal(periodSummary.dailyTotal, 0);
  assert.equal(periodSummary.durableTotal, 6076.04);
  assert.equal(periodSummary.paymentSummary.paidByShared, 6076.04);

  const annualSummary = calculateAnnualSummary(
    existingExpenses,
    [],
    '2026',
    updatedSettings
  );
  assert.equal(annualSummary.totalDaily, 0);
  assert.equal(annualSummary.totalDurable, 6076.04);

  const meta = resolveExpenseMajorCategoryMeta(existingExpenses[0], updatedSettings);
  assert.equal(meta.label, '大件耐用品（新名称）');
  assert.equal(meta.statGroup, 'durable');

  const csv = generateExpensesCsv(existingExpenses, updatedSettings);
  assert.ok(csv.includes('共同账户'));
  assert.ok(csv.includes('大件耐用品（新名称）'));
});

