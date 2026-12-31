import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  AlertTriangle,
  Check,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  Lock,
  Menu,
  Moon,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sun,
  Wallet,
} from 'lucide-react';
import {
  auth,
  createSwitchAccountProvider,
  firebaseConfig,
  googleProvider,
} from './firebase';
import {
  buildFirebaseAuthorizedDomainsUrl,
  fetchAuthorizedDomains,
  isHostnameAuthorized,
  mapAuthErrorMessage,
  pickPreferredAuthorizedOrigins,
} from './utils/authDomain';
import {
  createDefaultSettings,
  firestoreLedgerService,
  resolveOrCreateHousehold,
  subscribeHouseholdData,
  type HouseholdContext,
} from './services/firestoreLedger';
import { AnnualChartView } from './components/AnnualChartView';
import { BudgetAccountsView } from './components/BudgetAccountsView';
import { DualUnlockModal } from './components/DualUnlockModal';
import { EntryModal, type EntryMode } from './components/EntryModal';
import { ExportModal } from './components/ExportModal';
import { LedgerView, type LedgerFilterPreset } from './components/LedgerView';
import type { BatchMergeSubmitPayload } from './components/MergeExpensesModal';
import { OverviewView } from './components/OverviewView';
import { PeriodPicker } from './components/PeriodPicker';
import { SettingsView } from './components/SettingsView';
import { Sidebar, type NavTab } from './components/Sidebar';
import type { ApplySplitRefundsPayload } from './components/SplitRefundModal';
import { UtilityEnergyView } from './components/UtilityEnergyView';
import {
  formatCurrency,
  getAvailableMonths,
  isCustomPeriodKey,
  isDualLocked,
  matchesPeriodFilter,
  recalculateMergedOrderTotals,
} from './utils/finance';
import type {
  ExpenseRecord,
  HouseholdSettings,
  IncomeRecord,
  PartnerId,
  PaymentAccount,
  SplitExpenseItem,
} from './types/ledger';

