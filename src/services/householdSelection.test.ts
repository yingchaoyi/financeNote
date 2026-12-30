import test from 'node:test';
import assert from 'node:assert/strict';
import {
  selectPreferredHousehold,
  type HouseholdOption,
} from './householdSelection';

const ownerSharedHousehold: HouseholdOption = {
  householdId: 'uid-owner',
  householdName: '比卡超与波加曼的小窝',
  ownerUid: 'uid-owner',
  ownerEmail: 'yingchaoyimgp@gmail.com',
  partnerEmail: 'selinazh96@gmail.com',
  memberEmails: ['yingchaoyimgp@gmail.com', 'selinazh96@gmail.com'],
  isOwner: false,
};

const partnerEmptyStub: HouseholdOption = {
  householdId: 'uid-partner',
  householdName: '栖居小筑 · 租房共居账本',
  ownerUid: 'uid-partner',
  ownerEmail: 'selinazh96@gmail.com',
  partnerEmail: '',
  memberEmails: ['selinazh96@gmail.com'],
  isOwner: true,
};

test('partner with an auto-created empty own stub automatically lands in invited shared household', () => {
  const chosen = selectPreferredHousehold(
    [partnerEmptyStub, ownerSharedHousehold],
    false,
    null
  );
  assert.equal(chosen?.householdId, 'uid-owner');
  assert.equal(chosen?.isOwner, false);
});

test('partner with accidental entries in unshared personal stub still prefers invited shared household by default', () => {
  const chosen = selectPreferredHousehold(
    [partnerEmptyStub, ownerSharedHousehold],
    true,
    null
  );
  assert.equal(chosen?.householdId, 'uid-owner');
});

test('partner with no own household opens invited shared household directly', () => {
  const chosen = selectPreferredHousehold([ownerSharedHousehold], false, null);
  assert.equal(chosen?.householdId, 'uid-owner');
});

test('owner opens their own household when not invited elsewhere', () => {
  const ownActive: HouseholdOption = {
    ...ownerSharedHousehold,
    isOwner: true,
  };
  const chosen = selectPreferredHousehold([ownActive], true, null);
  assert.equal(chosen?.householdId, 'uid-owner');
  assert.equal(chosen?.isOwner, true);
});

test('explicit user-selected preferredHouseholdId is respected when accessible, otherwise falls back safely', () => {
  const explicitPersonal = selectPreferredHousehold(
    [partnerEmptyStub, ownerSharedHousehold],
    false,
    'uid-partner'
  );
  assert.equal(explicitPersonal?.householdId, 'uid-partner');

  const stalePreferred = selectPreferredHousehold(
    [partnerEmptyStub, ownerSharedHousehold],
    false,
    'uid-deleted'
  );
  assert.equal(stalePreferred?.householdId, 'uid-owner');
});
