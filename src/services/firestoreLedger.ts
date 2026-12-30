import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { OperationType, db, handleFirestoreError } from '../firebase';
import type {
  ExpenseRecord,
  HouseholdSettings,
  IncomeRecord,
  PartnerId,
  PaymentAccount,
} from '../types/ledger';
import {
  DEFAULT_CUSTOM_CATEGORIES,
  DEFAULT_PURCHASE_SOURCES,
  DEFAULT_STAT_DIMENSIONS,
  canDeleteRecord,
  canUnilateralUnlock,
  formatAccountDisplay,
  isDualLocked,
} from '../utils/finance';
import {
  assertValidId,
  clampString,
  sanitizeAccountInput,
  sanitizeActor,
  sanitizeBudgets,
  sanitizeCustomCategories,
  sanitizeDateStr,
  sanitizeExpenseInput,
  sanitizeIncomeInput,
  sanitizeMemberEmails,
  sanitizePurchaseSources,
  sanitizeSplitItems,
  sanitizeStatDimensions,
} from './payloadSanitizers';

import {
  selectPreferredHousehold,
  type HouseholdOption,
} from './householdSelection';

export type { HouseholdOption };

export interface HouseholdContext {
  householdId: string;
  ownerUid: string;
  ownerEmail: string;
  memberEmails: string[];
  isOwner: boolean;
  availableHouseholds: HouseholdOption[];
}

