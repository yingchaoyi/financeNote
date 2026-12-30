import { useEffect, useState } from 'react';
import { CheckCircle2, Cloud, Download, Trash2 } from 'lucide-react';
import type { HouseholdSettings, PaymentAccount } from '../types/ledger';
import type { HouseholdOption } from '../services/householdSelection';
import { AccountManager } from './AccountManager';
import { CategorySourceManager } from './CategorySourceManager';

interface SettingsViewProps {
  settings: HouseholdSettings;
  recordCount: number;
  isOwner: boolean;
  ownerEmail: string;
  activeHouseholdId?: string;
  availableHouseholds?: HouseholdOption[];
  onSwitchHousehold?: (householdId: string) => Promise<void>;
  onSaveSettings: (next: Partial<HouseholdSettings>) => Promise<void>;
  onAddAccount: (payload: Omit<PaymentAccount, 'id'>) => Promise<PaymentAccount>;
  onUpdateAccount: (
    id: string,
    payload: Omit<PaymentAccount, 'id'>
  ) => Promise<PaymentAccount>;
  onDeleteAccount: (id: string) => Promise<void>;
  onOpenExport: () => void;
  onClearAll: () => Promise<void>;
}

export function SettingsView({
  settings,
  recordCount,
  isOwner,
  ownerEmail,
  activeHouseholdId,
  availableHouseholds = [],
  onSwitchHousehold,
  onSaveSettings,
  onAddAccount,
  onUpdateAccount,
  onDeleteAccount,
  onOpenExport,
  onClearAll,
}: SettingsViewProps) {
  const [householdName, setHouseholdName] = useState(settings.householdName);
  const [moveInDate, setMoveInDate] = useState(settings.moveInDate);
  const [partnerEmail, setPartnerEmail] = useState(settings.partnerEmail || '');
  const [nameA, setNameA] = useState(settings.partnerA.name);
  const [pinA, setPinA] = useState(settings.partnerA.pin || '');
  const [nameB, setNameB] = useState(settings.partnerB.name);
  const [pinB, setPinB] = useState(settings.partnerB.pin || '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    setHouseholdName(settings.householdName);
    setMoveInDate(settings.moveInDate);
    setPartnerEmail(settings.partnerEmail || '');
    setNameA(settings.partnerA.name);
    setPinA(settings.partnerA.pin || '');
    setNameB(settings.partnerB.name);
    setPinB(settings.partnerB.pin || '');
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    try {
      await onSaveSettings({
        householdName: householdName.trim() || '双人共居账本',
        moveInDate,
        partnerEmail: partnerEmail.trim().toLowerCase(),
        partnerA: { id: 'A', name: nameA.trim() || '我', pin: pinA.trim() },
        partnerB: { id: 'B', name: nameB.trim() || '爱人', pin: pinB.trim() },
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-5 sm:space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              共居档案与双人锁定口令设置
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              所有设置均实时保存至云端数据库，刷新页面或重启项目均不会丢失。可为双方分别设置解锁口令（PIN）。
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded px-2.5 py-1">
            <Cloud className="w-3.5 h-3.5" />
            云端已同步
          </span>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="setting-household-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                账本名称
              </label>
              <input
                id="setting-household-name"
                type="text"
                value={householdName}
                onChange={(e) => setHouseholdName(e.target.value)}
                className="w-full px-3 py-2 text-base sm:text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
              />
            </div>
            <div>
              <label
                htmlFor="setting-movein-date"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                开始租房日期
              </label>
              <input
                id="setting-movein-date"
                type="date"
                value={moveInDate}
                onChange={(e) => setMoveInDate(e.target.value)}
                className="w-full px-3 py-2 text-base sm:text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md font-mono-num"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="setting-partner-email"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              伴侣 Google 邮箱（选填，用于两台设备各自登录共享同一云端账本）
            </label>
            <input
              id="setting-partner-email"
              type="email"
              value={partnerEmail}
              disabled={!isOwner}
              onChange={(e) => setPartnerEmail(e.target.value)}
              placeholder="例如：partner@gmail.com（若共用同一 Google 账号可留空）"
              className="w-full px-3 py-2 text-base sm:text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md disabled:bg-slate-100 dark:disabled:bg-slate-800/50 disabled:text-slate-500"
            />
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              账本创建者账号：
              <span className="font-mono-num text-slate-700 dark:text-slate-300">
                {ownerEmail}
              </span>
              {!isOwner && '（您当前通过伴侣共享权限访问此账本）'}
            </p>
          </div>

          {availableHouseholds.length > 1 && onSwitchHousehold && (
            <div className="p-3.5 rounded-md border border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/30 space-y-2">
              <div className="text-xs font-medium text-blue-900 dark:text-blue-200">
                检测到多个可访问的云端账本（可随时切换）
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {availableHouseholds.map((opt) => {
                  const isCurrent = opt.householdId === activeHouseholdId;
                  return (
                    <button
                      key={opt.householdId}
                      type="button"
                      disabled={isCurrent}
                      onClick={() => void onSwitchHousehold(opt.householdId)}
                      className={`text-left px-3 py-2 rounded-md border text-xs transition-colors ${
                        isCurrent
                          ? 'bg-white dark:bg-slate-900 border-blue-500 dark:border-blue-500 text-slate-900 dark:text-slate-100 cursor-default'
                          : 'bg-white/80 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-400 dark:hover:border-blue-500'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium truncate">
                          {opt.householdName}
                        </span>
                        <span
                          className={`shrink-0 text-[10px] px-1.5 py-0.5 rounded font-medium ${
                            opt.isOwner
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                              : 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {opt.isOwner ? '我的账本' : '伴侣共享'}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num truncate">
                        创建者：{opt.ownerEmail}
                        {isCurrent ? ' · 当前使用中' : ''}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="p-4 border border-slate-200 dark:border-slate-700 rounded-md space-y-3">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                成员 A 设置
              </div>
              <div>
                <label
                  htmlFor="setting-name-a"
                  className="block text-xs text-slate-600 dark:text-slate-400 mb-1"
                >
                  称呼 / 昵称
                </label>
                <input
                  id="setting-name-a"
                  type="text"
                  value={nameA}
                  onChange={(e) => setNameA(e.target.value)}
                  className="w-full px-3 py-1.5 text-base sm:text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
                />
              </div>
              <div>
                <label
                  htmlFor="setting-pin-a"
                  className="block text-xs text-slate-600 dark:text-slate-400 mb-1"
                >
                  双人解锁口令（留空表示仅需勾选确认）
                </label>
                <input
                  id="setting-pin-a"
                  type="password"
                  value={pinA}
                  disabled={!isOwner}
                  onChange={(e) => setPinA(e.target.value)}
                  placeholder="可选 4-8 位口令"
                  className="w-full px-3 py-1.5 text-base sm:text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md font-mono-num disabled:bg-slate-100 dark:disabled:bg-slate-800/50"
                />
              </div>
            </div>

            <div className="p-4 border border-slate-200 dark:border-slate-700 rounded-md space-y-3">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                成员 B 设置
              </div>
              <div>
                <label
                  htmlFor="setting-name-b"
                  className="block text-xs text-slate-600 dark:text-slate-400 mb-1"
                >
                  称呼 / 昵称
                </label>
                <input
                  id="setting-name-b"
                  type="text"
                  value={nameB}
                  onChange={(e) => setNameB(e.target.value)}
                  className="w-full px-3 py-1.5 text-base sm:text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
                />
              </div>
              <div>
                <label
                  htmlFor="setting-pin-b"
                  className="block text-xs text-slate-600 dark:text-slate-400 mb-1"
                >
                  双人解锁口令（留空表示仅需勾选确认）
                </label>
                <input
                  id="setting-pin-b"
                  type="password"
                  value={pinB}
                  disabled={!isOwner}
                  onChange={(e) => setPinB(e.target.value)}
                  placeholder="可选 4-8 位口令"
                  className="w-full px-3 py-1.5 text-base sm:text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md font-mono-num disabled:bg-slate-100 dark:disabled:bg-slate-800/50"
                />
              </div>
            </div>
          </div>

          <div className="pt-2 flex items-center justify-between gap-3">
            {saved ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                设置已保存至云端
              </span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-md hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50"
            >
              {saving ? '保存中...' : '保存设置'}
            </button>
          </div>
        </form>
      </div>

      {/* Custom Categories & Purchase Sources Manager */}
      <CategorySourceManager
        settings={settings}
        onSaveSettings={onSaveSettings}
      />

      {/* Payment Accounts Manager */}
      <AccountManager
        settings={settings}
        onAddAccount={onAddAccount}
        onUpdateAccount={onUpdateAccount}
        onDeleteAccount={onDeleteAccount}
      />

      {/* Data Export & Clear */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            数据导出与管理
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            当前共 {recordCount} 笔收支记录。支持按日/周/月/年及自定义周期导出 CSV 或含图表 Excel。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>导出报表 (CSV / Excel)</span>
          </button>

          {recordCount > 0 && !confirmClear && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 dark:text-red-400 bg-white dark:bg-slate-800 border border-red-200 dark:border-red-900/60 rounded-md hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>清空未锁定记录</span>
            </button>
          )}

          {confirmClear && (
            <button
              type="button"
              onClick={async () => {
                await onClearAll();
                setConfirmClear(false);
              }}
              className="px-3.5 py-2 text-xs font-medium text-white bg-red-600 rounded-md hover:bg-red-700 whitespace-nowrap"
            >
              确认清空未锁定记录
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
