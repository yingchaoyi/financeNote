import { useState } from 'react';
import { Check, Pencil, Plus, RotateCcw, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import {
  DEFAULT_CUSTOM_CATEGORIES,
  DEFAULT_PURCHASE_SOURCES,
  getEffectiveCategories,
  getEffectivePurchaseSources,
} from '../utils/finance';
import type {
  CustomMajorCategory,
  HouseholdSettings,
  MajorCategory,
} from '../types/ledger';

interface CategorySourceManagerProps {
  settings: HouseholdSettings;
  onSaveSettings: (next: Partial<HouseholdSettings>) => Promise<void>;
}

const STAT_GROUP_BADGES: Record<
  MajorCategory,
  { label: string; className: string }
> = {
  daily: {
    label: '归入日常消费',
    className: 'bg-teal-50 text-teal-700 border-teal-200',
  },
  fixed: {
    label: '归入固定周期',
    className: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  durable: {
    label: '归入一次性耐用品',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

const ICON_OPTIONS = ['🏷️', '🛒', '🏠', '🛋️', '🐾', '🎮', '✈️', '📚', '🎁', '🚗'];

export function CategorySourceManager({
  settings,
  onSaveSettings,
}: CategorySourceManagerProps) {
  const categories = getEffectiveCategories(settings);
  const purchaseSources = getEffectivePurchaseSources(settings);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // New major category form
  const [newMajorLabel, setNewMajorLabel] = useState('');
  const [newMajorStatGroup, setNewMajorStatGroup] = useState<MajorCategory>('daily');
  const [newMajorIcon, setNewMajorIcon] = useState('🏷️');

  // Per-category subcategory draft & inline category editing
  const [subInputs, setSubInputs] = useState<Record<string, string>>({});
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatLabel, setEditCatLabel] = useState('');
  const [editCatIcon, setEditCatIcon] = useState('🏷️');
  const [editCatStatGroup, setEditCatStatGroup] = useState<MajorCategory>('daily');

  // New purchase source input
  const [newSourceInput, setNewSourceInput] = useState('');

  const persistCategories = async (nextCategories: CustomMajorCategory[]) => {
    setError('');
    setBusy(true);
    try {
      await onSaveSettings({ customCategories: nextCategories });
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存分类设置失败');
    } finally {
      setBusy(false);
    }
  };

  const persistSources = async (nextSources: string[]) => {
    setError('');
    setBusy(true);
    try {
      await onSaveSettings({ purchaseSources: nextSources });
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存购买平台来源失败');
    } finally {
      setBusy(false);
    }
  };

  const handleAddMajorCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = newMajorLabel.trim().slice(0, 40);
    if (!label) {
      setError('请填写要新增的支出大类名称。');
      return;
    }
    if (categories.some((c) => c.label === label || c.shortLabel === label)) {
      setError(`已存在名为「${label}」的支出大类。`);
      return;
    }
    const id = `cat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const next: CustomMajorCategory[] = [
      ...categories,
      {
        id,
        statGroup: newMajorStatGroup,
        icon: newMajorIcon || '🏷️',
        label,
        shortLabel: label,
        subCategories: ['其他'],
      },
    ];
    await persistCategories(next);
    setNewMajorLabel('');
  };

  const handleDeleteMajorCategory = async (catId: string) => {
    if (categories.length <= 1) {
      setError('至少需要保留 1 个支出大类。');
      return;
    }
    const next = categories.filter((c) => c.id !== catId);
    await persistCategories(next);
  };

  const handleSaveCategoryMeta = async (catId: string) => {
    const clean = editCatLabel.trim().slice(0, 60);
    if (!clean) {
      setError('支出大类名称不能为空。');
      return;
    }
    const next = categories.map((c) =>
      c.id === catId
        ? {
            ...c,
            icon: editCatIcon || '🏷️',
            statGroup: editCatStatGroup,
            label: clean,
            shortLabel: clean.slice(0, 40),
          }
        : c
    );
    await persistCategories(next);
    setEditingCatId(null);
  };

  const handleAddSubCategory = async (catId: string) => {
    const raw = (subInputs[catId] || '').trim().slice(0, 40);
    if (!raw) {
      setError('请输入要添加的细分分类名称。');
      return;
    }
    const target = categories.find((c) => c.id === catId);
    if (!target) return;
    if (target.subCategories.includes(raw)) {
      setError(`「${target.shortLabel}」下已存在细分分类「${raw}」。`);
      return;
    }
    const next = categories.map((c) =>
      c.id === catId
        ? { ...c, subCategories: [...c.subCategories, raw] }
        : c
    );
    await persistCategories(next);
    setSubInputs((prev) => ({ ...prev, [catId]: '' }));
  };

  const handleDeleteSubCategory = async (catId: string, sub: string) => {
    const target = categories.find((c) => c.id === catId);
    if (!target) return;
    if (target.subCategories.length <= 1) {
      setError(`「${target.shortLabel}」下至少保留 1 个细分分类。`);
      return;
    }
    const next = categories.map((c) =>
      c.id === catId
        ? { ...c, subCategories: c.subCategories.filter((item) => item !== sub) }
        : c
    );
    await persistCategories(next);
  };

  const handleResetCategories = async () => {
    await persistCategories(
      DEFAULT_CUSTOM_CATEGORIES.map((c) => ({
        ...c,
        subCategories: [...c.subCategories],
      }))
    );
  };

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newSourceInput.trim().slice(0, 40);
    if (!clean) {
      setError('请输入要添加的购买平台来源名称。');
      return;
    }
    if (clean === '无来源') {
      setError('「无来源」为系统保留选项，无需手动添加。');
      return;
    }
    if (purchaseSources.includes(clean)) {
      setError(`平台来源「${clean}」已存在。`);
      return;
    }
    await persistSources([...purchaseSources, clean]);
    setNewSourceInput('');
  };

  const handleDeleteSource = async (source: string) => {
    await persistSources(purchaseSources.filter((s) => s !== source));
  };

  const handleResetSources = async () => {
    await persistSources([...DEFAULT_PURCHASE_SOURCES]);
  };

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="px-4 py-2.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md flex items-center justify-between gap-2"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError('')}
            aria-label="关闭提示"
            className="text-red-500 hover:text-red-800"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Section A: Custom Expense Major Categories & Sub-Categories */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Tag className="w-4 h-4 text-slate-600" />
              <span>支出大类与细分分类自定义管理</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              可自由增删记账时的「支出大类」与对应「细分分类」下拉选项；每个大类可选择统计归属维度，确保日常成本与耐用品分离核算依然准确。
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleResetCategories()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>恢复默认分类</span>
          </button>
        </div>

        <div className="space-y-4">
          {categories.map((cat) => {
            const badge = STAT_GROUP_BADGES[cat.statGroup];
            const isEditing = editingCatId === cat.id;

            return (
              <div
                key={cat.id}
                className="border border-slate-200 rounded-md p-4 space-y-3 bg-slate-50/40"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    {!isEditing && (
                      <span className="text-base" aria-hidden="true">
                        {cat.icon}
                      </span>
                    )}
                    {isEditing ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <select
                          value={editCatIcon}
                          onChange={(e) => setEditCatIcon(e.target.value)}
                          aria-label="编辑大类图标"
                          className="px-2 py-1 text-xs bg-white border border-slate-300 rounded"
                        >
                          {ICON_OPTIONS.map((ic) => (
                            <option key={ic} value={ic}>
                              {ic}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={editCatLabel}
                          maxLength={60}
                          onChange={(e) => setEditCatLabel(e.target.value)}
                          aria-label="编辑支出大类名称"
                          className="px-2.5 py-1 text-xs bg-white border border-slate-300 rounded"
                        />
                        <select
                          value={editCatStatGroup}
                          onChange={(e) =>
                            setEditCatStatGroup(e.target.value as MajorCategory)
                          }
                          aria-label="编辑大类统计归属维度"
                          className="px-2 py-1 text-xs bg-white border border-slate-300 rounded"
                        >
                          <option value="daily">归入日常消费</option>
                          <option value="fixed">归入固定周期</option>
                          <option value="durable">归入一次性耐用品</option>
                        </select>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSaveCategoryMeta(cat.id)}
                          aria-label="保存大类设置"
                          className="p-1 text-white bg-slate-900 rounded hover:bg-slate-800 disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCatId(null)}
                          aria-label="取消编辑大类"
                          className="p-1 text-slate-500 bg-white border border-slate-300 rounded hover:bg-slate-100"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <h3 className="text-sm font-semibold text-slate-900">
                          {cat.label}
                        </h3>
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 rounded border ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {!isEditing && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setEditingCatId(cat.id);
                          setEditCatLabel(cat.label);
                          setEditCatIcon(cat.icon);
                          setEditCatStatGroup(cat.statGroup);
                        }}
                        aria-label={`编辑大类 ${cat.shortLabel}`}
                        title="修改大类名称、图标或统计归属"
                        className="p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded disabled:opacity-40"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy || categories.length <= 1}
                      onClick={() => void handleDeleteMajorCategory(cat.id)}
                      aria-label={`删除大类 ${cat.shortLabel}`}
                      title={
                        categories.length <= 1
                          ? '至少需保留 1 个支出大类'
                          : '删除该支出大类'
                      }
                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Subcategories list */}
                <div className="flex flex-wrap gap-2">
                  {cat.subCategories.map((sub) => (
                    <span
                      key={sub}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-white border border-slate-200 rounded text-slate-700"
                    >
                      <span>{sub}</span>
                      <button
                        type="button"
                        disabled={busy || cat.subCategories.length <= 1}
                        onClick={() => void handleDeleteSubCategory(cat.id, sub)}
                        aria-label={`删除细分分类 ${sub}`}
                        title={
                          cat.subCategories.length <= 1
                            ? '每个大类下至少保留 1 个细分分类'
                            : `删除 ${sub}`
                        }
                        className="text-slate-400 hover:text-red-600 disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>

                {/* Add subcategory row */}
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    maxLength={40}
                    value={subInputs[cat.id] || ''}
                    onChange={(e) =>
                      setSubInputs((prev) => ({
                        ...prev,
                        [cat.id]: e.target.value,
                      }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleAddSubCategory(cat.id);
                      }
                    }}
                    placeholder={`为「${cat.shortLabel}」新增细分分类...`}
                    aria-label={`为 ${cat.shortLabel} 新增细分分类`}
                    className="flex-1 max-w-xs px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAddSubCategory(cat.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>添加细分</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Add New Major Category Form */}
        <form
          onSubmit={handleAddMajorCategory}
          className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-3"
        >
          <div className="text-xs font-semibold text-slate-800">新增支出大类</div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="new-major-icon"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                图标
              </label>
              <select
                id="new-major-icon"
                value={newMajorIcon}
                onChange={(e) => setNewMajorIcon(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md"
              >
                {ICON_OPTIONS.map((ic) => (
                  <option key={ic} value={ic}>
                    {ic}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-4">
              <label
                htmlFor="new-major-label"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                大类名称
              </label>
              <input
                id="new-major-label"
                type="text"
                maxLength={40}
                value={newMajorLabel}
                onChange={(e) => setNewMajorLabel(e.target.value)}
                placeholder="例如：宠物养育 / 娱乐旅行"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
              />
            </div>

            <div className="sm:col-span-4">
              <label
                htmlFor="new-major-stat"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                统计归属维度
              </label>
              <select
                id="new-major-stat"
                value={newMajorStatGroup}
                onChange={(e) =>
                  setNewMajorStatGroup(e.target.value as MajorCategory)
                }
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
              >
                <option value="daily">归入日常消费（计入月度生活预算）</option>
                <option value="fixed">归入固定及周期支出（计入固定预算）</option>
                <option value="durable">归入一次性耐用品（独立剥离统计）</option>
              </select>
            </div>

            <div className="sm:col-span-2 flex items-end">
              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>添加大类</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Section B: Optional Purchase Platform Source Management */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-slate-600" />
              <span>购买平台来源自定义管理</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              记录消费时「购买平台来源」为非必选项；不选或下拉选回「无来源」时，将自动标记为「无来源」。默认已预置小红书、京东、淘宝、天猫、拼多多、闲鱼。
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleResetSources()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>恢复默认来源</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <span className="inline-flex items-center px-2.5 py-1 text-xs bg-slate-100 border border-slate-200 rounded text-slate-500">
            无来源（默认/可回退）
          </span>
          {purchaseSources.map((src) => (
            <span
              key={src}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-white border border-slate-300 rounded text-slate-800"
            >
              <span>{src}</span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDeleteSource(src)}
                aria-label={`删除来源 ${src}`}
                title={`删除 ${src}`}
                className="text-slate-400 hover:text-red-600 disabled:opacity-40"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>

        <form onSubmit={handleAddSource} className="flex flex-wrap items-center gap-2 pt-1">
          <input
            type="text"
            maxLength={40}
            value={newSourceInput}
            onChange={(e) => setNewSourceInput(e.target.value)}
            placeholder="新增购买平台，如：抖音 / 唯品会 / 山姆 / 盒马"
            aria-label="新增购买平台来源"
            className="flex-1 min-w-[220px] max-w-sm px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
          />
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>添加平台来源</span>
          </button>
        </form>
      </div>
    </div>
  );
}