function makeDocId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function toIsoString(val: unknown): string {
  if (val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  if (typeof val === 'string' && val) return val;
  return new Date().toISOString();
}

export function createDefaultSettings(moveInDate?: string): HouseholdSettings {
  return {
    householdName: '栖居小筑 · 租房共居账本',
    moveInDate: moveInDate || new Date().toISOString().slice(0, 10),
    partnerEmail: '',
    partnerA: { id: 'A', name: '林屿 (我)', pin: '' },
    partnerB: { id: 'B', name: '苏禾 (爱人)', pin: '' },
    accounts: [],
    budgets: {
      dailyBudget: 3200,
      fixedBudget: 5000,
      durableAnnualBudget: 25000,
      monthlyOverrides: {},
    },
    statDimensions: DEFAULT_STAT_DIMENSIONS.map((d) => ({ ...d })),
    customCategories: DEFAULT_CUSTOM_CATEGORIES.map((c) => ({
      ...c,
      subCategories: [...c.subCategories],
    })),
    purchaseSources: [...DEFAULT_PURCHASE_SOURCES],
  };
}

function mapDocToSettings(
  data: Record<string, unknown>,
  accounts: PaymentAccount[]
): HouseholdSettings {
  const fallback = createDefaultSettings();
  return {
    householdName:
      typeof data.householdName === 'string' && data.householdName
        ? data.householdName
        : fallback.householdName,
    moveInDate:
      typeof data.moveInDate === 'string' && data.moveInDate
        ? data.moveInDate
        : fallback.moveInDate,
    partnerEmail: typeof data.partnerEmail === 'string' ? data.partnerEmail : '',
    partnerA: {
      id: 'A',
      name:
        typeof data.partnerAName === 'string' && data.partnerAName
          ? data.partnerAName
          : fallback.partnerA.name,
      pin: typeof data.partnerAPin === 'string' ? data.partnerAPin : '',
    },
    partnerB: {
      id: 'B',
      name:
        typeof data.partnerBName === 'string' && data.partnerBName
          ? data.partnerBName
          : fallback.partnerB.name,
      pin: typeof data.partnerBPin === 'string' ? data.partnerBPin : '',
    },
    accounts,
    budgets: {
      dailyBudget:
        typeof data.dailyBudget === 'number'
          ? data.dailyBudget
          : fallback.budgets.dailyBudget,
      fixedBudget:
        typeof data.fixedBudget === 'number'
          ? data.fixedBudget
          : fallback.budgets.fixedBudget,
      durableAnnualBudget:
        typeof data.durableAnnualBudget === 'number'
          ? data.durableAnnualBudget
          : fallback.budgets.durableAnnualBudget,
      monthlyOverrides:
        data.monthlyOverrides && typeof data.monthlyOverrides === 'object'
          ? (data.monthlyOverrides as HouseholdSettings['budgets']['monthlyOverrides'])
          : {},
    },
    statDimensions: sanitizeStatDimensions(
      data.statDimensions,
      fallback.statDimensions
    ),
    customCategories: sanitizeCustomCategories(
      data.customCategories,
      fallback.customCategories,
      sanitizeStatDimensions(data.statDimensions, fallback.statDimensions)
    ),
    purchaseSources: sanitizePurchaseSources(
      data.purchaseSources,
      fallback.purchaseSources
    ),
  };
}

function mapDocToHouseholdOption(
  id: string,
  data: Record<string, unknown>,
  uid: string,
  fallbackEmail: string
): HouseholdOption {
  const memberEmails = Array.isArray(data.memberEmails)
    ? (data.memberEmails as unknown[])
        .map((e) => String(e || '').trim().toLowerCase())
        .filter(Boolean)
    : [fallbackEmail];
  const ownerUid = String(data.ownerUid || id);
  const partnerEmail =
    typeof data.partnerEmail === 'string'
      ? data.partnerEmail.trim().toLowerCase()
      : '';
  const householdName =
    typeof data.householdName === 'string' && data.householdName.trim()
      ? data.householdName.trim()
      : '双人共居账本';
  return {
    householdId: id,
    householdName,
    ownerUid,
    ownerEmail: memberEmails[0] || fallbackEmail,
    partnerEmail,
    memberEmails: memberEmails.length > 0 ? memberEmails : [fallbackEmail],
    isOwner: ownerUid === uid,
  };
}

/**
 * Resolves the user's cloud household (checking BOTH invited shared households and their own UID household),
 * prioritizing an invited shared ledger over an empty personal stub, and creating a fresh household only on first login.
 */
export async function resolveOrCreateHousehold(
  user: User,
  preferredHouseholdId?: string | null
): Promise<HouseholdContext> {
  const uid = assertValidId(user.uid, 'user.uid');
  const userEmail = clampString(user.email || '', 120).toLowerCase();
  if (!userEmail) {
    throw new Error('当前 Google 账号未返回有效邮箱，无法初始化云端账本。');
  }

  const ownRef = doc(db, 'households', uid);
  const optionMap = new Map<string, HouseholdOption>();

  // 1. Fetch own household doc + all households where this email is listed in memberEmails or partnerEmail
  let ownSnap;
  try {
    ownSnap = await getDoc(ownRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `households/${uid}`);
  }
  if (ownSnap.exists()) {
    optionMap.set(
      ownSnap.id,
      mapDocToHouseholdOption(ownSnap.id, ownSnap.data(), uid, userEmail)
    );
  }

  try {
    const invitedByMembersSnap = await getDocs(
      query(
        collection(db, 'households'),
        where('memberEmails', 'array-contains', userEmail)
      )
    );
    for (const d of invitedByMembersSnap.docs) {
      if (!optionMap.has(d.id)) {
        optionMap.set(
          d.id,
          mapDocToHouseholdOption(d.id, d.data(), uid, userEmail)
        );
      }
    }
  } catch (err) {
    // Only fail hard if we didn't even find an own household; otherwise log and continue to partnerEmail query
    if (optionMap.size === 0) {
      handleFirestoreError(err, OperationType.LIST, 'households');
    } else {
      console.warn('memberEmails household lookup failed:', err);
    }
  }

  try {
    const invitedByPartnerSnap = await getDocs(
      query(
        collection(db, 'households'),
        where('partnerEmail', '==', userEmail)
      )
    );
    for (const d of invitedByPartnerSnap.docs) {
      if (!optionMap.has(d.id)) {
        optionMap.set(
          d.id,
          mapDocToHouseholdOption(d.id, d.data(), uid, userEmail)
        );
      }
    }
  } catch (err) {
    console.warn('partnerEmail household lookup failed:', err);
  }

  const availableHouseholds = Array.from(optionMap.values()).sort((a, b) => {
    if (a.isOwner !== b.isOwner) return a.isOwner ? 1 : -1;
    return a.householdName.localeCompare(b.householdName, 'zh-CN');
  });

  if (availableHouseholds.length > 0) {
    const hasOwn = availableHouseholds.some((o) => o.isOwner);
    const hasInvited = availableHouseholds.some((o) => !o.isOwner);
    let ownHasExpenses = true;
    if (hasOwn && hasInvited && !preferredHouseholdId) {
      try {
        const probe = await getDocs(
          query(collection(db, 'households', uid, 'expenses'), limit(1))
        );
        ownHasExpenses = !probe.empty;
      } catch {
        ownHasExpenses = false;
      }
    }

    const chosen = selectPreferredHousehold(
      availableHouseholds,
      ownHasExpenses,
      preferredHouseholdId
    );
    if (chosen) {
      return {
        householdId: chosen.householdId,
        ownerUid: chosen.ownerUid,
        ownerEmail: chosen.ownerEmail,
        memberEmails: chosen.memberEmails,
        isOwner: chosen.isOwner,
        availableHouseholds,
      };
    }
  }

  // 2. Otherwise initialize a fresh empty household for this user
  const defaults = createDefaultSettings();
  const memberEmails = sanitizeMemberEmails(userEmail);
  try {
    await setDoc(ownRef, {
      ownerUid: uid,
      partnerEmail: '',
      memberEmails,
      householdName: defaults.householdName,
      moveInDate: defaults.moveInDate,
      partnerAName: defaults.partnerA.name,
      partnerAPin: '',
      partnerBName: defaults.partnerB.name,
      partnerBPin: '',
      dailyBudget: defaults.budgets.dailyBudget,
      fixedBudget: defaults.budgets.fixedBudget,
      durableAnnualBudget: defaults.budgets.durableAnnualBudget,
      monthlyOverrides: {},
      statDimensions: defaults.statDimensions,
      customCategories: defaults.customCategories,
      purchaseSources: defaults.purchaseSources,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `households/${uid}`);
  }

  const createdOption: HouseholdOption = {
    householdId: uid,
    householdName: defaults.householdName,
    ownerUid: uid,
    ownerEmail: userEmail,
    partnerEmail: '',
    memberEmails,
    isOwner: true,
  };

  return {
    householdId: uid,
    ownerUid: uid,
    ownerEmail: userEmail,
    memberEmails,
    isOwner: true,
    availableHouseholds: [createdOption],
  };
}

export function subscribeHouseholdData(
  ctx: HouseholdContext,
  _userEmail: string,
  callbacks: {
    onSettings: (settings: HouseholdSettings, memberEmails: string[]) => void;
    onAccounts: (accounts: PaymentAccount[]) => void;
    onExpenses: (expenses: ExpenseRecord[]) => void;
    onIncomes: (incomes: IncomeRecord[]) => void;
    onError: (err: Error) => void;
  }
): Unsubscribe {
  const { householdId } = ctx;

  // Subcollection access is enforced by the parent household Master Gate rule (isParentMember),
  // so both owner and invited partner read the complete household collections without missing records due to stale memberEmails.
  const buildScopedQuery = (subName: 'accounts' | 'expenses' | 'incomes') =>
    collection(db, 'households', householdId, subName);

  let latestRawSettings: Record<string, unknown> = {};
  let latestAccounts: PaymentAccount[] = [];

  const emitSettings = () => {
    const mapped = mapDocToSettings(latestRawSettings, latestAccounts);
    const members = Array.isArray(latestRawSettings.memberEmails)
      ? (latestRawSettings.memberEmails as string[])
      : ctx.memberEmails;
    callbacks.onSettings(mapped, members);
  };

  const unsubHousehold = onSnapshot(
    doc(db, 'households', householdId),
    (snap) => {
      if (snap.exists()) {
        latestRawSettings = snap.data();
        emitSettings();
      }
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, `households/${householdId}`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  const unsubAccounts = onSnapshot(
    buildScopedQuery('accounts'),
    (snap) => {
      latestAccounts = snap.docs
        .map((d) => {
          const raw = d.data();
          return {
            id: d.id,
            name: String(raw.name || ''),
            accountType: (raw.accountType || 'other') as PaymentAccount['accountType'],
            owner: (raw.owner || 'A') as PaymentAccount['owner'],
            lastFour: raw.lastFour ? String(raw.lastFour) : undefined,
            notes: raw.notes ? String(raw.notes) : undefined,
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
      callbacks.onAccounts(latestAccounts);
      emitSettings();
    },
    (err) => {
      try {
        handleFirestoreError(
          err,
          OperationType.LIST,
          `households/${householdId}/accounts`
        );
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  const unsubExpenses = onSnapshot(
    buildScopedQuery('expenses'),
    (snap) => {
      const list: ExpenseRecord[] = snap.docs
        .map((d) => {
          const raw = d.data();
          return {
            id: d.id,
            date: String(raw.date || ''),
            title: String(raw.title || ''),
            majorCategory: (raw.majorCategory || 'daily') as ExpenseRecord['majorCategory'],
            majorCategoryId: raw.majorCategoryId
              ? String(raw.majorCategoryId)
              : undefined,
            majorCategoryLabel: raw.majorCategoryLabel
              ? String(raw.majorCategoryLabel)
              : undefined,
            subCategory: String(raw.subCategory || ''),
            amount: Number(raw.amount) || 0,
            originalAmount:
              typeof raw.originalAmount === 'number' &&
              Number.isFinite(raw.originalAmount) &&
              raw.originalAmount > 0
                ? raw.originalAmount
                : undefined,
            payer: (raw.payer || 'A') as ExpenseRecord['payer'],
            paymentChannel: (raw.paymentChannel || 'wechat') as ExpenseRecord['paymentChannel'],
            accountId: raw.accountId ? String(raw.accountId) : undefined,
            accountLabelSnapshot: raw.accountLabelSnapshot
              ? String(raw.accountLabelSnapshot)
              : undefined,
            purchaseSource: raw.purchaseSource ? String(raw.purchaseSource) : '',
            notes: raw.notes ? String(raw.notes) : '',
            isMerged: Boolean(raw.isMerged),
            splitItems: sanitizeSplitItems(raw.splitItems),
            lockByA: Boolean(raw.lockByA),
            lockByB: Boolean(raw.lockByB),
            lockedAtA: raw.lockedAtA ? String(raw.lockedAtA) : null,
            lockedAtB: raw.lockedAtB ? String(raw.lockedAtB) : null,
            createdBy: (raw.createdBy === 'B' ? 'B' : 'A') as PartnerId,
            createdAt: toIsoString(raw.createdAt),
            updatedAt: toIsoString(raw.updatedAt),
          };
        })
        .sort(
          (a, b) =>
            b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
        );
      callbacks.onExpenses(list);
    },
    (err) => {
      try {
        handleFirestoreError(
          err,
          OperationType.LIST,
          `households/${householdId}/expenses`
        );
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  const unsubIncomes = onSnapshot(
    buildScopedQuery('incomes'),
    (snap) => {
      const list: IncomeRecord[] = snap.docs
        .map((d) => {
          const raw = d.data();
          return {
            id: d.id,
            date: String(raw.date || ''),
            title: String(raw.title || ''),
            category: String(raw.category || ''),
            amount: Number(raw.amount) || 0,
            recipient: (raw.recipient || 'A') as IncomeRecord['recipient'],
            notes: raw.notes ? String(raw.notes) : '',
            lockByA: Boolean(raw.lockByA),
            lockByB: Boolean(raw.lockByB),
            createdBy: (raw.createdBy === 'B' ? 'B' : 'A') as PartnerId,
            createdAt: toIsoString(raw.createdAt),
          };
        })
        .sort(
          (a, b) =>
            b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
        );
      callbacks.onIncomes(list);
    },
    (err) => {
      try {
        handleFirestoreError(
          err,
          OperationType.LIST,
          `households/${householdId}/incomes`
        );
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  return () => {
    unsubHousehold();
    unsubAccounts();
    unsubExpenses();
    unsubIncomes();
  };
}

export const firestoreLedgerService = {
  async createExpense(
    ctx: HouseholdContext,
    settings: HouseholdSettings,
    payload: Omit<
      ExpenseRecord,
      'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'lockedAtA' | 'lockedAtB'
    > & { actor: PartnerId }
  ): Promise<ExpenseRecord> {
    const id = makeDocId('exp');
    const actor = sanitizeActor(payload.actor);
    const nowIso = new Date().toISOString();

    const matchedAccount = payload.accountId
      ? settings.accounts.find((a) => a.id === payload.accountId)
      : undefined;
    const accountLabelSnapshot = matchedAccount
      ? formatAccountDisplay(matchedAccount, settings)
      : payload.accountLabelSnapshot || '';

    const clean = sanitizeExpenseInput({
      ...payload,
      accountId: matchedAccount ? matchedAccount.id : payload.accountId || '',
      accountLabelSnapshot,
      lockedAtA: payload.lockByA ? nowIso : '',
      lockedAtB: payload.lockByB ? nowIso : '',
    });

    const path = `households/${ctx.householdId}/expenses/${id}`;
    try {
      await setDoc(doc(db, 'households', ctx.householdId, 'expenses', id), {
        ownerUid: ctx.ownerUid,
        memberEmails: ctx.memberEmails,
        ...clean,
        createdBy: actor,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }

    return {
      id,
      ...clean,
      accountId: clean.accountId || undefined,
      accountLabelSnapshot: clean.accountLabelSnapshot || undefined,
      lockedAtA: clean.lockedAtA || null,
      lockedAtB: clean.lockedAtB || null,
      createdBy: actor,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  },

  async updateExpense(
    ctx: HouseholdContext,
    settings: HouseholdSettings,
    existing: ExpenseRecord,
    payload: Partial<ExpenseRecord>
  ): Promise<void> {
    if (existing.lockByA || existing.lockByB) {
      throw new Error(
        isDualLocked(existing)
          ? '该记录已由双方确认上锁，禁止直接修改。请先双方协同解锁。'
          : '该记录处于锁定保护状态，请先解锁后再编辑。'
      );
    }

    const hasAccountIdUpdate = 'accountId' in payload;
    const nextAccountId = hasAccountIdUpdate
      ? payload.accountId || ''
      : existing.accountId || '';
    const matchedAccount = nextAccountId
      ? settings.accounts.find((a) => a.id === nextAccountId)
      : undefined;
    const nextSnapshot = hasAccountIdUpdate
      ? matchedAccount
        ? formatAccountDisplay(matchedAccount, settings)
        : ''
      : existing.accountLabelSnapshot || '';

    const clean = sanitizeExpenseInput({
      date: payload.date ?? existing.date,
      title: payload.title ?? existing.title,
      majorCategory: payload.majorCategory ?? existing.majorCategory,
      majorCategoryId: payload.majorCategoryId ?? existing.majorCategoryId,
      majorCategoryLabel: payload.majorCategoryLabel ?? existing.majorCategoryLabel,
      subCategory: payload.subCategory ?? existing.subCategory,
      amount: payload.amount ?? existing.amount,
      originalAmount:
        'originalAmount' in payload
          ? payload.originalAmount
          : existing.originalAmount,
      payer: payload.payer ?? existing.payer,
      paymentChannel: payload.paymentChannel ?? existing.paymentChannel ?? 'wechat',
      accountId: nextAccountId,
      accountLabelSnapshot: nextSnapshot,
      purchaseSource:
        payload.purchaseSource !== undefined
          ? payload.purchaseSource
          : existing.purchaseSource || '',
      notes: payload.notes !== undefined ? payload.notes : existing.notes || '',
      isMerged:
        payload.isMerged !== undefined ? payload.isMerged : Boolean(existing.isMerged),
      splitItems:
        payload.splitItems !== undefined
          ? payload.splitItems
          : existing.splitItems || [],
      lockByA: existing.lockByA,
      lockByB: existing.lockByB,
      lockedAtA: existing.lockedAtA || '',
      lockedAtB: existing.lockedAtB || '',
    });

    const updatePayload: Record<string, unknown> = {
      date: clean.date,
      title: clean.title,
      majorCategory: clean.majorCategory,
      majorCategoryId: clean.majorCategoryId,
      majorCategoryLabel: clean.majorCategoryLabel,
      subCategory: clean.subCategory,
      amount: clean.amount,
      payer: clean.payer,
      paymentChannel: clean.paymentChannel,
      accountId: clean.accountId,
      accountLabelSnapshot: clean.accountLabelSnapshot,
      purchaseSource: clean.purchaseSource,
      notes: clean.notes,
      isMerged: clean.isMerged,
      splitItems: clean.splitItems,
      updatedAt: serverTimestamp(),
    };
    if (clean.originalAmount !== undefined) {
      updatePayload.originalAmount = clean.originalAmount;
    } else if (existing.originalAmount !== undefined) {
      updatePayload.originalAmount = deleteField();
    }

    const path = `households/${ctx.householdId}/expenses/${existing.id}`;
    try {
      await updateDoc(
        doc(db, 'households', ctx.householdId, 'expenses', existing.id),
        updatePayload
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  },

  async deleteExpense(
    ctx: HouseholdContext,
    existing: ExpenseRecord,
    actor: PartnerId
  ): Promise<void> {
    const check = canDeleteRecord(existing, actor);
    if (!check.allowed) {
      throw new Error(check.reason || '锁定保护中，禁止删除。');
    }
    const path = `households/${ctx.householdId}/expenses/${existing.id}`;
    try {
      await deleteDoc(doc(db, 'households', ctx.householdId, 'expenses', existing.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  },

  async mergeExpensesIntoOne(
    ctx: HouseholdContext,
    settings: HouseholdSettings,
    sourceExpenses: ExpenseRecord[],
    payload: {
      date: string;
      title: string;
      amount: number;
      payer: ExpenseRecord['payer'];
      paymentChannel: ExpenseRecord['paymentChannel'];
      accountId?: string;
      purchaseSource?: string;
      notes?: string;
      splitItems: NonNullable<ExpenseRecord['splitItems']>;
      lockOnCreate: boolean;
      actor: PartnerId;
    }
  ): Promise<ExpenseRecord> {
    if (sourceExpenses.length < 2) {
      throw new Error('请至少勾选 2 笔支出记录后再合并为合单。');
    }
    const actor = sanitizeActor(payload.actor);
    for (const src of sourceExpenses) {
      const check = canDeleteRecord(src, actor);
      if (!check.allowed) {
        throw new Error(
          `「${src.title}」处于锁定状态，请先解锁后再参与合并。`
        );
      }
    }

    const id = makeDocId('exp');
    const nowIso = new Date().toISOString();
    const matchedAccount = payload.accountId
      ? settings.accounts.find((a) => a.id === payload.accountId)
      : undefined;
    const accountLabelSnapshot = matchedAccount
      ? formatAccountDisplay(matchedAccount, settings)
      : '';

    const firstSplit = payload.splitItems[0];
    const clean = sanitizeExpenseInput({
      date: payload.date,
      title: payload.title,
      majorCategory: firstSplit?.majorCategory || 'daily',
      majorCategoryId: firstSplit?.majorCategoryId || firstSplit?.majorCategory || 'daily',
      majorCategoryLabel: firstSplit?.majorCategoryLabel || '日常消费',
      subCategory: '合单汇总',
      amount: payload.amount,
      payer: payload.payer,
      paymentChannel: payload.paymentChannel || 'wechat',
      accountId: payload.accountId || '',
      accountLabelSnapshot,
      purchaseSource: payload.purchaseSource || '',
      notes: payload.notes || '',
      isMerged: true,
      splitItems: payload.splitItems,
      lockByA: payload.lockOnCreate && actor === 'A',
      lockByB: payload.lockOnCreate && actor === 'B',
      lockedAtA: payload.lockOnCreate && actor === 'A' ? nowIso : '',
      lockedAtB: payload.lockOnCreate && actor === 'B' ? nowIso : '',
    });

    if (clean.splitItems.length === 0) {
      throw new Error('合单至少需要包含 1 笔子明细。');
    }

    const batch = writeBatch(db);
    const newRef = doc(db, 'households', ctx.householdId, 'expenses', id);
    batch.set(newRef, {
      ownerUid: ctx.ownerUid,
      memberEmails: ctx.memberEmails,
      ...clean,
      createdBy: actor,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const src of sourceExpenses) {
      assertValidId(src.id, 'sourceExpense.id');
      batch.delete(doc(db, 'households', ctx.householdId, 'expenses', src.id));
    }

    const path = `households/${ctx.householdId}/expenses/${id}`;
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }

    return {
      id,
      ...clean,
      accountId: clean.accountId || undefined,
      accountLabelSnapshot: clean.accountLabelSnapshot || undefined,
      lockedAtA: clean.lockedAtA || null,
      lockedAtB: clean.lockedAtB || null,
      createdBy: actor,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  },

  async toggleExpenseLock(
    ctx: HouseholdContext,
    existing: ExpenseRecord,
    actor: PartnerId,
    action: 'lock' | 'unlock'
  ): Promise<{ lockByA: boolean; lockByB: boolean }> {
    const nowIso = new Date().toISOString();
    let nextLockA = existing.lockByA;
    let nextLockB = existing.lockByB;
    let nextAtA = existing.lockedAtA || '';
    let nextAtB = existing.lockedAtB || '';

    if (action === 'unlock') {
      const check = canUnilateralUnlock(existing, actor);
      if (!check.allowed) {
        const err = new Error(check.reason || '无法单方解锁') as Error & {
          requiresDualUnlock?: boolean;
        };
        err.requiresDualUnlock = check.requiresDualUnlock;
        throw err;
      }
      if (actor === 'A') {
        nextLockA = false;
        nextAtA = '';
      } else {
        nextLockB = false;
        nextAtB = '';
      }
    } else {
      if (actor === 'A') {
        nextLockA = true;
        nextAtA = nowIso;
      } else {
        nextLockB = true;
        nextAtB = nowIso;
      }
    }

    const path = `households/${ctx.householdId}/expenses/${existing.id}`;
    try {
      await updateDoc(doc(db, 'households', ctx.householdId, 'expenses', existing.id), {
        lockByA: nextLockA,
        lockByB: nextLockB,
        lockedAtA: nextAtA,
        lockedAtB: nextAtB,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }

    return { lockByA: nextLockA, lockByB: nextLockB };
  },

  async dualUnlockExpense(
    ctx: HouseholdContext,
    settings: HouseholdSettings,
    expenseId: string,
    payload: { confirmA: boolean; confirmB: boolean; pinA?: string; pinB?: string }
  ): Promise<void> {
    if (!payload.confirmA || !payload.confirmB) {
      throw new Error('必须双方同时确认后才能解除双人锁定。');
    }
    const reqPinA = settings.partnerA.pin?.trim();
    const reqPinB = settings.partnerB.pin?.trim();
    if (reqPinA && payload.pinA !== reqPinA) {
      throw new Error(`${settings.partnerA.name} 的解锁口令不正确。`);
    }
    if (reqPinB && payload.pinB !== reqPinB) {
      throw new Error(`${settings.partnerB.name} 的解锁口令不正确。`);
    }

    const path = `households/${ctx.householdId}/expenses/${expenseId}`;
    try {
      await updateDoc(doc(db, 'households', ctx.householdId, 'expenses', expenseId), {
        lockByA: false,
        lockByB: false,
        lockedAtA: '',
        lockedAtB: '',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  },

  async bulkLockExpenses(
    ctx: HouseholdContext,
    expenses: ExpenseRecord[],
    actor: PartnerId,
    ids: string[]
  ): Promise<number> {
    const idSet = new Set(ids);
    const targets = expenses.filter((e) => idSet.has(e.id));
    if (targets.length === 0) return 0;

    const nowIso = new Date().toISOString();
    const chunkSize = 400;
    for (let i = 0; i < targets.length; i += chunkSize) {
      const chunk = targets.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const exp of chunk) {
        const ref = doc(db, 'households', ctx.householdId, 'expenses', exp.id);
        if (actor === 'A') {
          batch.update(ref, {
            lockByA: true,
            lockedAtA: exp.lockedAtA || nowIso,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.update(ref, {
            lockByB: true,
            lockedAtB: exp.lockedAtB || nowIso,
            updatedAt: serverTimestamp(),
          });
        }
      }
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.UPDATE,
          `households/${ctx.householdId}/expenses`
        );
      }
    }
    return targets.length;
  },

  async createIncome(
    ctx: HouseholdContext,
    payload: Omit<IncomeRecord, 'id' | 'createdAt' | 'createdBy'> & {
      actor: PartnerId;
    }
  ): Promise<void> {
    const id = makeDocId('inc');
    const actor = sanitizeActor(payload.actor);
    const clean = sanitizeIncomeInput(payload);
    const path = `households/${ctx.householdId}/incomes/${id}`;
    try {
      await setDoc(doc(db, 'households', ctx.householdId, 'incomes', id), {
        ownerUid: ctx.ownerUid,
        memberEmails: ctx.memberEmails,
        ...clean,
        createdBy: actor,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  },

  async deleteIncome(
    ctx: HouseholdContext,
    existing: IncomeRecord,
    actor: PartnerId
  ): Promise<void> {
    const check = canDeleteRecord(existing, actor);
    if (!check.allowed) {
      throw new Error(check.reason || '锁定保护中，禁止删除。');
    }
    const path = `households/${ctx.householdId}/incomes/${existing.id}`;
    try {
      await deleteDoc(doc(db, 'households', ctx.householdId, 'incomes', existing.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  },

  async toggleIncomeLock(
    ctx: HouseholdContext,
    existing: IncomeRecord,
    actor: PartnerId,
    action: 'lock' | 'unlock'
  ): Promise<void> {
    let nextA = existing.lockByA;
    let nextB = existing.lockByB;
    if (action === 'unlock') {
      const check = canUnilateralUnlock(existing, actor);
      if (!check.allowed) {
        const err = new Error(check.reason || '无法单方解锁') as Error & {
          requiresDualUnlock?: boolean;
        };
        err.requiresDualUnlock = check.requiresDualUnlock;
        throw err;
      }
      if (actor === 'A') nextA = false;
      else nextB = false;
    } else {
      if (actor === 'A') nextA = true;
      else nextB = true;
    }

    const path = `households/${ctx.householdId}/incomes/${existing.id}`;
    try {
      await updateDoc(doc(db, 'households', ctx.householdId, 'incomes', existing.id), {
        lockByA: nextA,
        lockByB: nextB,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  },

  async dualUnlockIncome(
    ctx: HouseholdContext,
    settings: HouseholdSettings,
    incomeId: string,
    payload: { confirmA: boolean; confirmB: boolean; pinA?: string; pinB?: string }
  ): Promise<void> {
    if (!payload.confirmA || !payload.confirmB) {
      throw new Error('必须双方同时确认后才能解除双人锁定。');
    }
    const reqPinA = settings.partnerA.pin?.trim();
    const reqPinB = settings.partnerB.pin?.trim();
    if (reqPinA && payload.pinA !== reqPinA) {
      throw new Error(`${settings.partnerA.name} 的解锁口令不正确。`);
    }
    if (reqPinB && payload.pinB !== reqPinB) {
      throw new Error(`${settings.partnerB.name} 的解锁口令不正确。`);
    }

    const path = `households/${ctx.householdId}/incomes/${incomeId}`;
    try {
      await updateDoc(doc(db, 'households', ctx.householdId, 'incomes', incomeId), {
        lockByA: false,
        lockByB: false,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  },

  async createAccount(
    ctx: HouseholdContext,
    payload: Omit<PaymentAccount, 'id'>
  ): Promise<PaymentAccount> {
    const id = makeDocId('acc');
    const clean = sanitizeAccountInput(payload);
    const path = `households/${ctx.householdId}/accounts/${id}`;
    try {
      await setDoc(doc(db, 'households', ctx.householdId, 'accounts', id), {
        ownerUid: ctx.ownerUid,
        memberEmails: ctx.memberEmails,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
    return {
      id,
      name: clean.name,
      accountType: clean.accountType,
      owner: clean.owner,
      lastFour: clean.lastFour || undefined,
      notes: clean.notes || undefined,
    };
  },

  async updateAccount(
    ctx: HouseholdContext,
    accountId: string,
    payload: Omit<PaymentAccount, 'id'>
  ): Promise<PaymentAccount> {
    const cleanId = assertValidId(accountId, 'accountId');
    const clean = sanitizeAccountInput(payload);
    const path = `households/${ctx.householdId}/accounts/${cleanId}`;
    try {
      await updateDoc(doc(db, 'households', ctx.householdId, 'accounts', cleanId), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
    return {
      id: cleanId,
      name: clean.name,
      accountType: clean.accountType,
      owner: clean.owner,
      lastFour: clean.lastFour || undefined,
      notes: clean.notes || undefined,
    };
  },

  async deleteAccount(ctx: HouseholdContext, accountId: string): Promise<void> {
    const cleanId = assertValidId(accountId, 'accountId');
    const path = `households/${ctx.householdId}/accounts/${cleanId}`;
    try {
      await deleteDoc(doc(db, 'households', ctx.householdId, 'accounts', cleanId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  },

  async updateSettings(
    ctx: HouseholdContext,
    currentSettings: HouseholdSettings,
    next: Partial<HouseholdSettings>,
    relatedIds?: {
      accountIds: string[];
      expenseIds: string[];
      incomeIds: string[];
    }
  ): Promise<void> {
    const householdName =
      clampString(next.householdName ?? currentSettings.householdName, 80) ||
      '双人共居账本';
    const moveInDate = sanitizeDateStr(
      next.moveInDate ?? currentSettings.moveInDate,
      currentSettings.moveInDate
    );
    const partnerAName =
      clampString(next.partnerA?.name ?? currentSettings.partnerA.name, 40) || '我';
    const partnerBName =
      clampString(next.partnerB?.name ?? currentSettings.partnerB.name, 40) || '爱人';

    const cleanBudgets = sanitizeBudgets(next.budgets, currentSettings.budgets);
    const cleanDimensions = sanitizeStatDimensions(
      next.statDimensions !== undefined
        ? next.statDimensions
        : currentSettings.statDimensions,
      currentSettings.statDimensions
    );
    const cleanCategories = sanitizeCustomCategories(
      next.customCategories !== undefined
        ? next.customCategories
        : currentSettings.customCategories,
      currentSettings.customCategories,
      cleanDimensions
    );
    const cleanSources = sanitizePurchaseSources(
      next.purchaseSources !== undefined
        ? next.purchaseSources
        : currentSettings.purchaseSources,
      currentSettings.purchaseSources
    );
    const path = `households/${ctx.householdId}`;

    if (ctx.isOwner) {
      const nextPartnerEmail = clampString(
        next.partnerEmail !== undefined
          ? next.partnerEmail
          : currentSettings.partnerEmail || '',
        120
      ).toLowerCase();
      const nextMembers = sanitizeMemberEmails(ctx.ownerEmail, nextPartnerEmail);
      const membersChanged =
        nextMembers.join(',') !== ctx.memberEmails.join(',');

      const partnerAPin = clampString(
        next.partnerA?.pin ?? currentSettings.partnerA.pin ?? '',
        20
      );
      const partnerBPin = clampString(
        next.partnerB?.pin ?? currentSettings.partnerB.pin ?? '',
        20
      );

      try {
        await updateDoc(doc(db, 'households', ctx.householdId), {
          partnerEmail: nextPartnerEmail,
          memberEmails: nextMembers,
          householdName,
          moveInDate,
          partnerAName,
          partnerAPin,
          partnerBName,
          partnerBPin,
          dailyBudget: cleanBudgets.dailyBudget,
          fixedBudget: cleanBudgets.fixedBudget,
          durableAnnualBudget: cleanBudgets.durableAnnualBudget,
          monthlyOverrides: cleanBudgets.monthlyOverrides,
          statDimensions: cleanDimensions,
          customCategories: cleanCategories,
          purchaseSources: cleanSources,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }

      if (membersChanged && relatedIds) {
        const refs = [
          ...relatedIds.accountIds.map((id) =>
            doc(db, 'households', ctx.householdId, 'accounts', id)
          ),
          ...relatedIds.expenseIds.map((id) =>
            doc(db, 'households', ctx.householdId, 'expenses', id)
          ),
          ...relatedIds.incomeIds.map((id) =>
            doc(db, 'households', ctx.householdId, 'incomes', id)
          ),
        ];
        for (let i = 0; i < refs.length; i += 400) {
          const batch = writeBatch(db);
          for (const ref of refs.slice(i, i + 400)) {
            batch.update(ref, {
              memberEmails: nextMembers,
              updatedAt: serverTimestamp(),
            });
          }
          try {
            await batch.commit();
          } catch (err) {
            // Subcollection access is enforced by the parent household Master Gate;
            // log any legacy doc batch mismatch without failing the household settings save.
            console.warn('Subcollection memberEmails batch sync warning:', err);
          }
        }
      }
    } else {
      // Invited partner can update household name, move-in date, partner display names, budgets, and categories/sources
      try {
        await updateDoc(doc(db, 'households', ctx.householdId), {
          householdName,
          moveInDate,
          partnerAName,
          partnerBName,
          dailyBudget: cleanBudgets.dailyBudget,
          fixedBudget: cleanBudgets.fixedBudget,
          durableAnnualBudget: cleanBudgets.durableAnnualBudget,
          monthlyOverrides: cleanBudgets.monthlyOverrides,
          statDimensions: cleanDimensions,
          customCategories: cleanCategories,
          purchaseSources: cleanSources,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    }
  },

  async clearUnlockedRecords(
    ctx: HouseholdContext,
    expenses: ExpenseRecord[],
    incomes: IncomeRecord[]
  ): Promise<{ deletedCount: number; skippedLockedCount: number }> {
    const deletableRefs = [
      ...expenses
        .filter((e) => !e.lockByA && !e.lockByB)
        .map((e) => doc(db, 'households', ctx.householdId, 'expenses', e.id)),
      ...incomes
        .filter((i) => !i.lockByA && !i.lockByB)
        .map((i) => doc(db, 'households', ctx.householdId, 'incomes', i.id)),
    ];
    const skippedLockedCount =
      expenses.length + incomes.length - deletableRefs.length;

    for (let i = 0; i < deletableRefs.length; i += 400) {
      const batch = writeBatch(db);
      for (const ref of deletableRefs.slice(i, i + 400)) {
        batch.delete(ref);
      }
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.DELETE,
          `households/${ctx.householdId}`
        );
      }
    }

    return {
      deletedCount: deletableRefs.length,
      skippedLockedCount,
    };
  },
};