const TAB_LABELS: Record<NavTab, string> = {
  overview: '月度总览',
  ledger: '收支明细',
  annual: '年度图表',
  utilities: '水电与能源',
  budgets: '预算与账户',
  settings: '共居设置',
};

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authorizedDomains, setAuthorizedDomains] = useState<string[] | null>(null);
  const [checkingDomain, setCheckingDomain] = useState(false);
  const [copiedHostname, setCopiedHostname] = useState(false);

  const currentHostname =
    typeof window !== 'undefined' ? window.location.hostname : '';
  const isEmbeddedIframe = useMemo(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  }, []);
  const isDomainAuthorized = useMemo(() => {
    if (authorizedDomains === null) return true;
    return isHostnameAuthorized(currentHostname, authorizedDomains);
  }, [authorizedDomains, currentHostname]);
  const preferredAuthorizedOrigins = useMemo(
    () =>
      authorizedDomains ? pickPreferredAuthorizedOrigins(authorizedDomains) : [],
    [authorizedDomains]
  );
  const firebaseConsoleAuthUrl = useMemo(
    () => buildFirebaseAuthorizedDomainsUrl(firebaseConfig.projectId),
    []
  );

  const [householdCtx, setHouseholdCtx] = useState<HouseholdContext | null>(null);
  const [loadingLedger, setLoadingLedger] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [settings, setSettings] = useState<HouseholdSettings>(() =>
    createDefaultSettings()
  );
  const [accounts, setAccounts] = useState<PaymentAccount[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [incomes, setIncomes] = useState<IncomeRecord[]>([]);

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [activePartner, setActivePartner] = useState<PartnerId>('A');
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    new Date().toISOString().slice(0, 7)
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Dark / Light theme state synced with <html>.dark & localStorage
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'light';
    try {
      const saved = localStorage.getItem('qiju-theme');
      if (saved === 'dark' || saved === 'light') return saved;
      return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem('qiju-theme', theme);
    } catch {
      // ignore storage errors
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', isDark ? '#020617' : '#f8fafc');
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Entry modal state
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [entryMode, setEntryMode] = useState<EntryMode>('expense');
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null);
  const [splitParentExpenseId, setSplitParentExpenseId] = useState<string | null>(null);
  const [editingSplitItem, setEditingSplitItem] = useState<SplitExpenseItem | null>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [ledgerFilterPreset, setLedgerFilterPreset] =
    useState<LedgerFilterPreset | null>(null);

  const handleDrillDownToLedger = useCallback(
    (preset: { periodKey: string; majorIds: string[]; label: string }) => {
      setSelectedMonth(preset.periodKey);
      setLedgerFilterPreset({
        token: Date.now(),
        majorIds: preset.majorIds,
        label: preset.label,
      });
      setActiveTab('ledger');
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    []
  );

  const handleConsumeLedgerPreset = useCallback(() => {
    setLedgerFilterPreset(null);
  }, []);

  const splitParentExpense = useMemo(
    () =>
      splitParentExpenseId
        ? expenses.find((e) => e.id === splitParentExpenseId) || null
        : null,
    [splitParentExpenseId, expenses]
  );

  // Dual unlock modal state
  const [unlockTarget, setUnlockTarget] = useState<{
    kind: 'expense' | 'income';
    id: string;
    title: string;
    amount: number;
  } | null>(null);

  // Toast feedback
  const [toast, setToast] = useState<{ type: 'info' | 'error'; text: string } | null>(
    null
  );

  const showToast = useCallback((text: string, type: 'info' | 'error' = 'info') => {
    setToast({ text, type });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  }, []);

  // Auth listener + redirect result recovery
  useEffect(() => {
    let mounted = true;
    let lastUid: string | null = null;
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      if (!mounted) return;
      const nextUid = nextUser?.uid ?? null;
      if (lastUid !== nextUid) {
        lastUid = nextUid;
        setHouseholdCtx(null);
        setExpenses([]);
        setIncomes([]);
        setAccounts([]);
        setSettings(createDefaultSettings());
      }
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setAuthError('');
        setAuthBusy(false);
      }
    });

    void getRedirectResult(auth)
      .then((res) => {
        if (mounted && res?.user) {
          setAuthError('');
        }
      })
      .catch((err) => {
        if (!mounted) return;
        const mapped = mapAuthErrorMessage(err, currentHostname, null);
        setAuthError(mapped.message);
      });

    return () => {
      mounted = false;
      unsub();
    };
  }, [currentHostname]);

  const refreshAuthorizedDomains = useCallback(async () => {
    setCheckingDomain(true);
    try {
      const domains = await fetchAuthorizedDomains(firebaseConfig.apiKey);
      if (domains.length > 0) {
        setAuthorizedDomains(domains);
      }
    } catch {
      // Network check is advisory; leave sign-in enabled on offline/transient failure
    } finally {
      setCheckingDomain(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady || user) return;
    void refreshAuthorizedDomains();
  }, [authReady, user, refreshAuthorizedDomains]);

  // Resolve household & subscribe to real-time Firestore streams
  const initHousehold = useCallback(
    async (currentUser: User, explicitHouseholdId?: string | null) => {
      setLoadingLedger(true);
      setLoadError('');
      setHouseholdCtx(null);
      setExpenses([]);
      setIncomes([]);
      setAccounts([]);
      try {
        const storageKey = `co_living_preferred_household_${currentUser.uid}`;
        let preferredId = explicitHouseholdId;
        if (preferredId === undefined) {
          try {
            preferredId = localStorage.getItem(storageKey);
          } catch {
            preferredId = null;
          }
        }
        const ctx = await resolveOrCreateHousehold(currentUser, preferredId);
        setHouseholdCtx(ctx);
      } catch (err) {
        setLoadError(
          err instanceof Error ? err.message : '无法连接云端账本，请刷新重试。'
        );
        setLoadingLedger(false);
      }
    },
    []
  );

  const handleSwitchHousehold = useCallback(
    async (targetHouseholdId: string) => {
      if (!user) return;
      try {
        localStorage.setItem(
          `co_living_preferred_household_${user.uid}`,
          targetHouseholdId
        );
      } catch {
        // Ignore storage quota/privacy mode failures
      }
      await initHousehold(user, targetHouseholdId);
      showToast('已切换云端账本');
    },
    [user, initHousehold, showToast]
  );

  useEffect(() => {
    if (!user) return;
    void initHousehold(user);
  }, [user, initHousehold]);

  useEffect(() => {
    if (!householdCtx || !user?.email) return;

    let settingsLoaded = false;
    let expensesLoaded = false;
    let incomesLoaded = false;
    const maybeClearLoading = () => {
      if (settingsLoaded && expensesLoaded && incomesLoaded) {
        setLoadingLedger(false);
      }
    };

    const unsub = subscribeHouseholdData(householdCtx, user.email, {
      onSettings: (nextSettings, nextMembers) => {
        setSettings(nextSettings);
        setHouseholdCtx((prev) =>
          prev && prev.memberEmails.join(',') !== nextMembers.join(',')
            ? { ...prev, memberEmails: nextMembers }
            : prev
        );
        settingsLoaded = true;
        maybeClearLoading();
      },
      onAccounts: (nextAccounts) => {
        setAccounts(nextAccounts);
      },
      onExpenses: (nextExpenses) => {
        setExpenses(nextExpenses);
        expensesLoaded = true;
        maybeClearLoading();
      },
      onIncomes: (nextIncomes) => {
        setIncomes(nextIncomes);
        incomesLoaded = true;
        maybeClearLoading();
      },
      onError: (err) => {
        setLoadError(err.message);
        setLoadingLedger(false);
      },
    });

    return () => unsub();
  }, [householdCtx?.householdId, householdCtx?.isOwner, householdCtx?.ownerUid, user?.email]);

  const effectiveSettings = useMemo<HouseholdSettings>(
    () => ({
      ...settings,
      accounts,
    }),
    [settings, accounts]
  );

  const availableMonths = useMemo(
    () => getAvailableMonths(expenses, incomes, effectiveSettings.moveInDate),
    [expenses, incomes, effectiveSettings.moveInDate]
  );

  useEffect(() => {
    if (
      availableMonths.length > 0 &&
      selectedMonth !== 'ALL' &&
      !isCustomPeriodKey(selectedMonth) &&
      !availableMonths.includes(selectedMonth)
    ) {
      setSelectedMonth(availableMonths[0]);
    }
  }, [availableMonths, selectedMonth]);

  const dualLockedTotal = useMemo(
    () => expenses.filter((e) => isDualLocked(e)).length,
    [expenses]
  );

  const handleCopyHostname = async () => {
    if (!currentHostname) return;
    try {
      await navigator.clipboard.writeText(currentHostname);
      setCopiedHostname(true);
      setTimeout(() => setCopiedHostname(false), 2500);
    } catch {
      // Clipboard may be blocked in restricted contexts
    }
  };

  const handleSignIn = async (switchAccount = false) => {
    if (authBusy) return;
    if (!isDomainAuthorized) {
      setAuthError(
        `当前访问域名「${currentHostname}」尚未加入 Firebase 授权域名列表，直接弹窗会显示 "The requested action is invalid."。请点击下方已授权链接打开本应用，或在 Firebase Console 添加该域名后点击「重新检测域名」。`
      );
      return;
    }

    setAuthBusy(true);
    setAuthError('');
    try {
      const provider = switchAccount
        ? createSwitchAccountProvider()
        : googleProvider;
      await signInWithPopup(auth, provider);
    } catch (err) {
      const errCode =
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        typeof (err as { code?: unknown }).code === 'string'
          ? (err as { code: string }).code
          : '';

      // Mobile Safari / cross-origin iframe wrappers sometimes emit popup-closed-by-user
      // slightly before Firebase persists the completed session into auth.currentUser.
      if (errCode === 'auth/popup-closed-by-user' && isDomainAuthorized) {
        await new Promise((resolve) => setTimeout(resolve, 900));
        if (auth.currentUser) {
          setAuthError('');
          return;
        }
      } else if (auth.currentUser) {
        setAuthError('');
        return;
      }

      const mapped = mapAuthErrorMessage(err, currentHostname, authorizedDomains);
      setAuthError(mapped.message);
      if (mapped.isDomainUnauthorized) {
        void refreshAuthorizedDomains();
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRedirectSignIn = async () => {
    if (authBusy) return;
    if (!isDomainAuthorized) {
      setAuthError(
        `当前访问域名「${currentHostname}」尚未加入 Firebase 授权域名列表，请先使用已授权链接打开本应用。`
      );
      return;
    }
    setAuthBusy(true);
    setAuthError('');
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err) {
      const mapped = mapAuthErrorMessage(err, currentHostname, authorizedDomains);
      setAuthError(mapped.message);
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleSaveExpense = async (
    payload: Omit<
      ExpenseRecord,
      'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'lockedAtA' | 'lockedAtB'
    >,
    editingId?: string
  ) => {
    if (!householdCtx) return;
    if (editingId) {
      const target = expenses.find((e) => e.id === editingId);
      if (!target) throw new Error('未找到对应的消费记录。');
      await firestoreLedgerService.updateExpense(
        householdCtx,
        effectiveSettings,
        target,
        payload
      );
      showToast('消费记录已同步更新至云端');
    } else {
      const created = await firestoreLedgerService.createExpense(
        householdCtx,
        effectiveSettings,
        {
          ...payload,
          actor: activePartner,
        }
      );
      const createdMonth = created.date.slice(0, 7);
      if (!matchesPeriodFilter(created.date, selectedMonth)) {
        setSelectedMonth(createdMonth);
      }
      showToast('已成功记入云端消费账本');
    }
  };

  const handleSaveIncome = async (
    payload: Omit<IncomeRecord, 'id' | 'createdAt' | 'createdBy'>
  ) => {
    if (!householdCtx) return;
    await firestoreLedgerService.createIncome(householdCtx, {
      ...payload,
      actor: activePartner,
    });
    showToast('已记录家庭收入并同步云端');
  };

  const handleDeleteExpense = async (expense: ExpenseRecord) => {
    if (!householdCtx) return;
    try {
      await firestoreLedgerService.deleteExpense(
        householdCtx,
        expense,
        activePartner
      );
      showToast(`已删除「${expense.title}」`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '删除失败', 'error');
    }
  };

  const handleDeleteIncome = async (income: IncomeRecord) => {
    if (!householdCtx) return;
    try {
      await firestoreLedgerService.deleteIncome(
        householdCtx,
        income,
        activePartner
      );
      showToast(`已删除收入「${income.title}」`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '删除失败', 'error');
    }
  };

  const handleConvertToMerged = async (expense: ExpenseRecord) => {
    if (!householdCtx) return;
    if (expense.lockByA || expense.lockByB) {
      showToast('该记录处于锁定状态，请先解锁后再转为合单', 'error');
      return;
    }
    try {
      await firestoreLedgerService.updateExpense(
        householdCtx,
        effectiveSettings,
        expense,
        {
          isMerged: true,
          subCategory: '合单汇总',
          splitItems: expense.splitItems || [],
        }
      );
      showToast('已转为合单，点击「合单」标签可展开添加各商品明细');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '转换合单失败', 'error');
    }
  };

  const handleBatchMergeExpenses = async (
    sourceExpenses: ExpenseRecord[],
    payload: BatchMergeSubmitPayload
  ): Promise<ExpenseRecord | void> => {
    if (!householdCtx) return;
    const created = await firestoreLedgerService.mergeExpensesIntoOne(
      householdCtx,
      effectiveSettings,
      sourceExpenses,
      {
        ...payload,
        actor: activePartner,
      }
    );
    showToast(
      `已将 ${sourceExpenses.length} 笔消费合并为「${created.title}」（含 ${created.splitItems?.length || 0} 笔子明细）`
    );
    return created;
  };

  const handleSaveSplitItem = async (
    parentExpense: ExpenseRecord,
    item: SplitExpenseItem,
    isEdit: boolean
  ) => {
    if (!householdCtx) return;
    const existing = parentExpense.splitItems || [];
    const nextItems = isEdit
      ? existing.map((x) => (x.id === item.id ? item : x))
      : [...existing, item];
    const totals = recalculateMergedOrderTotals(parentExpense, nextItems);
    await firestoreLedgerService.updateExpense(
      householdCtx,
      effectiveSettings,
      parentExpense,
      {
        isMerged: true,
        amount: totals.amount,
        originalAmount: totals.originalAmount,
        splitItems: nextItems,
      }
    );
    showToast(isEdit ? '分单明细已更新并同步云端' : '已添入合单明细并同步云端');
  };

  const handleDeleteSplitItem = async (
    parentExpense: ExpenseRecord,
    itemId: string
  ) => {
    if (!householdCtx) return;
    if (parentExpense.lockByA || parentExpense.lockByB) {
      showToast('该合单处于锁定状态，请先解锁后再删除明细', 'error');
      return;
    }
    try {
      const nextItems = (parentExpense.splitItems || []).filter(
        (x) => x.id !== itemId
      );
      const totals = recalculateMergedOrderTotals(parentExpense, nextItems);
      await firestoreLedgerService.updateExpense(
        householdCtx,
        effectiveSettings,
        parentExpense,
        {
          isMerged: true,
          amount: totals.amount,
          originalAmount: totals.originalAmount,
          splitItems: nextItems,
        }
      );
      showToast('已从合单中移除该明细');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '移除明细失败', 'error');
    }
  };

  const handleApplySplitRefunds = async (
    parentExpense: ExpenseRecord,
    payload: ApplySplitRefundsPayload
  ) => {
    if (!householdCtx) return;
    if (parentExpense.lockByA || parentExpense.lockByB) {
      throw new Error('该合单处于锁定状态，请先解锁后再登记商品退款');
    }
    await firestoreLedgerService.updateExpense(
      householdCtx,
      effectiveSettings,
      parentExpense,
      {
        isMerged: true,
        amount: payload.amount,
        originalAmount: payload.originalAmount,
        splitItems: payload.splitItems,
      }
    );
    if (payload.refundCount > 0) {
      showToast(
        `已保存商品退款（${payload.refundCount} 件 · 实退 ${formatCurrency(payload.refundTotal)}），合单实付净额更新为 ${formatCurrency(payload.amount)}`
      );
    } else {
      showToast(
        `已撤销商品退款标记，合单总额恢复为 ${formatCurrency(payload.amount)}`
      );
    }
  };

  const handleToggleExpenseLock = async (
    id: string,
    action: 'lock' | 'unlock'
  ) => {
    if (!householdCtx) return;
    const target = expenses.find((e) => e.id === id);
    if (!target) return;
    try {
      const nextState = await firestoreLedgerService.toggleExpenseLock(
        householdCtx,
        target,
        activePartner,
        action
      );
      if (nextState.lockByA && nextState.lockByB) {
        showToast('双方均已确认上锁，该记录已受共锁保护，禁止单方删除');
      } else {
        showToast(action === 'lock' ? '已确认我方上锁' : '已解除我方锁定');
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : '锁定状态变更失败',
        'error'
      );
    }
  };

  const handleToggleIncomeLock = async (
    id: string,
    action: 'lock' | 'unlock'
  ) => {
    if (!householdCtx) return;
    const target = incomes.find((i) => i.id === id);
    if (!target) return;
    try {
      await firestoreLedgerService.toggleIncomeLock(
        householdCtx,
        target,
        activePartner,
        action
      );
      showToast(action === 'lock' ? '收入记录已上锁' : '收入记录已解锁');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '操作失败', 'error');
    }
  };

  const handleConfirmDualUnlock = async (payload: {
    confirmA: boolean;
    confirmB: boolean;
    pinA?: string;
    pinB?: string;
  }) => {
    if (!householdCtx || !unlockTarget) return;
    if (unlockTarget.kind === 'expense') {
      await firestoreLedgerService.dualUnlockExpense(
        householdCtx,
        effectiveSettings,
        unlockTarget.id,
        payload
      );
    } else {
      await firestoreLedgerService.dualUnlockIncome(
        householdCtx,
        effectiveSettings,
        unlockTarget.id,
        payload
      );
    }
    showToast('双方已共同确认解锁，现在可以编辑或删除该记录');
  };

  const handleBulkLockMonth = async (ids: string[]) => {
    if (!householdCtx || ids.length === 0) return;
    const count = await firestoreLedgerService.bulkLockExpenses(
      householdCtx,
      expenses,
      activePartner,
      ids
    );
    showToast(`已批量上锁 ${count} 笔记录`);
  };

  const handleSaveSettings = async (next: Partial<HouseholdSettings>) => {
    if (!householdCtx) return;
    await firestoreLedgerService.updateSettings(
      householdCtx,
      effectiveSettings,
      next,
      {
        accountIds: accounts.map((a) => a.id),
        expenseIds: expenses.map((e) => e.id),
        incomeIds: incomes.map((i) => i.id),
      }
    );
    showToast('共居设置已保存至云端');
  };

  const handleAddAccount = async (payload: Omit<PaymentAccount, 'id'>) => {
    if (!householdCtx) throw new Error('尚未连接云端账本');
    const created = await firestoreLedgerService.createAccount(
      householdCtx,
      payload
    );
    showToast(`已添加账户「${created.name}」并同步云端`);
    return created;
  };

  const handleUpdateAccount = async (
    id: string,
    payload: Omit<PaymentAccount, 'id'>
  ) => {
    if (!householdCtx) throw new Error('尚未连接云端账本');
    const updated = await firestoreLedgerService.updateAccount(
      householdCtx,
      id,
      payload
    );
    showToast(`已更新账户「${updated.name}」并同步云端`);
    return updated;
  };

  const handleDeleteAccount = async (id: string) => {
    if (!householdCtx) return;
    await firestoreLedgerService.deleteAccount(householdCtx, id);
    showToast('已移除付款账户');
  };

  const handleClearAll = async () => {
    if (!householdCtx) return;
    const res = await firestoreLedgerService.clearUnlockedRecords(
      householdCtx,
      expenses,
      incomes
    );
    if (res.skippedLockedCount > 0) {
      showToast(
        `已清空 ${res.deletedCount} 笔未锁定记录；另有 ${res.skippedLockedCount} 笔处于锁定保护状态未删除。`
      );
    } else {
      showToast('已清空所有未锁定收支记录，您可以从零开始手动记账');
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-3">
          <div className="h-5 w-40 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
          <div className="h-4 w-full bg-slate-100 dark:bg-slate-800/70 rounded animate-pulse" />
          <div className="h-4 w-3/4 bg-slate-100 dark:bg-slate-800/70 rounded animate-pulse" />
        </div>
      </div>
    );
  }

  // Executive Google Sign-In Gate for persistent cloud storage
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center px-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:p-6">
        <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs p-5 sm:p-7 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="text-xs font-medium text-teal-700 dark:text-teal-400 tracking-wide">
                栖居账本 · 双人共居生活消费管理后台
              </div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                登录您的云端共居账本
              </h1>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? '切换浅色模式' : '切换深色模式'}
              title={theme === 'dark' ? '切换浅色模式' : '切换深色模式'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium shrink-0 transition-colors"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span>浅色</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-slate-600" />
                  <span>深色</span>
                </>
              )}
            </button>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed -mt-2">
            连接云端数据库后，您的共居设置、银行卡与支付账户、月度预算以及所有消费记录都将永久保存，刷新页面或重启服务数据不会丢失。
          </p>

          <div className="space-y-3 border-t border-b border-slate-100 dark:border-slate-800 py-4 text-xs text-slate-700 dark:text-slate-300">
            <div className="flex items-start gap-2.5">
              <Cloud className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-medium text-slate-900 dark:text-slate-100">
                  云端实时持久化存储
                </div>
                <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                  支持伴侣绑定各自 Google 账号跨设备同步同一本账单
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Wallet className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-medium text-slate-900 dark:text-slate-100">
                  三大消费类目严格分离 · 支持合单分拆
                </div>
                <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                  区分日常消费、固定周期与一次性耐用品，支持合单拆分为独立商品明细统计
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-medium text-slate-900 dark:text-slate-100">
                  双人共锁防误删机制
                </div>
                <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                  双方确认上锁后禁止单方编辑或删除，需双方共同解锁
                </div>
              </div>
            </div>
          </div>

          {!isDomainAuthorized && (
            <div
              role="region"
              aria-label="域名授权提示"
              className="p-4 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-md space-y-3 text-xs text-slate-700 dark:text-slate-300"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-slate-100 break-all">
                    当前访问域名（{currentHostname}）未在 Firebase 授权列表中
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    Google 登录要求发起页面的域名已添加到 Firebase 授权域名。直接在当前域名弹窗会显示
                    <span className="font-mono text-slate-800 dark:text-slate-200">
                      {' '}
                      The requested action is invalid.
                    </span>
                    。请选择以下任一方式登录：
                  </p>
                </div>
              </div>

              {preferredAuthorizedOrigins.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-medium text-slate-800 dark:text-slate-200">
                    方式一：直接通过已授权的云端地址打开（推荐）
                  </div>
                  <div className="space-y-1.5">
                    {preferredAuthorizedOrigins.slice(0, 2).map((origin) => (
                      <a
                        key={origin.hostname}
                        href={origin.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 px-3 py-2 bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/60 rounded hover:border-slate-400 dark:hover:border-slate-600 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {origin.label}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono">
                            {origin.hostname}
                          </div>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5 pt-1 border-t border-amber-200/70 dark:border-amber-800/50">
                <div className="font-medium text-slate-800 dark:text-slate-200">
                  方式二：将当前域名添加到 Firebase 授权列表
                </div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/60 rounded font-mono text-[11px] text-slate-800 dark:text-slate-200 truncate">
                    {currentHostname}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyHostname}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                  >
                    {copiedHostname ? (
                      <>
                        <Check className="w-3 h-3 text-teal-700 dark:text-teal-400" />
                        <span>已复制</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>复制域名</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  前往{' '}
                  <a
                    href={firebaseConsoleAuthUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline font-medium text-slate-800 dark:text-slate-200 hover:text-teal-700 dark:hover:text-teal-400"
                  >
                    Firebase Console → Authentication → Settings → Authorized domains
                  </a>
                  ，点击 Add domain 粘贴上方域名保存后，点击下方「重新检测域名授权」。
                </p>
              </div>
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="px-3 py-2 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 rounded-md leading-relaxed"
            >
              {authError}
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => void handleSignIn(false)}
              disabled={authBusy || !isDomainAuthorized}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-md hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {authBusy
                  ? '正在连接 Google 账号...'
                  : !isDomainAuthorized
                    ? '当前域名未授权（请使用上方已授权方式）'
                    : '使用 Google 账号登录并启用云端账本'}
              </span>
            </button>

            {isDomainAuthorized && (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-1">
                {isEmbeddedIframe ? (
                  <a
                    href={typeof window !== 'undefined' ? window.location.href : '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                    <span>手机/弹窗失败？在新标签页打开登录</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleRedirectSignIn()}
                    disabled={authBusy}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors"
                  >
                    <span>弹窗失败？改用整页跳转登录</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleSignIn(true)}
                  disabled={authBusy}
                  className="inline-flex items-center justify-center px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md disabled:opacity-50 transition-colors"
                >
                  切换其他 Google 账号
                </button>
              </div>
            )}

            {!isDomainAuthorized && (
              <button
                type="button"
                onClick={() => void refreshAuthorizedDomains()}
                disabled={checkingDomain}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 transition-colors"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${checkingDomain ? 'animate-spin' : ''}`}
                />
                <span>
                  {checkingDomain ? '正在检测授权列表...' : '我已添加授权，重新检测域名授权'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (loadingLedger || !householdCtx) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-3">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            正在同步云端账本数据...
          </div>
          <div className="h-5 w-44 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
          <div className="h-4 w-full bg-slate-100 dark:bg-slate-800/70 rounded animate-pulse" />
          <div className="h-4 w-3/4 bg-slate-100 dark:bg-slate-800/70 rounded animate-pulse" />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4 sm:p-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 max-w-md w-full text-center space-y-4">
          <p className="text-sm text-red-700 dark:text-red-400 break-words">
            {loadError}
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => user && initHousehold(user)}
              className="px-4 py-2 text-sm font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-md hover:bg-slate-800 dark:hover:bg-white"
            >
              重新加载
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              切换账号
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex overflow-x-hidden">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        activePartner={activePartner}
        onChangePartner={setActivePartner}
        settings={effectiveSettings}
        dualLockedTotal={dualLockedTotal}
        totalRecordCount={expenses.length}
        userEmail={user.email || ''}
        onSignOut={handleSignOut}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, Theme/Month filter + Primary CTA on right */}
        <header className="min-h-14 sm:min-h-15 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 safe-top flex items-center justify-between gap-2 sm:gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="打开导航菜单"
              className="lg:hidden p-2 -ml-1 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 dark:text-slate-500 hidden sm:inline whitespace-nowrap">
                {effectiveSettings.householdName}
              </span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">
                /
              </span>
              <h1 className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap truncate text-sm sm:text-base">
                {TAB_LABELS[activeTab]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {activeTab !== 'annual' &&
              activeTab !== 'utilities' &&
              activeTab !== 'settings' && (
                <PeriodPicker
                  value={selectedMonth}
                  availableMonths={availableMonths}
                  onChange={setSelectedMonth}
                />
              )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? '切换浅色模式' : '切换深色模式'}
              title={theme === 'dark' ? '切换浅色模式' : '切换深色模式'}
              className="p-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 transition-colors"
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Moon className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setExportModalOpen(true)}
              aria-label="导出报表"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">导出报表</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingExpense(null);
                setSplitParentExpenseId(null);
                setEditingSplitItem(null);
                setEntryMode('expense');
                setEntryModalOpen(true);
              }}
              className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-2 text-xs font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-md hover:bg-slate-800 dark:hover:bg-white whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>记一笔</span>
            </button>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 px-3.5 pt-3.5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:p-6 max-w-[1320px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              expenses={expenses}
              incomes={incomes}
              settings={effectiveSettings}
              selectedMonth={selectedMonth}
              activePartner={activePartner}
              onNavigate={setActiveTab}
              onDrillDownToLedger={handleDrillDownToLedger}
              onOpenNewEntry={() => {
                setEditingExpense(null);
                setSplitParentExpenseId(null);
                setEditingSplitItem(null);
                setEntryMode('expense');
                setEntryModalOpen(true);
              }}
              onQuickLock={handleToggleExpenseLock}
            />
          )}

          {activeTab === 'ledger' && (
            <LedgerView
              expenses={expenses}
              incomes={incomes}
              settings={effectiveSettings}
              selectedMonth={selectedMonth}
              activePartner={activePartner}
              initialFilterPreset={ledgerFilterPreset}
              onConsumeFilterPreset={handleConsumeLedgerPreset}
              onAddExpense={() => {
                setEditingExpense(null);
                setSplitParentExpenseId(null);
                setEditingSplitItem(null);
                setEntryMode('expense');
                setEntryModalOpen(true);
              }}
              onAddIncome={() => {
                setEditingExpense(null);
                setSplitParentExpenseId(null);
                setEditingSplitItem(null);
                setEntryMode('income');
                setEntryModalOpen(true);
              }}
              onEditExpense={(exp) => {
                setEditingExpense(exp);
                setSplitParentExpenseId(null);
                setEditingSplitItem(null);
                setEntryMode('expense');
                setEntryModalOpen(true);
              }}
              onDeleteExpense={handleDeleteExpense}
              onDeleteIncome={handleDeleteIncome}
              onToggleExpenseLock={handleToggleExpenseLock}
              onToggleIncomeLock={handleToggleIncomeLock}
              onOpenDualUnlockExpense={(exp) =>
                setUnlockTarget({
                  kind: 'expense',
                  id: exp.id,
                  title: exp.title,
                  amount: exp.amount,
                })
              }
              onOpenDualUnlockIncome={(inc) =>
                setUnlockTarget({
                  kind: 'income',
                  id: inc.id,
                  title: inc.title,
                  amount: inc.amount,
                })
              }
              onBulkLockMonth={handleBulkLockMonth}
              onConvertToMerged={handleConvertToMerged}
              onBatchMergeExpenses={handleBatchMergeExpenses}
              onAddSplitItem={(parentExp) => {
                setEditingExpense(null);
                setSplitParentExpenseId(parentExp.id);
                setEditingSplitItem(null);
                setEntryMode('expense');
                setEntryModalOpen(true);
              }}
              onEditSplitItem={(parentExp, item) => {
                setEditingExpense(null);
                setSplitParentExpenseId(parentExp.id);
                setEditingSplitItem(item);
                setEntryMode('expense');
                setEntryModalOpen(true);
              }}
              onDeleteSplitItem={handleDeleteSplitItem}
              onApplySplitRefunds={handleApplySplitRefunds}
            />
          )}

          {activeTab === 'annual' && (
            <AnnualChartView
              expenses={expenses}
              incomes={incomes}
              settings={effectiveSettings}
              isDark={theme === 'dark'}
              onDrillDownToLedger={handleDrillDownToLedger}
            />
          )}

          {activeTab === 'utilities' && (
            <UtilityEnergyView
              expenses={expenses}
              incomes={incomes}
              settings={effectiveSettings}
              isDark={theme === 'dark'}
              onOpenNewEntry={() => {
                setEditingExpense(null);
                setSplitParentExpenseId(null);
                setEditingSplitItem(null);
                setEntryMode('expense');
                setEntryModalOpen(true);
              }}
            />
          )}

          {activeTab === 'budgets' && (
            <BudgetAccountsView
              expenses={expenses}
              incomes={incomes}
              settings={effectiveSettings}
              selectedMonth={selectedMonth}
              onSaveBudgets={(budgets) => handleSaveSettings({ budgets })}
              onAddAccount={handleAddAccount}
              onUpdateAccount={handleUpdateAccount}
              onDeleteAccount={handleDeleteAccount}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={effectiveSettings}
              recordCount={expenses.length + incomes.length}
              isOwner={householdCtx.isOwner}
              ownerEmail={householdCtx.ownerEmail}
              activeHouseholdId={householdCtx.householdId}
              availableHouseholds={householdCtx.availableHouseholds}
              onSwitchHousehold={handleSwitchHousehold}
              onSaveSettings={handleSaveSettings}
              onAddAccount={handleAddAccount}
              onUpdateAccount={handleUpdateAccount}
              onDeleteAccount={handleDeleteAccount}
              onOpenExport={() => setExportModalOpen(true)}
              onClearAll={handleClearAll}
            />
          )}
        </main>
      </div>

      {/* Add/Edit Entry Modal */}
      <EntryModal
        open={entryModalOpen}
        initialMode={entryMode}
        editingExpense={editingExpense}
        splitParentExpense={splitParentExpense}
        editingSplitItem={editingSplitItem}
        activePartner={activePartner}
        settings={effectiveSettings}
        defaultMonth={selectedMonth}
        onClose={() => {
          setEntryModalOpen(false);
          setEditingExpense(null);
          setSplitParentExpenseId(null);
          setEditingSplitItem(null);
        }}
        onSaveExpense={handleSaveExpense}
        onSaveSplitItem={handleSaveSplitItem}
        onSaveIncome={handleSaveIncome}
        onQuickAddAccount={handleAddAccount}
      />

      {/* Export Modal */}
      <ExportModal
        open={exportModalOpen}
        expenses={expenses}
        incomes={incomes}
        settings={effectiveSettings}
        defaultMonth={selectedMonth}
        onClose={() => setExportModalOpen(false)}
        onToast={showToast}
      />

      {/* Dual Unlock Modal */}
      <DualUnlockModal
        open={Boolean(unlockTarget)}
        recordTitle={unlockTarget?.title || ''}
        recordAmount={unlockTarget?.amount || 0}
        settings={effectiveSettings}
        onClose={() => setUnlockTarget(null)}
        onConfirmDualUnlock={handleConfirmDualUnlock}
      />

      {/* Transient Toast Banner */}
      {toast && (
        <div
          role="status"
          className={`fixed top-16 sm:top-18 right-3 sm:right-6 z-50 flex items-center gap-3 px-4 py-2.5 rounded-md shadow-lg text-xs font-medium border max-w-[calc(100vw-24px)] sm:max-w-sm ${
            toast.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/90 text-red-800 dark:text-red-200 border-red-200 dark:border-red-900'
              : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-800 dark:border-slate-200'
          }`}
        >
          <span className="break-words">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="关闭提示"
            className="opacity-70 hover:opacity-100 text-xs leading-none shrink-0"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
