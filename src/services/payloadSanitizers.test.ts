import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertValidId,
  sanitizeAccountInput,
  sanitizeCustomCategories,
  sanitizeExpenseInput,
  sanitizeIncomeInput,
  sanitizeMemberEmails,
  sanitizePurchaseSources,
  sanitizeSplitItems,
  sanitizeStatDimensions,
} from './payloadSanitizers';

test('rejects poisoned IDs and oversized or invalid payloads', () => {
  assert.throws(() => assertValidId('a'.repeat(129)), /格式无效/);
  assert.throws(() => assertValidId('../etc/passwd'), /格式无效/);
  assert.equal(assertValidId('exp-2026-11_01'), 'exp-2026-11_01');

  assert.throws(
    () =>
      sanitizeExpenseInput({
        date: '2026-11-17',
        title: '测试',
        majorCategory: 'daily',
        subCategory: '买菜生鲜',
        amount: -10,
        payer: 'A',
      }),
    /必须大于 0/
  );

  assert.throws(
    () =>
      sanitizeExpenseInput({
        date: 'not-a-date',
        title: '测试',
        majorCategory: 'daily',
        subCategory: '买菜生鲜',
        amount: 20,
        payer: 'A',
      }),
    /YYYY-MM-DD/
  );
});

test('clamps strings and bounds memberEmails list to max 2 unique emails', () => {
  const members = sanitizeMemberEmails(
    'Owner@Example.com',
    'Partner@Example.com'
  );
  assert.deepEqual(members, ['owner@example.com', 'partner@example.com']);

  const deduped = sanitizeMemberEmails('Same@Example.com', 'same@example.com');
  assert.deepEqual(deduped, ['same@example.com']);

  const longTitle = '菜'.repeat(200);
  const exp = sanitizeExpenseInput({
    date: '2026-11-17',
    title: longTitle,
    majorCategory: 'daily',
    subCategory: '买菜生鲜',
    amount: 42.556,
    payer: 'A',
    paymentChannel: 'alipay',
  });
  assert.equal(exp.title.length, 120);
  assert.equal(exp.amount, 42.56);

  const acc = sanitizeAccountInput({
    name: '中国银行信用卡',
    accountType: 'credit_card',
    owner: 'A',
    lastFour: '123456',
  });
  assert.equal(acc.lastFour, '3456');

  const inc = sanitizeIncomeInput({
    date: '2026-11-10',
    title: '月薪',
    category: '工资薪金',
    amount: 15000,
    recipient: 'shared',
  });
  assert.equal(inc.recipient, 'shared');
});

test('sanitizes custom categories, purchase sources, and normalizes 无来源 to empty string', () => {
  const cats = sanitizeCustomCategories([
    {
      id: 'cat_travel',
      statGroup: 'daily',
      icon: '✈️',
      label: '旅行游玩',
      shortLabel: '旅行',
      subCategories: ['机票', '机票', '酒店', ''],
    },
    {
      id: '../bad-id',
      statGroup: 'daily',
      icon: '🏷️',
      label: '非法ID',
      subCategories: ['其他'],
    },
  ]);
  assert.equal(cats.length, 1);
  assert.deepEqual(cats[0].subCategories, ['机票', '酒店']);

  const sources = sanitizePurchaseSources([
    '小红书',
    '无来源',
    '京东',
    '小红书',
    '   ',
    '抖音',
  ]);
  assert.deepEqual(sources, ['小红书', '京东', '抖音']);

  const expCleared = sanitizeExpenseInput({
    date: '2026-11-17',
    title: '显示器',
    majorCategory: 'durable',
    majorCategoryId: 'durable',
    majorCategoryLabel: '耐用品/一次性',
    subCategory: '小家电',
    amount: 2699.1,
    payer: 'A',
    purchaseSource: '无来源',
  });
  assert.equal(expCleared.purchaseSource, '');

  const expWithPlatform = sanitizeExpenseInput({
    date: '2026-11-17',
    title: '显示器',
    majorCategory: 'durable',
    subCategory: '小家电',
    amount: 2699.1,
    payer: 'A',
    purchaseSource: '  京东  ',
  });
  assert.equal(expWithPlatform.purchaseSource, '京东');
});

