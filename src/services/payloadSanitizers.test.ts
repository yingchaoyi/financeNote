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

