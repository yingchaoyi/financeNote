import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertValidId,
  sanitizeAccountInput,
  sanitizeExpenseInput,
  sanitizeIncomeInput,
  sanitizeMemberEmails,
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
