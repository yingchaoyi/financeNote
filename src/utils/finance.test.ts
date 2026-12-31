import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACCOUNT_TYPES,
  DEFAULT_PURCHASE_SOURCES,
  applyMergedSplitRefunds,
  buildMergedOrderDraft,
  calculateAnnualSummary,
  calculatePaymentSummary,
  calculatePeriodSummary,
  calculateSelectedTotal,
  calculateUtilityEnergyMonthlySummary,
  canDeleteRecord,
  canUnilateralUnlock,
  classifyUtilityEnergyExpense,
  expandExpensesForStats,
  filterExpensesByGranularity,
  filterIncomesByGranularity,
  filterLedgerExpenses,
  filterLedgerIncomes,
  formatGiftCsvTitle,
  generateExpensesCsv,
  getAccountTypeMeta,
  getDefaultUtilityMonthRange,
  getEffectiveCategories,
  getEffectivePurchaseSources,
  getEffectiveStatDimensions,
  getIsoWeekKey,
  getLockStatus,
  getMajorCategoryIdsByRoles,
  getMergedOrderOriginalAmount,
  getMergedSplitSummary,
  getPeriodDefaultMonth,
  getPeriodFilterShortLabel,
  getPeriodLabel,
  getPurchaseSourceLabel,
  getWeekRange,
  isCustomPeriodKey,
  isGiftSplitItem,
  isRefundedSplitItem,
  listMonthsInRange,
  matchesAnySearchTerm,
  matchesMultiSource,
  matchesPeriodFilter,
  parseCustomDateRange,
  parsePeriodFilter,
  parseSearchTerms,
  recalculateMergedOrderTotals,
  resolveExpenseMajorCategoryMeta,
  resolveExpensePayer,
  resolveStatDimensionMeta,
  shiftIsoDate,
  shiftMonthKey,
  type LedgerFilterCriteria,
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

  // Explicit payer ('A') is preserved even when the bound bank card is owned by 'shared'
  assert.equal(resolveExpensePayer(existingExpenses[0], updatedAccounts), 'A');

  const paySummary = calculatePaymentSummary(existingExpenses, updatedAccounts);
  assert.equal(paySummary.paidByA, 6076.04);
  assert.equal(paySummary.paidByShared, 0);
  assert.equal(paySummary.byAccount[0].owner, 'shared');
  assert.equal(paySummary.byAccount[0].accountName, '中国银行 (7515)');

  // Partner B (波加曼) can also pay using the shared bank card
  const partnerBOnSharedCard = makeExpense({
    id: 'exp-b-shared-card',
    date: '2026-11-15',
    title: '日用品采购',
    amount: 65.9,
    payer: 'B',
    paymentChannel: 'alipay',
    accountId: 'acc-boc-7515',
    majorCategory: 'daily',
    subCategory: '日用消耗',
  });
  assert.equal(resolveExpensePayer(partnerBOnSharedCard, updatedAccounts), 'B');
  const combinedPaySummary = calculatePaymentSummary(
    [existingExpenses[0], partnerBOnSharedCard],
    updatedAccounts
  );
  assert.equal(combinedPaySummary.paidByA, 6076.04);
  assert.equal(combinedPaySummary.paidByB, 65.9);
  assert.equal(combinedPaySummary.paidByShared, 0);
  assert.equal(combinedPaySummary.byAccount[0].amount, 6141.94);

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
  assert.equal(periodSummary.paymentSummary.paidByA, 6076.04);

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
  assert.ok(csv.includes('比卡超'));
  assert.ok(csv.includes('中国银行 (尾号7515) · 共同账户'));
  assert.ok(csv.includes('大件耐用品（新名称）'));
});

test('merged orders expand splitItems in stats, annual totals, and CSV export without double counting', () => {
  const settings: HouseholdSettings = {
    householdName: '测试账本',
    moveInDate: '2026-11-01',
    partnerA: { id: 'A', name: '比卡超' },
    partnerB: { id: 'B', name: '波加曼' },
    accounts: sampleAccounts,
    budgets: baseBudgets,
  };

  const mergedOrder = makeExpense({
    id: 'merged-1',
    date: '2026-11-13',
    title: '王伟东 网上消费',
    majorCategory: 'durable',
    majorCategoryId: 'durable',
    majorCategoryLabel: '耐用品/一次性',
    subCategory: '合单汇总',
    amount: 589.4,
    payer: 'shared',
    paymentChannel: 'alipay',
    accountId: 'acc-shared',
    isMerged: true,
    splitItems: [
      {
        id: 'sp-1',
        title: '韩国不粘锅 HAPPY CALL',
        majorCategory: 'durable',
        majorCategoryId: 'durable',
        majorCategoryLabel: '耐用品/一次性',
        subCategory: '厨房设备',
        amount: 298,
        purchaseSource: '淘宝',
        notes: '主锅',
      },
      {
        id: 'sp-2',
        title: '陈可乐精铁炒锅 + 纸巾',
        majorCategory: 'daily',
        majorCategoryId: 'daily',
        majorCategoryLabel: '日常消费',
        subCategory: '日用百货',
        amount: 200,
        purchaseSource: '天猫',
        notes: '',
      },
    ],
  });

  // Remaining unallocated amount: 589.4 - (298 + 200) = 91.4
  const splitSummary = getMergedSplitSummary(mergedOrder);
  assert.equal(splitSummary.splitSum, 498);
  assert.equal(splitSummary.remaining, 91.4);
  assert.equal(splitSummary.splitCount, 2);

  // Merged order with 0 split items falls back to parent until items are added
  const emptyMerged = makeExpense({
    id: 'merged-empty',
    date: '2026-11-14',
    title: '待拆分京东合单',
    majorCategory: 'daily',
    subCategory: '合单汇总',
    amount: 100,
    payer: 'A',
    isMerged: true,
    splitItems: [],
  });

  // Expansion produces the 2 split items from mergedOrder + 1 fallback parent from emptyMerged
  const expanded = expandExpensesForStats([mergedOrder, emptyMerged]);
  assert.equal(expanded.length, 3);
  const expandedSum = expanded.reduce((s, e) => s + e.amount, 0);
  assert.equal(Math.round(expandedSum * 100) / 100, 598);

  // Period summary tallies split items individually (200 + 100 daily, 298 durable) without double-counting parent
  const period = calculatePeriodSummary(
    [mergedOrder, emptyMerged],
    [],
    baseBudgets,
    '2026-11',
    sampleAccounts,
    settings
  );
  assert.equal(period.dailyTotal, 300);
  assert.equal(period.durableTotal, 298);
  assert.equal(period.grandTotalOutflow, 598);
  assert.equal(period.paymentSummary.paidByShared, 498);
  assert.equal(period.paymentSummary.paidByA, 100);

  // Annual summary matches expanded split totals (no double-counting parent + children)
  const annual = calculateAnnualSummary([mergedOrder, emptyMerged], [], '2026', settings);
  assert.equal(annual.totalDaily, 300);
  assert.equal(annual.totalDurable, 298);
  assert.equal(annual.totalOutflow, 598);

  // CSV preserves merged parent marker and indented child rows while keeping accurate KPI total
  const csv = generateExpensesCsv([mergedOrder], settings);
  assert.ok(csv.includes('📦 合单 (2 笔明细)'));
  assert.ok(csv.includes('↳ 韩国不粘锅 HAPPY CALL'));
  assert.ok(csv.includes('↳ 陈可乐精铁炒锅 + 纸巾'));
  assert.ok(csv.includes('200.00'));
  assert.ok(csv.includes('298.00'));
});

