import {
  BarChart3,
  BookOpenText,
  Cloud,
  LayoutDashboard,
  Lock,
  LogOut,
  Moon,
  PieChart,
  Settings,
  Sun,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import type { HouseholdSettings, PartnerId } from '../types/ledger';

export type NavTab =
  | 'overview'
  | 'ledger'
  | 'annual'
  | 'utilities'
  | 'budgets'
  | 'settings';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  activePartner: PartnerId;
  onChangePartner: (partner: PartnerId) => void;
  settings: HouseholdSettings;
  dualLockedTotal: number;
  totalRecordCount: number;
  userEmail: string;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: '月度总览', icon: LayoutDashboard },
  { id: 'ledger', label: '收支明细', icon: BookOpenText },
  { id: 'annual', label: '年度图表', icon: BarChart3 },
  { id: 'utilities', label: '水电与能源', icon: TrendingUp },
  { id: 'budgets', label: '预算与账户', icon: PieChart },
  { id: 'settings', label: '共居设置', icon: Settings },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  activePartner,
  onChangePartner,
  settings,
  dualLockedTotal,
  totalRecordCount,
  userEmail,
  onSignOut,
  mobileOpen,
  onCloseMobile,
  theme,
  onToggleTheme,
}: SidebarProps) {
  const isDark = theme === 'dark';

  const content = (
    <div className="flex h-full flex-col justify-between bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 w-64 shrink-0 safe-top safe-bottom">
      <div>
        <div className="flex items-center justify-between px-5 h-15 border-b border-slate-200 dark:border-slate-800">
          <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
            栖居账本
          </span>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="关闭导航菜单"
            className="lg:hidden p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Operator Switcher */}
        <div className="px-4 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            <Users className="w-3.5 h-3.5" />
            <span>当前操作人身份</span>
          </div>
          <div
            className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md"
            role="group"
            aria-label="切换当前操作人"
          >
            <button
              type="button"
              onClick={() => onChangePartner('A')}
              className={`px-2 py-1.5 text-xs font-medium rounded transition-colors truncate ${
                activePartner === 'A'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {settings.partnerA.name}
            </button>
            <button
              type="button"
              onClick={() => onChangePartner('B')}
              className={`px-2 py-1.5 text-xs font-medium rounded transition-colors truncate ${
                activePartner === 'B'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {settings.partnerB.name}
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            双人各自确认上锁后，记录将受双方共锁保护，禁止单方面删除。
          </p>
        </div>

        {/* Navigation Links */}
        <nav className="px-3 py-4 space-y-1" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  onCloseMobile();
                }}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Household & Cloud Account Footer */}
      <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2.5 text-xs text-slate-600 dark:text-slate-400">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
            {settings.householdName}
          </span>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? '切换到浅色模式' : '切换到深色模式'}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0"
          >
            {isDark ? <Sun className="w-3 h-3 text-amber-400" /> : <Moon className="w-3 h-3" />}
            <span>{isDark ? '浅色' : '深色'}</span>
          </button>
        </div>

        <div className="flex items-center justify-between">
          <span>起租日</span>
          <span className="font-mono-num text-slate-800 dark:text-slate-200">
            {settings.moveInDate}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1">
            <Lock className="w-3 h-3 text-slate-500 dark:text-slate-400" />
            双方共锁保护
          </span>
          <span className="font-mono-num text-slate-800 dark:text-slate-200">
            {dualLockedTotal} / {totalRecordCount} 笔
          </span>
        </div>

        <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-1.5">
          <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
            <Cloud className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{userEmail}</span>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>退出云端账号</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0">{content}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50 dark:bg-black/70"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