test('sanitizes merged orders and splitItems with rounding, 0-yuan gifts, and 无来源 normalization', () => {
  const cleanedSplits = sanitizeSplitItems([
    {
      id: 'item_1',
      title: '  韩国不粘锅  ',
      majorCategory: 'durable',
      majorCategoryId: 'durable',
      majorCategoryLabel: '耐用品/一次性',
      subCategory: '厨房设备',
      amount: 298.456,
      purchaseSource: '无来源',
      notes: '  主锅 ',
    },
    {
      id: '../invalid-id',
      title: '自动生成安全ID项',
      majorCategory: 'daily',
      subCategory: '日用百货',
      amount: 50,
    },
    {
      id: 'item_empty_title',
      title: '   ',
      majorCategory: 'daily',
      subCategory: '日用百货',
      amount: 30,
    },
    {
      id: 'item_gift',
      title: '香葱 约20g',
      majorCategory: 'daily',
      subCategory: '买菜生鲜',
      amount: 0,
    },
    {
      id: 'item_negative',
      title: '非法负数项',
      majorCategory: 'daily',
      subCategory: '日用百货',
      amount: -5,
    },
  ]);

  assert.equal(cleanedSplits.length, 3);
  assert.equal(cleanedSplits[0].title, '韩国不粘锅');
  assert.equal(cleanedSplits[0].amount, 298.46);
  assert.equal(cleanedSplits[0].purchaseSource, '');
  assert.equal(cleanedSplits[0].notes, '主锅');
  assert.ok(cleanedSplits[1].id.startsWith('sp-'));
  assert.equal(cleanedSplits[1].title, '自动生成安全ID项');
  assert.equal(cleanedSplits[2].title, '香葱 约20g');
  assert.equal(cleanedSplits[2].amount, 0);

  const mergedExp = sanitizeExpenseInput({
    date: '2026-11-13',
    title: '王伟东 网上消费',
    majorCategory: 'durable',
    subCategory: '',
    amount: 589.4,
    payer: 'shared',
    paymentChannel: 'alipay',
    isMerged: true,
    splitItems: cleanedSplits,
  });

  assert.equal(mergedExp.isMerged, true);
  assert.equal(mergedExp.subCategory, '合单汇总');
  assert.equal(mergedExp.splitItems?.length, 3);
  assert.equal(mergedExp.splitItems?.[2].amount, 0);

  // Non-split standalone expense and income still strictly forbid 0 amount
  assert.throws(() =>
    sanitizeExpenseInput({
      date: '2026-12-08',
      title: '独立零元消费不允许',
      majorCategory: 'daily',
      subCategory: '买菜生鲜',
      amount: 0,
      payer: 'shared',
    })
  );
  assert.throws(() =>
    sanitizeIncomeInput({
      date: '2026-12-08',
      title: '零元收入不允许',
      category: '其他收入',
      amount: 0,
      recipient: 'A',
    })
  );
});

test('sanitizes custom statDimensions and preserves custom dimension IDs on categories', () => {
  const dims = sanitizeStatDimensions([
    {
      id: 'daily',
      label: '归入日常消费（计入月度生活预算）',
      shortLabel: '归入日常消费',
      role: 'daily',
      colorToken: 'teal',
    },
    {
      id: 'dim_pet',
      label: '归入宠物专项（独立剥离）',
      shortLabel: '归入宠物专项',
      role: 'durable',
      colorToken: 'rose',
    },
    {
      id: '../invalid-dim',
      label: '非法ID维度',
      shortLabel: '非法',
      role: 'daily',
      colorToken: 'teal',
    },
  ]);

  assert.equal(dims.length, 2);
  assert.equal(dims[1].id, 'dim_pet');
  assert.equal(dims[1].role, 'durable');
  assert.equal(dims[1].colorToken, 'rose');

  const catsWithValidCustomDim = sanitizeCustomCategories(
    [
      {
        id: 'cat_pets',
        statGroup: 'dim_pet',
        icon: '🐾',
        label: '宠物养育',
        shortLabel: '宠物养育',
        subCategories: ['猫粮', '体检'],
      },
      {
        id: 'cat_orphan',
        statGroup: 'deleted_dim_id',
        icon: '🏷️',
        label: '已删维度兜底',
        shortLabel: '兜底',
        subCategories: ['其他'],
      },
    ],
    undefined,
    dims
  );

  assert.equal(catsWithValidCustomDim[0].statGroup, 'dim_pet');
  // Category referencing deleted dimension falls back to first surviving dimension
  assert.equal(catsWithValidCustomDim[1].statGroup, 'daily');
});

test('sanitizeSplitItems and sanitizeExpenseInput preserve refund metadata and allow zero net amount only for refunded merged orders', () => {
  const splits = sanitizeSplitItems([
    {
      id: 'sp-refund-1',
      title: '薄雾玫瑰 70G',
      majorCategory: 'daily',
      subCategory: '内外衣裤',
      amount: 142.37,
      isRefunded: true,
      refundAmount: 159.03,
    },
    {
      id: 'sp-kept-2',
      title: '香草奶油 70f',
      majorCategory: 'daily',
      subCategory: '内外衣裤',
      amount: 142.37,
      isRefunded: false,
      refundAmount: 99,
    },
  ]);

  assert.equal(splits.length, 2);
  assert.equal(splits[0].isRefunded, true);
  assert.equal(splits[0].refundAmount, 159.03);
  assert.equal('isRefunded' in splits[1], false);
  assert.equal('refundAmount' in splits[1], false);

  const refundedMerged = sanitizeExpenseInput({
    date: '2026-12-08',
    title: '奶糖派 内衣 3件',
    majorCategory: 'daily',
    subCategory: '合单汇总',
    amount: 0,
    originalAmount: 419.42,
    payer: 'shared',
    isMerged: true,
    splitItems: splits,
  });

  assert.equal(refundedMerged.amount, 0);
  assert.equal(refundedMerged.originalAmount, 419.42);
  assert.equal(refundedMerged.splitItems[0].isRefunded, true);
  assert.equal(refundedMerged.splitItems[0].refundAmount, 159.03);

  // Regular non-merged expense with 0 amount must still be rejected
  assert.throws(
    () =>
      sanitizeExpenseInput({
        date: '2026-12-08',
        title: '普通0元消费',
        majorCategory: 'daily',
        subCategory: '买菜生鲜',
        amount: 0,
        payer: 'A',
        isMerged: false,
      }),
    /必须大于 0/
  );
});