test('custom statistical attribution dimensions resolve roles, colors, and aggregate into dimensionTotals', () => {
  const settings: HouseholdSettings = {
    householdName: '测试账本',
    moveInDate: '2026-11-01',
    partnerA: { id: 'A', name: '比卡超' },
    partnerB: { id: 'B', name: '波加曼' },
    accounts: sampleAccounts,
    budgets: baseBudgets,
    statDimensions: [
      {
        id: 'daily',
        label: '归入日常消费（计入月度生活预算）',
        shortLabel: '归入日常消费',
        role: 'daily',
        colorToken: 'teal',
      },
      {
        id: 'dim_pet',
        label: '归入宠物专项（独立剥离统计）',
        shortLabel: '归入宠物专项',
        role: 'durable',
        colorToken: 'rose',
      },
    ],
    customCategories: [
      {
        id: 'daily',
        statGroup: 'daily',
        icon: '🛒',
        label: '日常消费',
        shortLabel: '日常消费',
        subCategories: ['买菜生鲜'],
      },
      {
        id: 'cat_pets',
        statGroup: 'dim_pet',
        icon: '🐾',
        label: '宠物养育',
        shortLabel: '宠物养育',
        subCategories: ['宠物医疗'],
      },
    ],
  };

  assert.equal(getEffectiveStatDimensions(settings).length, 2);
  assert.equal(resolveStatDimensionMeta('dim_pet', settings).shortLabel, '归入宠物专项');

  const petExp = makeExpense({
    id: 'pet-vet',
    date: '2026-11-18',
    title: '猫咪年度体检',
    majorCategory: 'daily',
    majorCategoryId: 'cat_pets',
    majorCategoryLabel: '宠物养育',
    subCategory: '宠物医疗',
    amount: 650,
    payer: 'A',
  });
  const foodExp = makeExpense({
    id: 'food-1',
    date: '2026-11-18',
    title: '山姆买菜',
    majorCategory: 'daily',
    majorCategoryId: 'daily',
    subCategory: '买菜生鲜',
    amount: 350,
    payer: 'B',
  });

  const resolvedPet = resolveExpenseMajorCategoryMeta(petExp, settings);
  assert.equal(resolvedPet.statDimensionId, 'dim_pet');
  assert.equal(resolvedPet.statDimensionLabel, '归入宠物专项');
  assert.equal(resolvedPet.statDimensionColor, 'rose');
  // Since dim_pet has role 'durable', it maps into isolated durable bucket rather than routine daily
  assert.equal(resolvedPet.statGroup, 'durable');

  const period = calculatePeriodSummary(
    [petExp, foodExp],
    [],
    baseBudgets,
    '2026-11',
    sampleAccounts,
    settings
  );
  assert.equal(period.dailyTotal, 350);
  assert.equal(period.durableTotal, 650);
  assert.equal(period.routineLivingTotal, 350);
  assert.equal(period.dimensionTotals.length, 2);
  const petDimSummary = period.dimensionTotals.find((d) => d.id === 'dim_pet');
  assert.ok(petDimSummary);
  assert.equal(petDimSummary.amount, 650);
  assert.equal(petDimSummary.count, 1);
  assert.equal(petDimSummary.shortLabel, '归入宠物专项');
  assert.equal(period.subCategoryTotals[0].statDimensionId, 'dim_pet');
  assert.equal(period.subCategoryTotals[0].statDimensionLabel, '归入宠物专项');
  assert.equal(period.subCategoryTotals[0].statDimensionColor, 'rose');
});

test('annual summary includes custom dimensions (4 classes) and populates monthly byDimension breakdown', () => {
  const settings: HouseholdSettings = {
    householdName: '测试账本',
    moveInDate: '2026-11-01',
    partnerA: { id: 'A', name: '比卡超' },
    partnerB: { id: 'B', name: '波加曼' },
    accounts: sampleAccounts,
    budgets: baseBudgets,
    statDimensions: [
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
      {
        id: 'dim_travel',
        label: '归入旅行游玩（独立剥离统计）',
        shortLabel: '归入旅行游玩',
        role: 'durable',
        colorToken: 'rose',
      },
    ],
    customCategories: [
      {
        id: 'daily',
        statGroup: 'daily',
        icon: '🛒',
        label: '日常消费',
        shortLabel: '日常消费',
        subCategories: ['买菜生鲜'],
      },
      {
        id: 'fixed',
        statGroup: 'fixed',
        icon: '🏠',
        label: '固定周期',
        shortLabel: '固定周期',
        subCategories: ['房租'],
      },
      {
        id: 'durable',
        statGroup: 'durable',
        icon: '🛋️',
        label: '耐用品',
        shortLabel: '耐用品',
        subCategories: ['大家电'],
      },
      {
        id: 'cat_travel',
        statGroup: 'dim_travel',
        icon: '✈️',
        label: '旅行消费',
        shortLabel: '旅行消费',
        subCategories: ['酒店', '飞机'],
      },
    ],
  };

  const expenses: ExpenseRecord[] = [
    makeExpense({ id: 't1', date: '2026-11-02', majorCategory: 'daily', majorCategoryId: 'daily', subCategory: '买菜生鲜', amount: 500 }),
    makeExpense({ id: 't2', date: '2026-11-05', majorCategory: 'fixed', majorCategoryId: 'fixed', subCategory: '房租', amount: 4000 }),
    makeExpense({ id: 't3', date: '2026-11-09', majorCategory: 'durable', majorCategoryId: 'durable', subCategory: '大家电', amount: 1200 }),
    makeExpense({
      id: 't4',
      date: '2026-11-12',
      majorCategory: 'durable',
      majorCategoryId: 'cat_travel',
      majorCategoryLabel: '旅行消费',
      subCategory: '酒店',
      amount: 1789.73,
    }),
  ];

  const annual = calculateAnnualSummary(expenses, [], '2026', settings);
  assert.equal(annual.dimensions.length, 4);
  const travelSeries = annual.dimensions.find((d) => d.id === 'dim_travel');
  assert.ok(travelSeries);
  assert.equal(travelSeries.displayName, '旅行游玩');
  assert.equal(travelSeries.colorToken, 'rose');
  assert.equal(travelSeries.total, 1789.73);

  const nov = annual.months[10];
  assert.equal(nov.month, '2026-11');
  assert.equal(nov.byDimension['daily'], 500);
  assert.equal(nov.byDimension['fixed'], 4000);
  assert.equal(nov.byDimension['durable'], 1200);
  assert.equal(nov.byDimension['dim_travel'], 1789.73);
  assert.equal(nov.routine, 4500);
  assert.equal(annual.avgMonthlyRoutine, 4500);
});

