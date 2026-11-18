import { useEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import {
  ACCOUNT_TYPES,
  INCOME_CATEGORIES,
  MAJOR_CATEGORIES,
  PAYMENT_CHANNELS,
  formatAccountDisplay,
  getEffectiveCategories,
  getEffectivePurchaseSources,
  resolveExpensePayer,
} from '../utils/finance';
import type {
  AccountType,
  CustomMajorCategory,
  ExpenseRecord,
  HouseholdSettings,
  MajorCategory,
  PartnerId,
  PayerType,
  PaymentAccount,
  PaymentChannel,
} from '../types/ledger';

export type EntryMode = 'expense' | 'income';

interface EntryModalProps {
  open: boolean;
  initialMode?: EntryMode;
  editingExpense?: ExpenseRecord | null;
  activePartner: PartnerId;
  settings: HouseholdSettings;
  defaultMonth?: string;
  onClose: () => void;
  onSaveExpense: (
    payload: {
      date: string;
      title: string;
      majorCategory: MajorCategory;
      majorCategoryId?: string;
      majorCategoryLabel?: string;
      subCategory: string;
      amount: number;
      payer: PayerType;
      paymentChannel: PaymentChannel;
      accountId?: string;
      accountLabelSnapshot?: string;
      purchaseSource?: string;
      notes: string;
      lockByA: boolean;
      lockByB: boolean;
    },
    editingId?: string
  ) => Promise<void>;
  onSaveIncome: (payload: {
    date: string;
    title: string;
    category: string;
    amount: number;
    recipient: PartnerId | 'shared';
    notes: string;
    lockByA: boolean;
    lockByB: boolean;
  }) => Promise<void>;
  onQuickAddAccount: (payload: Omit<PaymentAccount, 'id'>) => Promise<PaymentAccount>;
}

function getTodayOrMonthDefault(defaultMonth?: string): string {
  const today = new Date().toISOString().slice(0, 10);
  if (defaultMonth && defaultMonth !== 'ALL' && !today.startsWith(defaultMonth)) {
    return `${defaultMonth}-15`;
  }
  return today;
}

export function EntryModal({
  open,
  initialMode = 'expense',
  editingExpense,
  activePartner,
  settings,
  defaultMonth,
  onClose,
  onSaveExpense,
  onSaveIncome,
  onQuickAddAccount,
}: EntryModalProps) {
  const effectiveCategories = getEffectiveCategories(settings);
  const effectiveSources = getEffectivePurchaseSources(settings);

  const [mode, setMode] = useState<EntryMode>(initialMode);
  const [date, setDate] = useState('');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [majorCategory, setMajorCategory] = useState<MajorCategory>('daily');
  const [majorCategoryId, setMajorCategoryId] = useState<string>('daily');
  const [majorCategoryLabel, setMajorCategoryLabel] = useState<string>('');
  const [subCategory, setSubCategory] = useState(
    MAJOR_CATEGORIES.daily.subCategories[0]
  );
  const [payer, setPayer] = useState<PayerType>('A');
  const [paymentChannel, setPaymentChannel] = useState<PaymentChannel>('wechat');
  const [accountId, setAccountId] = useState<string>('');
  const [purchaseSource, setPurchaseSource] = useState<string>('');
  const [incomeCategory, setIncomeCategory] = useState(INCOME_CATEGORIES[0]);
  const [recipient, setRecipient] = useState<PartnerId | 'shared'>('shared');
  const [notes, setNotes] = useState('');
  const [lockOnCreate, setLockOnCreate] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Inline quick-add account state
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [newAccName, setNewAccName] = useState('');
  const [newAccType, setNewAccType] = useState<AccountType>('credit_card');
  const [newAccOwner, setNewAccOwner] = useState<PayerType>('A');
  const [newAccLast4, setNewAccLast4] = useState('');
  const [addingAccount, setAddingAccount] = useState(false);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    if (!open) return;
    setError('');
    setSubmitting(false);
    setShowAddAccount(false);
    setNewAccName('');
    setNewAccLast4('');

    const cats = getEffectiveCategories(settingsRef.current);
    if (editingExpense) {
      const matchedCat =
        (editingExpense.majorCategoryId
          ? cats.find((c) => c.id === editingExpense.majorCategoryId)
          : undefined) || cats.find((c) => c.id === editingExpense.majorCategory);
      setMode('expense');
      setDate(editingExpense.date);
      setTitle(editingExpense.title);
      setAmount(String(editingExpense.amount));
      setMajorCategory(matchedCat?.statGroup || editingExpense.majorCategory);
      setMajorCategoryId(
        matchedCat?.id ||
          editingExpense.majorCategoryId ||
          editingExpense.majorCategory
      );
      setMajorCategoryLabel(
        matchedCat?.shortLabel ||
          editingExpense.majorCategoryLabel ||
          MAJOR_CATEGORIES[editingExpense.majorCategory].shortLabel
      );
      setSubCategory(editingExpense.subCategory);
      setPayer(
        resolveExpensePayer(editingExpense, settingsRef.current.accounts)
      );
      setPaymentChannel(editingExpense.paymentChannel || 'wechat');
      setAccountId(editingExpense.accountId || '');
      setPurchaseSource(editingExpense.purchaseSource || '');
      setNotes(editingExpense.notes || '');
      setLockOnCreate(false);
    } else {
      const firstCat = cats[0] || {
        id: 'daily',
        statGroup: 'daily' as MajorCategory,
        icon: MAJOR_CATEGORIES.daily.icon,
        label: MAJOR_CATEGORIES.daily.label,
        shortLabel: MAJOR_CATEGORIES.daily.shortLabel,
        subCategories: MAJOR_CATEGORIES.daily.subCategories,
      };
      setMode(initialMode);
      setDate(getTodayOrMonthDefault(defaultMonth));
      setTitle('');
      setAmount('');
      setMajorCategory(firstCat.statGroup);
      setMajorCategoryId(firstCat.id);
      setMajorCategoryLabel(firstCat.shortLabel);
      setSubCategory(firstCat.subCategories[0] || '其他');
      setPayer(activePartner);
      setPaymentChannel('wechat');
      setAccountId('');
      setPurchaseSource('');
      setIncomeCategory(INCOME_CATEGORIES[0]);
      setRecipient(activePartner);
      setNotes('');
      setLockOnCreate(false);
      setNewAccOwner(activePartner);
    }
  }, [open, editingExpense, initialMode, activePartner, defaultMonth]);

  if (!open) return null;

  // Preserve deleted historical category/subcategory/source when editing legacy records
  const categoryOptions: CustomMajorCategory[] = effectiveCategories.some(
    (c) => c.id === majorCategoryId
  )
    ? effectiveCategories
    : [
        ...effectiveCategories,
        {
          id: majorCategoryId,
          statGroup: majorCategory,
          icon: MAJOR_CATEGORIES[majorCategory].icon,
          label: `${majorCategoryLabel || MAJOR_CATEGORIES[majorCategory].label}（历史分类）`,
          shortLabel: majorCategoryLabel || MAJOR_CATEGORIES[majorCategory].shortLabel,
          subCategories: subCategory ? [subCategory] : ['其他'],
        },
      ];

  const activeCategoryObj =
    categoryOptions.find((c) => c.id === majorCategoryId) || categoryOptions[0];

  const subCategoryOptions = activeCategoryObj.subCategories.includes(subCategory)
    ? activeCategoryObj.subCategories
    : [subCategory, ...activeCategoryObj.subCategories].filter(Boolean);

  const sourceOptions =
    purchaseSource && !effectiveSources.includes(purchaseSource)
      ? [purchaseSource, ...effectiveSources]
      : effectiveSources;

  const handleMajorChange = (nextCatId: string) => {
    const matched =
      categoryOptions.find((c) => c.id === nextCatId) || categoryOptions[0];
    setMajorCategoryId(matched.id);
    setMajorCategory(matched.statGroup);
    setMajorCategoryLabel(matched.shortLabel);
    setSubCategory(matched.subCategories[0] || '其他');
  };

  const handleAccountSelect = (nextAccountId: string) => {
    setAccountId(nextAccountId);
    if (nextAccountId) {
      const acc = settings.accounts.find((a) => a.id === nextAccountId);
      if (acc) {
        setPayer(acc.owner);
      }
    }
  };

  const handleCreateQuickAccount = async () => {
    setError('');
    if (!newAccName.trim()) {
      setError('请填写要添加的账户或银行卡名称（如：中国银行信用卡）。');
      return;
    }
    setAddingAccount(true);
    try {
      const created = await onQuickAddAccount({
        name: newAccName.trim(),
        accountType: newAccType,
        owner: newAccOwner,
        lastFour: newAccLast4.trim() ? newAccLast4.trim().slice(-4) : undefined,
      });
      setAccountId(created.id);
      setPayer(created.owner);
      setShowAddAccount(false);
      setNewAccName('');
      setNewAccLast4('');
    } catch (err) {
      setError(err instanceof Error ? err.message : '添加账户失败');
    } finally {
      setAddingAccount(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const numAmount = Number(amount);
    if (!date) {
      setError('请选择消费或收入日期。');
      return;
    }
    if (!title.trim()) {
      setError('请填写项目名称。');
      return;
    }
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setError('请输入大于 0 的有效金额。');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'expense') {
        const matchedAccount = accountId
          ? settings.accounts.find((a) => a.id === accountId)
          : undefined;
        await onSaveExpense(
          {
            date,
            title: title.trim(),
            majorCategory,
            majorCategoryId,
            majorCategoryLabel: majorCategoryLabel || activeCategoryObj.shortLabel,
            subCategory,
            amount: numAmount,
            payer,
            paymentChannel,
            accountId: accountId || undefined,
            accountLabelSnapshot: matchedAccount
              ? formatAccountDisplay(matchedAccount, settings)
              : undefined,
            purchaseSource: purchaseSource.trim(),
            notes: notes.trim(),
            lockByA: editingExpense
              ? editingExpense.lockByA
              : lockOnCreate && activePartner === 'A',
            lockByB: editingExpense
              ? editingExpense.lockByB
              : lockOnCreate && activePartner === 'B',
          },
          editingExpense?.id
        );
      } else {
        await onSaveIncome({
          date,
          title: title.trim(),
          category: incomeCategory,
          amount: numAmount,
          recipient,
          notes: notes.trim(),
          lockByA: lockOnCreate && activePartner === 'A',
          lockByB: lockOnCreate && activePartner === 'B',
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败，请重试。');
    } finally {
      setSubmitting(false);
    }
  };

  const currentActorName =
    activePartner === 'A' ? settings.partnerA.name : settings.partnerB.name;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="entry-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-lg max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 id="entry-modal-title" className="text-base font-semibold text-slate-900">
            {editingExpense ? '编辑消费记录' : '新增收支记录'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Switch between Expense and Income when creating */}
          {!editingExpense && (
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md">
              <button
                type="button"
                onClick={() => setMode('expense')}
                className={`py-2 text-sm font-medium rounded transition-colors ${
                  mode === 'expense'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                支出消费
              </button>
              <button
                type="button"
                onClick={() => setMode('income')}
                className={`py-2 text-sm font-medium rounded transition-colors ${
                  mode === 'income'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                家庭收入
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="px-3 py-2.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="entry-date"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                日期
              </label>
              <input
                id="entry-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900 font-mono-num"
              />
            </div>

            <div>
              <label
                htmlFor="entry-amount"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                金额 (元)
              </label>
              <input
                id="entry-amount"
                type="number"
                step="0.01"
                min="0.01"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900 font-mono-num"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="entry-title"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              {mode === 'expense' ? '消费内容 / 商品说明' : '收入来源 / 说明'}
            </label>
            <input
              id="entry-title"
              type="text"
              placeholder={
                mode === 'expense'
                  ? '例如：山姆买菜、11月房租、乳胶床垫'
                  : '例如：11月工资家用转入、公积金提取'
              }
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
            />
          </div>

          {mode === 'expense' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="entry-major-cat"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    支出大类（分离统计维度）
                  </label>
                  <select
                    id="entry-major-cat"
                    value={majorCategoryId}
                    onChange={(e) => handleMajorChange(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                  >
                    {categoryOptions.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.icon} {cat.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="entry-sub-cat"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    细分分类
                  </label>
                  <select
                    id="entry-sub-cat"
                    value={subCategory}
                    onChange={(e) => setSubCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                  >
                    {subCategoryOptions.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {majorCategory === 'durable' && (
                <div className="px-3 py-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md">
                  该笔记录将归入「一次性购置及耐用品」，不会计入月度日常维持成本与生活费预算，避免拉高日常均摊数据。
                </div>
              )}

              {/* Payer & Payment Channel */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="entry-payer"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    付款人（由谁支付）
                  </label>
                  <select
                    id="entry-payer"
                    value={payer}
                    onChange={(e) => setPayer(e.target.value as PayerType)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                  >
                    <option value="A">{settings.partnerA.name}</option>
                    <option value="B">{settings.partnerB.name}</option>
                    <option value="shared">共同账户</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="entry-channel"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    支付方式（微信 / 支付宝等）
                  </label>
                  <select
                    id="entry-channel"
                    value={paymentChannel}
                    onChange={(e) =>
                      setPaymentChannel(e.target.value as PaymentChannel)
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                  >
                    {PAYMENT_CHANNELS.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.icon} {ch.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Payment Account / Bank Card Selector + Quick Add */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="entry-account"
                    className="block text-xs font-medium text-slate-700"
                  >
                    付款账户 / 银行卡（如中国银行信用卡、中信储蓄卡）
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowAddAccount((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{showAddAccount ? '收起添加' : '添加账户'}</span>
                  </button>
                </div>

                <select
                  id="entry-account"
                  value={accountId}
                  onChange={(e) => handleAccountSelect(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                >
                  <option value="">不指定具体银行卡（如零钱/余额/现金直付）</option>
                  {settings.accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {formatAccountDisplay(acc, settings)}
                    </option>
                  ))}
                </select>

                {showAddAccount && (
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-3">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-slate-500">常用推荐：</span>
                      <button
                        type="button"
                        onClick={() => {
                          setNewAccName('中国银行信用卡');
                          setNewAccType('credit_card');
                        }}
                        className="px-2 py-0.5 bg-white border border-slate-200 rounded hover:border-slate-400"
                      >
                        中国银行信用卡
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNewAccName('中信储蓄卡');
                          setNewAccType('debit_card');
                        }}
                        className="px-2 py-0.5 bg-white border border-slate-200 rounded hover:border-slate-400"
                      >
                        中信储蓄卡
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNewAccName('共同生活储蓄卡');
                          setNewAccType('debit_card');
                          setNewAccOwner('shared');
                        }}
                        className="px-2 py-0.5 bg-white border border-slate-200 rounded hover:border-slate-400"
                      >
                        共同生活储蓄卡
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor="quick-acc-name"
                          className="block text-[11px] font-medium text-slate-600 mb-1"
                        >
                          账户名称
                        </label>
                        <input
                          id="quick-acc-name"
                          type="text"
                          value={newAccName}
                          onChange={(e) => setNewAccName(e.target.value)}
                          placeholder="如：中国银行信用卡"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="quick-acc-owner"
                          className="block text-[11px] font-medium text-slate-600 mb-1"
                        >
                          这个账户是谁的
                        </label>
                        <select
                          id="quick-acc-owner"
                          value={newAccOwner}
                          onChange={(e) => setNewAccOwner(e.target.value as PayerType)}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                        >
                          <option value="A">{settings.partnerA.name}</option>
                          <option value="B">{settings.partnerB.name}</option>
                          <option value="shared">共同账户</option>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="quick-acc-type"
                          className="block text-[11px] font-medium text-slate-600 mb-1"
                        >
                          账户类型
                        </label>
                        <select
                          id="quick-acc-type"
                          value={newAccType}
                          onChange={(e) =>
                            setNewAccType(e.target.value as AccountType)
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                        >
                          {ACCOUNT_TYPES.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.icon} {t.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="quick-acc-last4"
                          className="block text-[11px] font-medium text-slate-600 mb-1"
                        >
                          尾号（可选）
                        </label>
                        <input
                          id="quick-acc-last4"
                          type="text"
                          maxLength={4}
                          value={newAccLast4}
                          onChange={(e) =>
                            setNewAccLast4(e.target.value.replace(/\D/g, '').slice(0, 4))
                          }
                          placeholder="如 8821"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-mono-num"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={addingAccount}
                        onClick={handleCreateQuickAccount}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded hover:bg-slate-800 disabled:opacity-50"
                      >
                        {addingAccount ? '保存中...' : '保存并选用该账户'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Optional Purchase Platform Source */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="entry-purchase-source"
                    className="block text-xs font-medium text-slate-700"
                  >
                    购买平台来源（可选）
                  </label>
                  <span className="text-[11px] text-slate-400">
                    非必选 · 选回「无来源」即可清除
                  </span>
                </div>
                <select
                  id="entry-purchase-source"
                  value={purchaseSource}
                  onChange={(e) => setPurchaseSource(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                >
                  <option value="">无来源</option>
                  {sourceOptions.map((src) => (
                    <option key={src} value={src}>
                      {src}
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="income-category"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  收入类型
                </label>
                <select
                  id="income-category"
                  value={incomeCategory}
                  onChange={(e) => setIncomeCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  {INCOME_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="income-recipient"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  归属人 / 账户
                </label>
                <select
                  id="income-recipient"
                  value={recipient}
                  onChange={(e) =>
                    setRecipient(e.target.value as PartnerId | 'shared')
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="A">{settings.partnerA.name}</option>
                  <option value="B">{settings.partnerB.name}</option>
                  <option value="shared">共同账户</option>
                </select>
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="entry-notes"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              备注（可选）
            </label>
            <input
              id="entry-notes"
              type="text"
              placeholder="补充购买品牌、发票或抄表读数等信息"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
            />
          </div>

          {!editingExpense && (
            <label className="flex items-center gap-2.5 pt-1 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={lockOnCreate}
                onChange={(e) => setLockOnCreate(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              <span>
                保存后立即以「{currentActorName}」身份上锁（防止误删，等待另一半确认共锁）
              </span>
            </label>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              {submitting ? '保存中...' : editingExpense ? '保存修改' : '确认记账'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
