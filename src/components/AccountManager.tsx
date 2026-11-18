import { useState } from 'react';
import { Check, CreditCard, Pencil, Plus, Trash2, X } from 'lucide-react';
import { ACCOUNT_TYPES, getAccountTypeMeta, getPayerLabel } from '../utils/finance';
import type {
  AccountType,
  HouseholdSettings,
  PayerType,
  PaymentAccount,
} from '../types/ledger';

interface AccountManagerProps {
  settings: HouseholdSettings;
  onAddAccount: (payload: Omit<PaymentAccount, 'id'>) => Promise<PaymentAccount>;
  onUpdateAccount: (
    id: string,
    payload: Omit<PaymentAccount, 'id'>
  ) => Promise<PaymentAccount>;
  onDeleteAccount: (id: string) => Promise<void>;
}

const PRESET_ACCOUNTS: Array<{
  name: string;
  accountType: AccountType;
}> = [
  { name: '中国银行信用卡', accountType: 'credit_card' },
  { name: '中信储蓄卡', accountType: 'debit_card' },
  { name: '招商银行信用卡', accountType: 'credit_card' },
  { name: '共同生活储蓄卡', accountType: 'debit_card' },
];

export function AccountManager({
  settings,
  onAddAccount,
  onUpdateAccount,
  onDeleteAccount,
}: AccountManagerProps) {
  const [name, setName] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('credit_card');
  const [owner, setOwner] = useState<PayerType>('A');
  const [lastFour, setLastFour] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Inline edit state for existing accounts
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState<AccountType>('credit_card');
  const [editOwner, setEditOwner] = useState<PayerType>('A');
  const [editLastFour, setEditLastFour] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('请填写账户或银行卡名称。');
      return;
    }
    setSubmitting(true);
    try {
      await onAddAccount({
        name: name.trim(),
        accountType,
        owner,
        lastFour: lastFour.trim() ? lastFour.trim().slice(-4) : undefined,
      });
      setName('');
      setLastFour('');
    } catch (err) {
      setError(err instanceof Error ? err.message : '添加账户失败');
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (acc: PaymentAccount) => {
    setEditingId(acc.id);
    setEditName(acc.name);
    setEditType(acc.accountType === 'shared_account' ? 'other' : acc.accountType);
    setEditOwner(acc.owner);
    setEditLastFour(acc.lastFour || '');
    setEditError('');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditError('');
  };

  const handleSaveEdit = async (id: string) => {
    setEditError('');
    if (!editName.trim()) {
      setEditError('请填写账户或银行卡名称。');
      return;
    }
    setEditSaving(true);
    try {
      await onUpdateAccount(id, {
        name: editName.trim(),
        accountType: editType,
        owner: editOwner,
        lastFour: editLastFour.trim() ? editLastFour.trim().slice(-4) : undefined,
      });
      setEditingId(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : '修改账户失败');
    } finally {
      setEditSaving(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-6 space-y-5">
      <div>
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          付款账户与银行卡管理
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          记录家庭日常使用的银行卡或共同账户（例如中国银行信用卡、中信储蓄卡），并明确储存账户归属人，记账时可配合微信支付或支付宝直接选用。
        </p>
      </div>

      {/* Add Account Form */}
      <form
        onSubmit={handleSubmit}
        className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md space-y-3"
      >
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400">快速填入常用卡：</span>
          {PRESET_ACCOUNTS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              onClick={() => {
                setName(preset.name);
                setAccountType(preset.accountType);
                if (preset.name.includes('共同')) {
                  setOwner('shared');
                }
              }}
              className="px-2 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded hover:border-slate-400 dark:hover:border-slate-500 text-slate-700 dark:text-slate-200"
            >
              {preset.name}
            </button>
          ))}
        </div>

        {error && (
          <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded px-3 py-2">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label
              htmlFor="account-name-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              账户 / 银行卡名称
            </label>
            <input
              id="account-name-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="如：中国银行信用卡"
              className="w-full px-3 py-2 text-base sm:text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
            />
          </div>

          <div>
            <label
              htmlFor="account-type-select"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              账户类型
            </label>
            <select
              id="account-type-select"
              value={accountType}
              onChange={(e) => setAccountType(e.target.value as AccountType)}
              className="w-full px-3 py-2 text-base sm:text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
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
              htmlFor="account-owner-select"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              账户归属（谁的账户）
            </label>
            <select
              id="account-owner-select"
              value={owner}
              onChange={(e) => setOwner(e.target.value as PayerType)}
              className="w-full px-3 py-2 text-base sm:text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
            >
              <option value="A">{settings.partnerA.name}</option>
              <option value="B">{settings.partnerB.name}</option>
              <option value="shared">共同账户</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="account-last4-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              卡号后四位（可选）
            </label>
            <div className="flex items-center gap-2">
              <input
                id="account-last4-input"
                type="text"
                maxLength={4}
                value={lastFour}
                onChange={(e) => setLastFour(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="如 8821"
                className="w-full px-3 py-2 text-base sm:text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md font-mono-num"
              />
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-md hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{submitting ? '添加中' : '添加账户'}</span>
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Saved Accounts List */}
      {settings.accounts.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-md px-4">
          暂未添加银行卡或专属账户。上方可随时添加「中国银行信用卡」「中信储蓄卡」等账户，并在记一笔时直接选用。
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {settings.accounts.map((acc) => {
            const typeMeta = getAccountTypeMeta(acc.accountType);
            const ownerLabel = getPayerLabel(acc.owner, settings);
            const isEditing = editingId === acc.id;

            if (isEditing) {
              return (
                <div
                  key={acc.id}
                  className="p-3.5 border border-slate-400 dark:border-slate-600 rounded-md bg-slate-50 dark:bg-slate-800 space-y-2.5 sm:col-span-2 lg:col-span-1"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-100">
                    <span>编辑银行卡 / 账户</span>
                    <button
                      type="button"
                      onClick={cancelEdit}
                      aria-label="取消编辑账户"
                      className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {editError && (
                    <div className="text-[11px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded px-2 py-1">
                      {editError}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <div className="col-span-2">
                      <label
                        htmlFor={`edit-acc-name-${acc.id}`}
                        className="block text-[11px] text-slate-600 dark:text-slate-400 mb-0.5"
                      >
                        账户名称
                      </label>
                      <input
                        id={`edit-acc-name-${acc.id}`}
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`edit-acc-type-${acc.id}`}
                        className="block text-[11px] text-slate-600 dark:text-slate-400 mb-0.5"
                      >
                        类型
                      </label>
                      <select
                        id={`edit-acc-type-${acc.id}`}
                        value={editType}
                        onChange={(e) => setEditType(e.target.value as AccountType)}
                        className="w-full px-2 py-1.5 text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded"
                      >
                        {ACCOUNT_TYPES.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor={`edit-acc-owner-${acc.id}`}
                        className="block text-[11px] text-slate-600 dark:text-slate-400 mb-0.5"
                      >
                        归属人
                      </label>
                      <select
                        id={`edit-acc-owner-${acc.id}`}
                        value={editOwner}
                        onChange={(e) => setEditOwner(e.target.value as PayerType)}
                        className="w-full px-2 py-1.5 text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded"
                      >
                        <option value="A">{settings.partnerA.name}</option>
                        <option value="B">{settings.partnerB.name}</option>
                        <option value="shared">共同账户</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor={`edit-acc-last4-${acc.id}`}
                        className="block text-[11px] text-slate-600 dark:text-slate-400 mb-0.5"
                      >
                        卡号后四位
                      </label>
                      <input
                        id={`edit-acc-last4-${acc.id}`}
                        type="text"
                        maxLength={4}
                        value={editLastFour}
                        onChange={(e) =>
                          setEditLastFour(e.target.value.replace(/\D/g, '').slice(0, 4))
                        }
                        placeholder="留空则无"
                        className="w-full px-2.5 py-1.5 text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded font-mono-num"
                      />
                    </div>

                    <div className="flex items-end justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={cancelEdit}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-700"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        disabled={editSaving}
                        onClick={() => void handleSaveEdit(acc.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50"
                      >
                        <Check className="w-3 h-3" />
                        <span>{editSaving ? '保存中' : '保存'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={acc.id}
                className="p-3.5 border border-slate-200 dark:border-slate-700 rounded-md flex items-start justify-between gap-3 bg-white dark:bg-slate-800/50"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    <CreditCard className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                    <span className="truncate">{acc.name}</span>
                    {acc.lastFour && (
                      <span className="text-xs font-normal text-slate-400 dark:text-slate-500 font-mono-num">
                        ({acc.lastFour})
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                    <span>
                      {typeMeta.icon} {typeMeta.label}
                    </span>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="text-slate-700 dark:text-slate-300 font-medium">
                      归属：{ownerLabel}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEdit(acc)}
                    aria-label={`编辑账户 ${acc.name}`}
                    title="编辑银行卡或账户"
                    className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteAccount(acc.id)}
                    aria-label={`删除账户 ${acc.name}`}
                    title="删除账户"
                    className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