test('supports single-day and custom date-range period filters in matchesPeriodFilter and calculatePeriodSummary', () => {
  assert.equal(isCustomPeriodKey('2026-11'), false);
  assert.equal(isCustomPeriodKey('ALL'), false);
  assert.equal(isCustomPeriodKey('DAY:2026-11-18'), true);
  assert.equal(isCustomPeriodKey('RANGE:2026-11-05~2026-11-18'), true);

  assert.deepEqual(parsePeriodFilter('DAY:2026-11-18'), {
    kind: 'day',
    date: '2026-11-18',
  });
  // Reversed range normalizes start <= end
  assert.deepEqual(parsePeriodFilter('RANGE:2026-11-18~2026-11-05'), {
    kind: 'range',
    start: '2026-11-05',
    end: '2026-11-18',
  });

  assert.equal(matchesPeriodFilter('2026-11-18', 'DAY:2026-11-18'), true);
  assert.equal(matchesPeriodFilter('2026-11-17', 'DAY:2026-11-18'), false);
  assert.equal(matchesPeriodFilter('2026-11-10', 'RANGE:2026-11-05~2026-11-18'), true);
  assert.equal(matchesPeriodFilter('2026-11-04', 'RANGE:2026-11-05~2026-11-18'), false);
  assert.equal(matchesPeriodFilter('2026-11-19', 'RANGE:2026-11-05~2026-11-18'), false);

  assert.equal(getPeriodFilterShortLabel('DAY:2026-11-18', false), '2026-11-18 单日');
  assert.equal(getPeriodFilterShortLabel('DAY:2026-11-18', true), '11-18');
  assert.equal(
    getPeriodFilterShortLabel('RANGE:2026-11-05~2026-11-18', false),
    '2026-11-05 ~ 11-18'
  );
  assert.equal(
    getPeriodFilterShortLabel('RANGE:2026-11-05~2026-11-18', true),
    '11-05~11-18'
  );
  assert.equal(
    getPeriodFilterShortLabel('RANGE:2025-12-28~2026-01-03', false),
    '2025-12-28 ~ 2026-01-03'
  );
  assert.equal(getPeriodDefaultMonth('DAY:2026-11-18'), '2026-11');
  assert.equal(getPeriodDefaultMonth('RANGE:2026-10-25~2026-11-05'), '2026-10');

  const expenses: ExpenseRecord[] = [
    makeExpense({ id: 'p1', date: '2026-11-01', amount: 100 }),
    makeExpense({ id: 'p2', date: '2026-11-10', amount: 45.6 }),
    makeExpense({ id: 'p3', date: '2026-11-17', amount: 77.51 }),
    makeExpense({ id: 'p4', date: '2026-11-18', amount: 22.75 }),
  ];

  const singleDaySummary = calculatePeriodSummary(
    expenses,
    [],
    baseBudgets,
    'DAY:2026-11-17',
    sampleAccounts
  );
  assert.equal(singleDaySummary.itemCount, 1);
  assert.equal(singleDaySummary.dailyTotal, 77.51);

  const rangeSummary = calculatePeriodSummary(
    expenses,
    [],
    baseBudgets,
    'RANGE:2026-11-10~2026-11-18',
    sampleAccounts
  );
  assert.equal(rangeSummary.itemCount, 3);
  assert.equal(rangeSummary.dailyTotal, 145.86);
});

test('calculateSelectedTotal sums only checked items in current filtered list with cent precision', () => {
  const filtered = [
    { id: 'e1', amount: 45.6 },
    { id: 'e2', amount: 12.0 },
    { id: 'e3', amount: 77.51 },
  ];

  const result = calculateSelectedTotal(filtered, {
    e1: true,
    e3: true,
    e_hidden_by_filter: true,
  });
  assert.equal(result.count, 2);
  assert.equal(result.total, 123.11);

  const empty = calculateSelectedTotal(filtered, {});
  assert.equal(empty.count, 0);
  assert.equal(empty.total, 0);
});

test('parseSearchTerms splits English/Chinese semicolons, trims, lowercases, and deduplicates', () => {
  assert.deepEqual(parseSearchTerms(''), []);
  assert.deepEqual(parseSearchTerms('   ; ；  '), []);
  assert.deepEqual(parseSearchTerms('山姆'), ['山姆']);
  assert.deepEqual(parseSearchTerms('山姆; 支付宝'), ['山姆', '支付宝']);
  assert.deepEqual(parseSearchTerms('山姆；支付宝;  高达 ；  山姆 ;'), [
    '山姆',
    '支付宝',
    '高达',
  ]);
  assert.deepEqual(parseSearchTerms('Apple; APPLE ; apple'), ['apple']);
});

test('matchesAnySearchTerm matches OR-union across multiple fields including title, channel, and source', () => {
  const terms = parseSearchTerms('山姆; 支付宝');
  // Matches first term in title/source
  assert.equal(
    matchesAnySearchTerm(['山姆会员店 (9件)', '微信支付', '山姆'], terms),
    true
  );
  // Matches second term in payment channel
  assert.equal(
    matchesAnySearchTerm(['外卖午餐', '支付宝', '美团'], terms),
    true
  );
  // Matches neither term
  assert.equal(
    matchesAnySearchTerm(['物业管理费', '微信支付', '无来源', undefined, null], terms),
    false
  );
  // Case-insensitive match
  assert.equal(
    matchesAnySearchTerm(['Happy Call 不粘锅'], parseSearchTerms('happy; 京东')),
    true
  );
  // Empty search terms match everything
  assert.equal(matchesAnySearchTerm(['任意项目'], []), true);
});

