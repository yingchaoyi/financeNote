import {
  BarChart3,
  BookOpenText,
  Cloud,
  LayoutDashboard,
  Lock,
  LogOut,
  PieChart,
  Settings,
  Users,
  X,
} from 'lucide-react';
import type { HouseholdSettings, PartnerId } from '../types/ledger';

export type NavTab = 'overview' | 'ledger' | 'annual' | 'budgets' | 'settings';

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
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: '月度总览', icon: LayoutDashboard },
  { id: 'ledger', label: '收支明细', icon: BookOpenText },
  { id: 'annual', label: '年度图表', icon: BarChart3 },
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
}: SidebarProps) {
  const content = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-slate-200 w-64 shrink-0">
      <div>
        <div className="flex items-center justify-between px-5 h-15 border-b border-slate-200">
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            栖居账本
          </span>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="关闭导航菜单"
            className="lg:hidden p-1.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Operator Switcher */}
        <div className="px-4 py-4 border-b border-slate-100">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 mb-2">
            <Users className="w-3.5 h-3.5" />
            <span>当前操作人身份</span>
          </div>
          <div
            className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md"
            role="group"
            aria-label="切换当前操作人"
          >
            <button
              type="button"
              onClick={() => onChangePartner('A')}
              className={`px-2 py-1.5 text-xs font-medium rounded transition-colors truncate ${
                activePartner === 'A'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {settings.partnerA.name}
            </button>
            <button
              type="button"
              onClick={() => onChangePartner('B')}
              className={`px-2 py-1.5 text-xs font-medium rounded transition-colors truncate ${
                activePartner === 'B'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {settings.partnerB.name}
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500 leading-relaxed">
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
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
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
      <div className="p-4 border-t border-slate-200 bg-slate-50/70 space-y-2.5 text-xs text-slate-600">
        <div className="font-medium text-slate-800 truncate">
          {settings.householdName}
        </div>
        <div className="flex items-center justify-between">
          <span>起租日</span>
          <span className="font-mono-num text-slate-800">{settings.moveInDate}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1">
            <Lock className="w-3 h-3 text-slate-500" />
            双方共锁保护
          </span>
          <span className="font-mono-num text-slate-800">
            {dualLockedTotal} / {totalRecordCount} 笔
          </span>
        </div>

        <div className="pt-2 border-t border-slate-200/80 space-y-1.5">
          <div className="flex items-center gap-1.5 text-emerald-700 font-medium">
            <Cloud className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{userEmail}</span>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded hover:bg-slate-100 hover:text-slate-900 transition-colors"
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
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