test('filterLedgerExpenses supports multi-select subcategories (e.g. 厨房调味 + 买菜生鲜) across normal and merged orders', () => {
  const settings: HouseholdSettings = {
    householdName: '测试账本',
    moveInDate: '2026-06-01',
    partnerA: { id: 'A', name: '比卡超' },
    partnerB: { id: 'B', name: '波加曼' },
    accounts: sampleAccounts,
    budgets: baseBudgets,
    purchaseSources: ['山姆', '淘宝', '京东'],
  };

  const expenses: ExpenseRecord[] = [
    makeExpense({
      id: 'e-veggie',
      date: '2026-11-18',
      title: '盒马鲜生',
      majorCategory: 'daily',
      subCategory: '买菜生鲜',
      purchaseSource: '淘宝',
      payer: 'A',
      paymentChannel: 'alipay',
      accountId: 'acc-boc',
      lockByA: true,
      lockByB: false,
    }),
    makeExpense({
      id: 'e-spice',
      date: '2026-11-17',
      title: '酱油蚝油套装',
      majorCategory: 'daily',
      subCategory: '厨房调味',
      purchaseSource: '',
      payer: 'B',
      paymentChannel: 'wechat',
      accountId: 'acc-citic',
      lockByA: false,
      lockByB: false,
    }),
    makeExpense({
      id: 'e-rent',
      date: '2026-11-16',
      title: '11月房租',
      majorCategory: 'fixed',
      subCategory: '房租',
      purchaseSource: '',
      payer: 'shared',
      paymentChannel: 'card_direct',
      accountId: 'acc-shared',
      lockByA: true,
      lockByB: true,
    }),
    makeExpense({
      id: 'e-merged-sams',
      date: '2026-11-15',
      title: '山姆会员店 (合单)',
      majorCategory: 'daily',
      subCategory: '合单汇总',
      purchaseSource: '山姆',
      payer: 'B',
      paymentChannel: 'alipay',
      accountId: 'acc-citic',
      isMerged: true,
      splitItems: [
        {
          id: 'sp-salt',
          title: '莫顿牌无碘盐',
          majorCategory: 'daily',
          subCategory: '厨房调味',
          amount: 19.9,
          purchaseSource: '山姆',
        },
        {
          id: 'sp-milk',
          title: '鲜牛奶',
          majorCategory: 'daily',
          subCategory: '水果零食',
          amount: 17.9,
          purchaseSource: '山姆',
        },
      ],
    }),
  ];

  const baseCriteria: LedgerFilterCriteria = {
    selectedMonth: 'ALL',
    searchTerms: [],
    majorIds: [],
    subCategories: [],
    sources: [],
    payers: [],
    channels: [],
    accountIds: [],
    lockStatuses: [],
  };

  // Multi-select subcategories: 厨房调味 OR 买菜生鲜 (matches normal veggie, normal spice, and merged order containing salt)
  const subMatched = filterLedgerExpenses(
    expenses,
    { ...baseCriteria, subCategories: ['厨房调味', '买菜生鲜'] },
    settings
  );
  assert.deepEqual(
    subMatched.map((e) => e.id),
    ['e-veggie', 'e-spice', 'e-merged-sams']
  );

  // Multi-select purchase sources: NONE (无来源) OR 山姆
  assert.equal(matchesMultiSource('', ['NONE', '山姆']), true);
  assert.equal(matchesMultiSource('山姆', ['NONE', '山姆']), true);
  assert.equal(matchesMultiSource('淘宝', ['NONE', '山姆']), false);
  const sourceMatched = filterLedgerExpenses(
    expenses,
    { ...baseCriteria, sources: ['NONE', '山姆'] },
    settings
  );
  assert.deepEqual(
    sourceMatched.map((e) => e.id),
    ['e-spice', 'e-rent', 'e-merged-sams']
  );

  // Multi-select across multiple dimensions (AND across dimensions, OR within each dimension):
  // subCategories in [厨房调味, 买菜生鲜] AND channels in [alipay] AND payers in [A, B]
  const combined = filterLedgerExpenses(
    expenses,
    {
      ...baseCriteria,
      subCategories: ['厨房调味', '买菜生鲜'],
      channels: ['alipay'],
      payers: ['A', 'B'],
    },
    settings
  );
  assert.deepEqual(
    combined.map((e) => e.id),
    ['e-veggie', 'e-merged-sams']
  );

  // Multi-select subcategories + parent-level search term ('支付宝') on merged order
  const mergedParentSearchWithChildSub = filterLedgerExpenses(
    expenses,
    {
      ...baseCriteria,
      subCategories: ['厨房调味'],
      searchTerms: parseSearchTerms('支付宝'),
    },
    settings
  );
  assert.deepEqual(
    mergedParentSearchWithChildSub.map((e) => e.id),
    ['e-merged-sams']
  );

  // Multi-select lock statuses: unlocked OR dual_locked
  const lockMatched = filterLedgerExpenses(
    expenses,
    { ...baseCriteria, lockStatuses: ['unlocked', 'dual_locked'] },
    settings
  );
  assert.deepEqual(
    lockMatched.map((e) => e.id),
    ['e-spice', 'e-rent', 'e-merged-sams']
  );

  // Multi-select lock statuses on incomes
  const incomes: IncomeRecord[] = [
    {
      id: 'i1',
      date: '2026-11-05',
      title: '工资',
      category: '工资薪金',
      amount: 10000,
      recipient: 'A',
      lockByA: true,
      lockByB: false,
      createdBy: 'A',
      createdAt: '2026-11-05T00:00:00Z',
    },
    {
      id: 'i2',
      date: '2026-11-10',
      title: '奖金',
      category: '奖金津贴',
      amount: 2000,
      recipient: 'B',
      lockByA: false,
      lockByB: false,
      createdBy: 'B',
      createdAt: '2026-11-10T00:00:00Z',
    },
  ];
  const matchedIncomes = filterLedgerIncomes(
    incomes,
    {
      selectedMonth: 'ALL',
      searchTerms: [],
      lockStatuses: ['unlocked', 'locked_A'],
    },
    settings
  );
  assert.equal(matchedIncomes.length, 2);
});

test('shiftIsoDate steps previous/next day accurately across month, year, and leap-year boundaries', () => {
  assert.equal(shiftIsoDate('2026-07-29', -1), '2026-07-28');
  assert.equal(shiftIsoDate('2026-07-29', 1), '2026-07-30');
  assert.equal(shiftIsoDate('2026-03-01', -1), '2026-02-28');
  assert.equal(shiftIsoDate('2028-03-01', -1), '2028-02-29');
  assert.equal(shiftIsoDate('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftIsoDate('2026-01-01', -1), '2025-12-31');
});

test('buildMergedOrderDraft consolidates normal and already-merged expenses into splitItems with accurate parent defaults', () => {
  const settings: HouseholdSettings = {
    householdName: '测试账本',
    moveInDate: '2026-06-01',
    partnerA: { id: 'A', name: '比卡超' },
    partnerB: { id: 'B', name: '波加曼' },
    accounts: sampleAccounts,
    budgets: baseBudgets,
    purchaseSources: ['山姆', '淘宝', '京东'],
  };

  const selected: ExpenseRecord[] = [
    makeExpense({
      id: 'exp-a',
      date: '2026-07-28',
      title: '韩国不粘锅',
      majorCategory: 'durable',
      subCategory: '厨房设备',
      amount: 298.0,
      payer: 'A',
      paymentChannel: 'alipay',
      accountId: 'acc-boc',
      purchaseSource: '淘宝',
      notes: '旗舰店',
    }),
    makeExpense({
      id: 'exp-b',
      date: '2026-07-29',
      title: '无碘盐 + 生抽',
      majorCategory: 'daily',
      subCategory: '厨房调味',
      amount: 32.45,
      payer: 'A',
      paymentChannel: 'alipay',
      accountId: 'acc-boc',
      purchaseSource: '淘宝',
      lockByA: true,
    }),
    makeExpense({
      id: 'exp-already-merged',
      date: '2026-07-29',
      title: '原小合单',
      majorCategory: 'daily',
      subCategory: '合单汇总',
      amount: 50.1,
      payer: 'A',
      paymentChannel: 'alipay',
      accountId: 'acc-boc',
      purchaseSource: '淘宝',
      isMerged: true,
      splitItems: [
        {
          id: 'c1',
          title: '厨房纸',
          majorCategory: 'daily',
          subCategory: '纸巾日化',
          amount: 20.1,
          purchaseSource: '淘宝',
        },
        {
          id: 'c2',
          title: '保鲜膜',
          majorCategory: 'daily',
          subCategory: '纸巾日化',
          amount: 30.0,
          purchaseSource: '淘宝',
        },
      ],
    }),
  ];

  const draft = buildMergedOrderDraft(selected, settings);
  assert.equal(draft.date, '2026-07-29');
  assert.equal(draft.purchaseSource, '淘宝');
  assert.equal(draft.title, '淘宝合单 (4笔)');
  assert.equal(draft.payer, 'A');
  assert.equal(draft.paymentChannel, 'alipay');
  assert.equal(draft.accountId, 'acc-boc');
  assert.equal(draft.splitItems.length, 4);
  assert.equal(draft.amount, 380.55);
  assert.equal(draft.lockedExpenses.length, 1);
  assert.equal(draft.lockedExpenses[0].id, 'exp-b');
  assert.deepEqual(
    draft.splitItems.map((i) => i.title),
    ['无碘盐 + 生抽', '厨房纸', '保鲜膜', '韩国不粘锅']
  );
});

test('merged order 0-yuan gift split items preserve price consistency, zero-impact stats, and CSV export parity', () => {
  const settings: HouseholdSettings = {
    householdName: '测试账本',
    moveInDate: '2026-06-01',
    partnerA: { id: 'A', name: '比卡超' },
    partnerB: { id: 'B', name: '波加曼' },
    accounts: sampleAccounts,
    budgets: baseBudgets,
    purchaseSources: ['盒马鲜生', '淘宝'],
  };

  const hemaMerged = makeExpense({
    id: 'exp-hema-1',
    date: '2026-12-08',
    title: '盒马鲜生 白萝卜/虫草花/玉米/布拉塔等',
    majorCategory: 'daily',
    subCategory: '合单汇总',
    amount: 43.63,
    payer: 'shared',
    paymentChannel: 'alipay',
    accountId: 'acc-boc',
    isMerged: true,
    splitItems: [
      { id: 's1', title: '白萝卜 300g', majorCategory: 'daily', subCategory: '买菜生鲜', amount: 0.87 },
      { id: 's2', title: '鲜虫草花 120g', majorCategory: 'daily', subCategory: '买菜生鲜', amount: 1.88 },
      { id: 's3', title: '超甜金银水果玉米 400g', majorCategory: 'daily', subCategory: '买菜生鲜', amount: 10.18 },
      { id: 's4', title: '罗勒 20g', majorCategory: 'daily', subCategory: '买菜生鲜', amount: 4.37 },
      { id: 's5', title: '和润 布拉塔奶酪 300g', majorCategory: 'daily', subCategory: '买菜生鲜', amount: 25.33 },
      { id: 's6', title: '环保包装费', majorCategory: 'daily', subCategory: '其他日常', amount: 1.0 },
      { id: 's7', title: '香葱 约20g', majorCategory: 'daily', subCategory: '买菜生鲜', amount: 0 },
    ],
  });

  // 1. Summary & price consistency check
  const summary = getMergedSplitSummary(hemaMerged);
  assert.equal(summary.splitCount, 7);
  assert.equal(summary.giftCount, 1);
  assert.equal(summary.splitSum, 43.63);
  assert.equal(summary.remaining, 0);
  assert.equal(summary.isBalanced, true);
  assert.equal(isGiftSplitItem(hemaMerged.splitItems![6]), true);
  assert.equal(isGiftSplitItem(hemaMerged.splitItems![0]), false);

  // Price mismatch detection when subtotal differs from parent total
  const mismatched = {
    ...hemaMerged,
    amount: 45.0,
  };
  const mismatchSummary = getMergedSplitSummary(mismatched);
  assert.equal(mismatchSummary.isBalanced, false);
  assert.equal(mismatchSummary.remaining, 1.37);

  // 2. Stats neutrality: adding 0-yuan gift does not distort daily/total spending
  const expanded = expandExpensesForStats([hemaMerged]);
  assert.equal(expanded.length, 7);
  const periodSummary = calculatePeriodSummary(
    [hemaMerged],
    [],
    baseBudgets,
    '2026-12',
    sampleAccounts,
    settings
  );
  assert.equal(periodSummary.dailyTotal, 43.63);
  assert.equal(periodSummary.grandTotalOutflow, 43.63);

  // 3. CSV export includes gift row with 0.00 and avoids duplicate 【赠】 prefix
  assert.equal(formatGiftCsvTitle('香葱 约20g'), '【赠品】香葱 约20g');
  assert.equal(formatGiftCsvTitle('【赠】香葱 约20g'), '【赠】香葱 约20g');
  const csv = generateExpensesCsv([hemaMerged], settings);
  assert.ok(csv.includes('合单 (7 笔明细，含 1 赠品)'));
  assert.ok(csv.includes('↳ 【赠品】香葱 约20g'));
  assert.ok(csv.includes(',0.00,'));

  // 4. Batch-merging an existing merged order preserves its 0-yuan gift item
  const extraExpense = makeExpense({
    id: 'exp-extra',
    date: '2026-12-08',
    title: '矿泉水',
    majorCategory: 'daily',
    subCategory: '饮品零食',
    amount: 6.37,
    payer: 'shared',
    paymentChannel: 'alipay',
    accountId: 'acc-boc',
  });
  const batchDraft = buildMergedOrderDraft([hemaMerged, extraExpense], settings);
  assert.equal(batchDraft.splitItems.length, 8);
  assert.equal(batchDraft.amount, 50.0);
  const preservedGift = batchDraft.splitItems.find((i) => i.title === '香葱 约20g');
  assert.ok(preservedGift);
  assert.equal(preservedGift.amount, 0);
});

test('classifyUtilityEnergyExpense strictly allows only 固定及周期性支出 + 5 exact subcategories', () => {
  // Valid: majorCategory === 'fixed' with exact 5 subcategories
  assert.equal(
    classifyUtilityEnergyExpense({ majorCategory: 'fixed', subCategory: '水费' }),
    'water'
  );
  assert.equal(
    classifyUtilityEnergyExpense({ majorCategory: 'fixed', subCategory: '电费' }),
    'electricity'
  );
  assert.equal(
    classifyUtilityEnergyExpense({ majorCategory: 'fixed', subCategory: '燃气费' }),
    'gas'
  );
  assert.equal(
    classifyUtilityEnergyExpense({ majorCategory: 'fixed', subCategory: '加油' }),
    'fuel'
  );
  assert.equal(
    classifyUtilityEnergyExpense({ majorCategory: 'fixed', subCategory: '充电' }),
    'ev_charging'
  );

  // Excluded: power strips / daily shopping / durables even if title mentions 充电 or 电
  assert.equal(
    classifyUtilityEnergyExpense({
      majorCategory: 'durable',
      subCategory: '小家电',
    }),
    null
  );
  assert.equal(
    classifyUtilityEnergyExpense({
      majorCategory: 'daily',
      subCategory: '充电',
    }),
    null
  );
  assert.equal(
    classifyUtilityEnergyExpense({
      majorCategory: 'daily',
      subCategory: '加油',
    }),
    null
  );
  // Excluded: fixed category with other subcategories (e.g., 房租, 物业管理费, 其他固定账单)
  assert.equal(
    classifyUtilityEnergyExpense({
      majorCategory: 'fixed',
      subCategory: '其他固定账单',
    }),
    null
  );
  assert.equal(
    classifyUtilityEnergyExpense({
      majorCategory: 'fixed',
      subCategory: '房租',
    }),
    null
  );
});

test('calculateUtilityEnergyMonthlySummary supports cross-year custom month ranges (2026-07 to 2027-01) and excludes non-fixed items', () => {
  assert.equal(shiftMonthKey('2027-01', -6), '2026-07');
  assert.equal(shiftMonthKey('2026-12', 1), '2027-01');
  assert.deepEqual(listMonthsInRange('2026-07', '2027-01'), [
    '2026-07',
    '2026-08',
    '2026-09',
    '2026-10',
    '2026-11',
    '2026-12',
    '2027-01',
  ]);
  // Reversed inputs normalize automatically
  assert.deepEqual(listMonthsInRange('2027-01', '2026-11'), [
    '2026-11',
    '2026-12',
    '2027-01',
  ]);

  const expenses: ExpenseRecord[] = [
    // Outside range (2026-06)
    makeExpense({
      id: 'u-jun',
      date: '2026-06-15',
      title: '6月电费',
      majorCategory: 'fixed',
      subCategory: '电费',
      amount: 199,
    }),
    // Inside range: 2026-07
    makeExpense({
      id: 'u-jul-water',
      date: '2026-07-10',
      title: '7月水费',
      majorCategory: 'fixed',
      subCategory: '水费',
      amount: 58.4,
    }),
    makeExpense({
      id: 'u-jul-fuel',
      date: '2026-07-18',
      title: '7月加油',
      majorCategory: 'fixed',
      subCategory: '加油',
      amount: 380,
    }),
    // Inside range: 2026-08 merged order with split items (fixed utilities + daily noise item)
    makeExpense({
      id: 'u-aug-merged',
      date: '2026-08-05',
      title: '8月综合账单合单',
      majorCategory: 'fixed',
      subCategory: '合单汇总',
      amount: 649,
      isMerged: true,
      splitItems: [
        { id: 'sp-1', title: '8月水费', majorCategory: 'fixed', subCategory: '水费', amount: 72.5 },
        { id: 'sp-2', title: '8月电费', majorCategory: 'fixed', subCategory: '电费', amount: 465.5 },
        { id: 'sp-3', title: '8月燃气费', majorCategory: 'fixed', subCategory: '燃气费', amount: 52 },
        { id: 'sp-4', title: '公牛快充接线板', majorCategory: 'durable', subCategory: '小家电', amount: 59 },
      ],
    }),
    // False-positive trap: power strip under daily/durable mentioning 充电 in title
    makeExpense({
      id: 'u-strip-1',
      date: '2026-11-11',
      title: '公牛USB充电接线板',
      majorCategory: 'durable',
      subCategory: '小家电',
      amount: 79,
    }),
    makeExpense({
      id: 'u-strip-2',
      date: '2026-11-12',
      title: '桌面多孔充电接线板',
      majorCategory: 'daily',
      subCategory: '其他日常',
      amount: 49,
    }),
    // Inside range: 2026-12 fixed EV charging
    makeExpense({
      id: 'u-dec-ev',
      date: '2026-12-19',
      title: '地库电桩充电',
      majorCategory: 'fixed',
      subCategory: '充电',
      amount: 96.8,
    }),
    // Inside range: 2027-01 cross-year utility bills
    makeExpense({
      id: 'u-jan27-elec',
      date: '2027-01-08',
      title: '27年1月电费',
      majorCategory: 'fixed',
      subCategory: '电费',
      amount: 245,
    }),
    makeExpense({
      id: 'u-jan27-gas',
      date: '2027-01-10',
      title: '27年1月供暖燃气费',
      majorCategory: 'fixed',
      subCategory: '燃气费',
      amount: 168.5,
    }),
  ];

  // Default range spans across 2026-06..2027-01 (8 months <= 12)
  const defaultRange = getDefaultUtilityMonthRange(expenses);
  assert.deepEqual(defaultRange, { startMonth: '2026-06', endMonth: '2027-01' });

  // Custom cross-year period: 2026-07 to 2027-01
  const summary = calculateUtilityEnergyMonthlySummary(expenses, {
    startMonth: '2026-07',
    endMonth: '2027-01',
  });

  assert.equal(summary.startMonth, '2026-07');
  assert.equal(summary.endMonth, '2027-01');
  assert.equal(summary.monthCount, 7);
  assert.equal(summary.spansMultipleYears, true);
  assert.equal(summary.periodLabel, '2026-07 至 2027-01');
  assert.equal(summary.months[0].label, '26/07');
  assert.equal(summary.months[6].label, '27/01');

  // Verify the two power strips & the June bill were strictly excluded
  assert.equal(summary.matchedItems.length, 8);
  assert.ok(
    summary.matchedItems.every((item) => !item.expense.title.includes('接线板'))
  );

  // Check July 2026, Aug 2026, Dec 2026, Jan 2027 buckets
  const jul = summary.months[0];
  assert.equal(jul.month, '2026-07');
  assert.equal(jul.bySeries.water, 58.4);
  assert.equal(jul.bySeries.fuel, 380);
  assert.equal(jul.total, 438.4);

  const aug = summary.months[1];
  assert.equal(aug.month, '2026-08');
  assert.equal(aug.bySeries.water, 72.5);
  assert.equal(aug.bySeries.electricity, 465.5);
  assert.equal(aug.bySeries.gas, 52);
  assert.equal(aug.total, 590);

  const dec = summary.months[5];
  assert.equal(dec.month, '2026-12');
  assert.equal(dec.bySeries.ev_charging, 96.8);
  assert.equal(dec.total, 96.8);

  const jan27 = summary.months[6];
  assert.equal(jan27.month, '2027-01');
  assert.equal(jan27.bySeries.electricity, 245);
  assert.equal(jan27.bySeries.gas, 168.5);
  assert.equal(jan27.total, 413.5);

  // Totals across 2026-07..2027-01
  assert.equal(summary.homeTotal, 1061.9);
  assert.equal(summary.vehicleTotal, 476.8);
  assert.equal(summary.grandTotal, 1538.7);
  assert.equal(summary.activeMonthCount, 4);
});

test('Merged order split item refunds handle Taobao coupon-stacking mismatch, exact net ledger totals, full refunds, and undo', () => {
  const settings: HouseholdSettings = {
    householdName: '栖居小家',
    moveInDate: '2026-01-01',
    partnerA: { id: 'A', name: '比卡超', pin: '1111' },
    partnerB: { id: 'B', name: '波加曼', pin: '2222' },
    budgets: baseBudgets,
    accounts: sampleAccounts,
  };
  const baseOrder = makeExpense({
    id: 'exp-ntp-3',
    date: '2026-12-08',
    title: '奶糖派 内衣 3件',
    majorCategory: 'daily',
    subCategory: '合单汇总',
    amount: 419.42,
    payer: 'shared',
    purchaseSource: '淘宝',
    isMerged: true,
    splitItems: [
      {
        id: 'sp-1',
        title: '博主专享 奶糖派大胸显大贝 贝壳杯透气版 薄雾玫瑰 70G',
        majorCategory: 'daily',
        subCategory: '内外衣裤',
        amount: 142.37,
        purchaseSource: '淘宝',
      },
      {
        id: 'sp-2',
        title: '博主专享 奶糖派大胸显大贝 贝壳杯透气版 香草奶油 70f',
        majorCategory: 'daily',
        subCategory: '内外衣裤',
        amount: 142.37,
        purchaseSource: '淘宝',
      },
      {
        id: 'sp-3',
        title: '奶糖派 光面贝壳杯大胸内衣女 海星白 2.0',
        majorCategory: 'daily',
        subCategory: '内外衣裤',
        amount: 134.68,
        purchaseSource: '淘宝',
      },
    ],
  });

  // Step 1: Refund Item 1 (original ¥142.37) with actual Taobao coupon-stacked refund ¥159.03
  const step1 = applyMergedSplitRefunds(baseOrder, {
    'sp-1': { isRefunded: true, refundAmount: 159.03 },
    'sp-2': { isRefunded: false, refundAmount: 0 },
    'sp-3': { isRefunded: false, refundAmount: 0 },
  });
  assert.equal(step1.refundCount, 1);
  assert.equal(step1.refundTotal, 159.03);
  assert.equal(step1.originalAmount, 419.42);
  assert.equal(step1.amount, 260.39);
  assert.equal(isRefundedSplitItem(step1.splitItems[0]), true);
  assert.equal(step1.splitItems[0].refundAmount, 159.03);
  assert.equal(isRefundedSplitItem(step1.splitItems[1]), false);

  const orderAfter1: ExpenseRecord = {
    ...baseOrder,
    amount: step1.amount,
    originalAmount: step1.originalAmount,
    splitItems: step1.splitItems,
  };
  const summary1 = getMergedSplitSummary(orderAfter1);
  assert.equal(summary1.isBalanced, true); // original 419.42 still equals splitSum 419.42!
  assert.equal(summary1.originalAmount, 419.42);
  assert.equal(summary1.refundTotal, 159.03);
  assert.equal(summary1.netAmount, 260.39);
  assert.equal(getMergedOrderOriginalAmount(orderAfter1), 419.42);

  const expanded1 = expandExpensesForStats([orderAfter1]);
  assert.equal(expanded1.length, 2); // Item 1 excluded!
  const expandedSum1 =
    Math.round(expanded1.reduce((s, e) => s + e.amount, 0) * 100) / 100;
  assert.equal(expandedSum1, 260.39); // Exact cent reconciliation!

  // Step 2: Also refund Item 3 (¥134.68 -> ¥134.68), leaving only Item 2 kept
  const step2 = applyMergedSplitRefunds(orderAfter1, {
    'sp-1': { isRefunded: true, refundAmount: 159.03 },
    'sp-2': { isRefunded: false, refundAmount: 0 },
    'sp-3': { isRefunded: true, refundAmount: 134.68 },
  });
  assert.equal(step2.refundCount, 2);
  assert.equal(step2.refundTotal, 293.71);
  assert.equal(step2.amount, 125.71);
  assert.equal(step2.originalAmount, 419.42);

  const orderAfter2: ExpenseRecord = {
    ...orderAfter1,
    amount: step2.amount,
    originalAmount: step2.originalAmount,
    splitItems: step2.splitItems,
  };
  const expanded2 = expandExpensesForStats([orderAfter2]);
  assert.equal(expanded2.length, 1);
  assert.equal(expanded2[0].title, '博主专享 奶糖派大胸显大贝 贝壳杯透气版 香草奶油 70f');
  assert.equal(expanded2[0].amount, 125.71);

  const periodSummary = calculatePeriodSummary(
    [orderAfter2],
    [],
    baseBudgets,
    '2026-12',
    sampleAccounts,
    settings
  );
  assert.equal(periodSummary.dailyTotal, 125.71);
  assert.equal(periodSummary.grandTotalOutflow, 125.71);

  const annualSummary = calculateAnnualSummary([orderAfter2], [], '2026', settings);
  assert.equal(annualSummary.totalOutflow, 125.71);

  const csv = generateExpensesCsv([orderAfter2], settings, {
    periodLabel: '2026-12',
  });
  assert.ok(csv.includes('125.71'));
  assert.ok(csv.includes('【已退货退款】博主专享 奶糖派大胸显大贝 贝壳杯透气版 薄雾玫瑰 70G'));
  assert.ok(csv.includes('实退 ¥159.03'));

  // Step 3: Full refund of all 3 items (exceeds or equals 419.42 -> net 0.00, excluded from totals)
  const fullRefund = applyMergedSplitRefunds(orderAfter2, {
    'sp-1': { isRefunded: true, refundAmount: 159.03 },
    'sp-2': { isRefunded: true, refundAmount: 142.37 },
    'sp-3': { isRefunded: true, refundAmount: 134.68 },
  });
  assert.equal(fullRefund.refundCount, 3);
  assert.equal(fullRefund.amount, 0);
  const fullOrder: ExpenseRecord = {
    ...orderAfter2,
    amount: fullRefund.amount,
    originalAmount: fullRefund.originalAmount,
    splitItems: fullRefund.splitItems,
  };
  assert.equal(expandExpensesForStats([fullOrder]).length, 0);
  assert.equal(
    calculatePeriodSummary(
      [fullOrder],
      [],
      baseBudgets,
      '2026-12',
      sampleAccounts,
      settings
    ).grandTotalOutflow,
    0
  );

  // Step 4: Undo all refunds -> restores original ¥419.42 cleanly
  const undone = applyMergedSplitRefunds(fullOrder, {
    'sp-1': { isRefunded: false, refundAmount: 0 },
    'sp-2': { isRefunded: false, refundAmount: 0 },
    'sp-3': { isRefunded: false, refundAmount: 0 },
  });
  assert.equal(undone.refundCount, 0);
  assert.equal(undone.refundTotal, 0);
  assert.equal(undone.amount, 419.42);
  assert.equal(undone.originalAmount, undefined);

  // Step 5: Deleting a refunded split item recalculates net total cleanly
  const afterDeleteRefunded = recalculateMergedOrderTotals(
    orderAfter1,
    orderAfter1.splitItems!.filter((x) => x.id !== 'sp-1')
  );
  assert.equal(afterDeleteRefunded.refundCount, 0);
  assert.equal(afterDeleteRefunded.amount, 419.42);
  assert.equal(afterDeleteRefunded.originalAmount, undefined);
});

test('KPI card drill-down resolves custom categories by role and filters exact month, custom range, and full year', () => {
  const settings: HouseholdSettings = {
    householdName: '测试账本',
    moveInDate: '2026-06-01',
    partnerA: { id: 'A', name: '比卡超' },
    partnerB: { id: 'B', name: '波加曼' },
    accounts: sampleAccounts,
    budgets: baseBudgets,
    statDimensions: [
      { id: 'daily', label: '日常消费', shortLabel: '日常', role: 'daily', colorToken: 'teal' },
      { id: 'fixed', label: '固定支出', shortLabel: '固定', role: 'fixed', colorToken: 'indigo' },
      { id: 'durable', label: '一次性耐用品', shortLabel: '耐用品', role: 'durable', colorToken: 'amber' },
      { id: 'dim_travel', label: '旅行大额', shortLabel: '旅行', role: 'durable', colorToken: 'rose' },
    ],
    customCategories: [
      { id: 'daily', statGroup: 'daily', icon: '🛒', label: '日常消费', shortLabel: '日常消费', subCategories: ['买菜生鲜'] },
      { id: 'fixed', statGroup: 'fixed', icon: '🏠', label: '固定支出', shortLabel: '固定支出', subCategories: ['房租'] },
      { id: 'durable', statGroup: 'durable', icon: '🛋️', label: '一次性耐用品', shortLabel: '耐用品', subCategories: ['家电'] },
      { id: 'cat_travel', statGroup: 'dim_travel', icon: '✈️', label: '旅行大额', shortLabel: '旅行', subCategories: ['机票酒店'] },
    ],
  };

  const list: ExpenseRecord[] = [
    makeExpense({
      id: 'e-nov-daily',
      date: '2026-11-12',
      title: '11月买菜',
      majorCategory: 'daily',
      majorCategoryId: 'daily',
      subCategory: '买菜生鲜',
      amount: 120,
    }),
    makeExpense({
      id: 'e-nov-durable',
      date: '2026-11-15',
      title: '11月扫地机器人',
      majorCategory: 'durable',
      majorCategoryId: 'durable',
      subCategory: '家电',
      amount: 2500,
    }),
    makeExpense({
      id: 'e-dec-fixed',
      date: '2026-12-01',
      title: '12月房租',
      majorCategory: 'fixed',
      majorCategoryId: 'fixed',
      subCategory: '房租',
      amount: 4200,
    }),
    makeExpense({
      id: 'e-dec-travel',
      date: '2026-12-10',
      title: '跨年旅行机票',
      majorCategory: 'daily', // stale fallback role, resolved category is cat_travel -> durable
      majorCategoryId: 'cat_travel',
      subCategory: '机票酒店',
      amount: 1610.5,
    }),
    makeExpense({
      id: 'e-dec-late-durable',
      date: '2026-12-20',
      title: '12月下旬显示器',
      majorCategory: 'durable',
      majorCategoryId: 'durable',
      subCategory: '家电',
      amount: 1800,
    }),
  ];

  const routineIds = getMajorCategoryIdsByRoles(['daily', 'fixed'], settings);
  const dailyIds = getMajorCategoryIdsByRoles(['daily'], settings);
  const durableIds = getMajorCategoryIdsByRoles(['durable'], settings);

  assert.deepEqual(routineIds, ['daily', 'fixed']);
  assert.deepEqual(dailyIds, ['daily']);
  assert.deepEqual(durableIds, ['durable', 'cat_travel']);

  const baseCriteria = (selectedMonth: string, majorIds: string[]): LedgerFilterCriteria => ({
    selectedMonth,
    searchTerms: [],
    majorIds,
    subCategories: [],
    sources: [],
    payers: [],
    channels: [],
    accountIds: [],
    lockStatuses: [],
  });

  // 12月一次性耐用品（含自定义剥离大类 cat_travel）
  const decDurable = filterLedgerExpenses(list, baseCriteria('2026-12', durableIds), settings);
  assert.deepEqual(
    decDurable.map((e) => e.id).sort(),
    ['e-dec-late-durable', 'e-dec-travel']
  );

  // 12月纯日常（不应误包含 cat_travel，即使其旧 majorCategory='daily'）
  const decDaily = filterLedgerExpenses(list, baseCriteria('2026-12', dailyIds), settings);
  assert.deepEqual(decDaily.map((e) => e.id), []);

  // 11月10号到12月15号 一次性耐用品
  const rangeDurable = filterLedgerExpenses(
    list,
    baseCriteria('RANGE:2026-11-10~2026-12-15', durableIds),
    settings
  );
  assert.deepEqual(
    rangeDurable.map((e) => e.id).sort(),
    ['e-dec-travel', 'e-nov-durable']
  );

  // 11月10号到12月15号 日常维持成本（日常 + 固定）
  const rangeRoutine = filterLedgerExpenses(
    list,
    baseCriteria('RANGE:2026-11-10~2026-12-15', routineIds),
    settings
  );
  assert.deepEqual(
    rangeRoutine.map((e) => e.id).sort(),
    ['e-dec-fixed', 'e-nov-daily']
  );

  // 2026全年独立剥离支出（年度图表卡片跳转）
  const yearDurable = filterLedgerExpenses(
    list,
    baseCriteria('RANGE:2026-01-01~2026-12-31', durableIds),
    settings
  );
  assert.deepEqual(
    yearDurable.map((e) => e.id).sort(),
    ['e-dec-late-durable', 'e-dec-travel', 'e-nov-durable']
  );
});

