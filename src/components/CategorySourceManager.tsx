import { useEffect, useState } from 'react';
import {
  Check,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  ShoppingBag,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_CUSTOM_CATEGORIES,
  DEFAULT_PURCHASE_SOURCES,
  DEFAULT_STAT_DIMENSIONS,
  STAT_DIMENSION_COLORS,
  STAT_DIMENSION_ROLE_OPTIONS,
  getEffectiveCategories,
  getEffectivePurchaseSources,
  getEffectiveStatDimensions,
  resolveStatDimensionMeta,
} from '../utils/finance';
import type {
  CustomMajorCategory,
  HouseholdSettings,
  StatDimension,
  StatDimensionColorToken,
  StatDimensionRole,
} from '../types/ledger';

interface CategorySourceManagerProps {
  settings: HouseholdSettings;
  onSaveSettings: (next: Partial<HouseholdSettings>) => Promise<void>;
}

const ICON_OPTIONS = ['🏷️', '🛒', '🏠', '🛋️', '🐾', '🎮', '✈️', '📚', '🎁', '🚗'];

export function CategorySourceManager({
  settings,
  onSaveSettings,
}: CategorySourceManagerProps) {
  const dimensions = getEffectiveStatDimensions(settings);
  const categories = getEffectiveCategories(settings);
  const purchaseSources = getEffectivePurchaseSources(settings);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // New statistical dimension form
  const [newDimLabel, setNewDimLabel] = useState('');
  const [newDimRole, setNewDimRole] = useState<StatDimensionRole>('durable');
  const [newDimColor, setNewDimColor] = useState<StatDimensionColorToken>('rose');

  // Inline editing statistical dimension
  const [editingDimId, setEditingDimId] = useState<string | null>(null);
  const [editDimLabel, setEditDimLabel] = useState('');
  const [editDimRole, setEditDimRole] = useState<StatDimensionRole>('daily');
  const [editDimColor, setEditDimColor] = useState<StatDimensionColorToken>('teal');

  // New major category form
  const [newMajorLabel, setNewMajorLabel] = useState('');
  const [newMajorStatGroup, setNewMajorStatGroup] = useState<string>(
    dimensions[0]?.id || 'daily'
  );
  const [newMajorIcon, setNewMajorIcon] = useState('🏷️');

  // Keep newMajorStatGroup synced if its dimension was deleted
  useEffect(() => {
    if (!dimensions.some((d) => d.id === newMajorStatGroup)) {
      setNewMajorStatGroup(dimensions[0]?.id || 'daily');
    }
  }, [dimensions, newMajorStatGroup]);

  // Per-category subcategory draft & inline category editing
  const [subInputs, setSubInputs] = useState<Record<string, string>>({});
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatLabel, setEditCatLabel] = useState('');
  const [editCatIcon, setEditCatIcon] = useState('🏷️');
  const [editCatStatGroup, setEditCatStatGroup] = useState<string>(
    dimensions[0]?.id || 'daily'
  );

  // New purchase source input
  const [newSourceInput, setNewSourceInput] = useState('');

  const persistDimensions = async (
    nextDimensions: StatDimension[],
    nextCategories?: CustomMajorCategory[]
  ) => {
    setError('');
    setBusy(true);
    try {
      await onSaveSettings({
        statDimensions: nextDimensions,
        ...(nextCategories ? { customCategories: nextCategories } : {}),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存统计归属维度失败');
    } finally {
      setBusy(false);
    }
  };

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

  const handleAddDimension = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newDimLabel.trim().slice(0, 32);
    if (!cleanName) {
      setError('请填写要新增的统计归属维度名称。');
      return;
    }
    const shortLabel = cleanName.startsWith('归入') ? cleanName : `归入${cleanName}`;
    const roleHint =
      STAT_DIMENSION_ROLE_OPTIONS.find((r) => r.role === newDimRole)?.label || '';
    const fullLabel = `${shortLabel}（${roleHint.replace(/（.*?）/, '')}）`.slice(0, 60);

    if (
      dimensions.some(
        (d) =>
          d.shortLabel === shortLabel ||
          d.shortLabel === cleanName ||
          d.label === cleanName
      )
    ) {
      setError(`已存在名为「${cleanName}」的统计归属维度。`);
      return;
    }
    if (dimensions.length >= 20) {
      setError('最多支持创建 20 个统计归属维度。');
      return;
    }

    const id = `dim_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const next: StatDimension[] = [
      ...dimensions,
      {
        id,
        label: fullLabel,
        shortLabel,
        role: newDimRole,
        colorToken: newDimColor,
      },
    ];
    await persistDimensions(next);
    setNewDimLabel('');
    setNewMajorStatGroup(id);
  };

  const handleSaveDimension = async (dimId: string) => {
    const cleanName = editDimLabel.trim().slice(0, 40);
    if (!cleanName) {
      setError('统计归属维度名称不能为空。');
      return;
    }
    const shortLabel = cleanName.slice(0, 40);
    const roleHint =
      STAT_DIMENSION_ROLE_OPTIONS.find((r) => r.role === editDimRole)?.label || '';
    const fullLabel = cleanName.includes('（')
      ? cleanName.slice(0, 60)
      : `${shortLabel}（${roleHint.replace(/（.*?）/, '')}）`.slice(0, 60);

    const next = dimensions.map((d) =>
      d.id === dimId
        ? {
            ...d,
            label: fullLabel,
            shortLabel,
            role: editDimRole,
            colorToken: editDimColor,
          }
        : d
    );
    await persistDimensions(next);
    setEditingDimId(null);
  };

  const handleDeleteDimension = async (dimId: string) => {
    if (dimensions.length <= 1) {
      setError('至少需要保留 1 个统计归属维度。');
      return;
    }
    const remaining = dimensions.filter((d) => d.id !== dimId);
    const fallbackDimId = remaining[0].id;
    const reassignedCategories = categories.map((c) =>
      c.statGroup === dimId ? { ...c, statGroup: fallbackDimId } : c
    );
    await persistDimensions(remaining, reassignedCategories);
    if (editingDimId === dimId) setEditingDimId(null);
    if (newMajorStatGroup === dimId) setNewMajorStatGroup(fallbackDimId);
    if (editCatStatGroup === dimId) setEditCatStatGroup(fallbackDimId);
  };

  const handleResetDimensions = async () => {
    const defaultDims = DEFAULT_STAT_DIMENSIONS.map((d) => ({ ...d }));
    const validIds = new Set(defaultDims.map((d) => d.id));
    const fixedCategories = categories.map((c) =>
      validIds.has(c.statGroup) ? c : { ...c, statGroup: 'daily' }
    );
    await persistDimensions(defaultDims, fixedCategories);
    setEditingDimId(null);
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
    const targetDimId = dimensions.some((d) => d.id === newMajorStatGroup)
      ? newMajorStatGroup
      : dimensions[0]?.id || 'daily';
    const id = `cat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const next: CustomMajorCategory[] = [
      ...categories,
      {
        id,
        statGroup: targetDimId,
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
    const targetDimId = dimensions.some((d) => d.id === editCatStatGroup)
      ? editCatStatGroup
      : dimensions[0]?.id || 'daily';
    const next = categories.map((c) =>
      c.id === catId
        ? {
            ...c,
            icon: editCatIcon || '🏷️',
            statGroup: targetDimId,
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
    const defaultDims = DEFAULT_STAT_DIMENSIONS.map((d) => ({ ...d }));
    const mergedDims = [...dimensions];
    for (const defDim of defaultDims) {
      if (!mergedDims.some((d) => d.id === defDim.id)) {
        mergedDims.push(defDim);
      }
    }
    await onSaveSettings({
      statDimensions: mergedDims,
      customCategories: DEFAULT_CUSTOM_CATEGORIES.map((c) => ({
        ...c,
        subCategories: [...c.subCategories],
      })),
    });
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
    <div className="space-y-5 sm:space-y-6">
      {error && (
        <div
          role="alert"
          className="px-4 py-2.5 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-md flex items-center justify-between gap-2"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError('')}
            aria-label="关闭提示"
            className="text-red-500 hover:text-red-800 dark:hover:text-red-200"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Section A0: Customizable Statistical Attribution Dimensions */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Layers className="w-4 h-4 text-slate-600 dark:text-slate-400" />
              <span>统计归属维度管理</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              可自由增删与编辑「统计归属维度」（如宠物专项、兴趣爱好、旅行基金等），并指定每个维度的核算口径（计入生活预算、固定预算或独立剥离）。删除维度时，原关联大类会自动切换至首项保留维度。
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleResetDimensions()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>恢复默认维度</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {dimensions.map((dim) => {
            const colorMeta =
              STAT_DIMENSION_COLORS[dim.colorToken] || STAT_DIMENSION_COLORS.teal;
            const roleMeta = STAT_DIMENSION_ROLE_OPTIONS.find(
              (r) => r.role === dim.role
            );
            const usageCount = categories.filter(
              (c) => c.statGroup === dim.id
            ).length;
            const isEditing = editingDimId === dim.id;

            return (
              <div
                key={dim.id}
                className="border border-slate-200 dark:border-slate-700 rounded-md p-3.5 bg-slate-50/40 dark:bg-slate-800/40 flex flex-col justify-between gap-2.5"
              >
                {isEditing ? (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        maxLength={40}
                        value={editDimLabel}
                        onChange={(e) => setEditDimLabel(e.target.value)}
                        aria-label={`编辑维度 ${dim.shortLabel} 名称`}
                        className="px-2.5 py-1.5 text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded"
                      />
                      <select
                        value={editDimColor}
                        onChange={(e) =>
                          setEditDimColor(e.target.value as StatDimensionColorToken)
                        }
                        aria-label={`编辑维度 ${dim.shortLabel} 色系`}
                        className="px-2.5 py-1.5 text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded"
                      >
                        {(
                          Object.keys(STAT_DIMENSION_COLORS) as StatDimensionColorToken[]
                        ).map((token) => (
                          <option key={token} value={token}>
                            {STAT_DIMENSION_COLORS[token].label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <select
                      value={editDimRole}
                      onChange={(e) =>
                        setEditDimRole(e.target.value as StatDimensionRole)
                      }
                      aria-label={`编辑维度 ${dim.shortLabel} 核算口径`}
                      className="w-full px-2.5 py-1.5 text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded"
                    >
                      {STAT_DIMENSION_ROLE_OPTIONS.map((opt) => (
                        <option key={opt.role} value={opt.role}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingDimId(null)}
                        aria-label="取消编辑维度"
                        className="px-2.5 py-1 text-xs text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-700"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSaveDimension(dim.id)}
                        aria-label="保存维度设置"
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50"
                      >
                        <Check className="w-3 h-3" />
                        <span>保存</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 rounded border ${colorMeta.badgeClass}`}
                        >
                          {dim.shortLabel}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          关联 {usageCount} 个大类
                        </span>
                      </div>
                      <div className="text-xs text-slate-700 dark:text-slate-300 truncate">
                        {dim.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {roleMeta?.shortHint || '独立统计'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setEditingDimId(dim.id);
                          setEditDimLabel(dim.shortLabel);
                          setEditDimRole(dim.role);
                          setEditDimColor(dim.colorToken);
                        }}
                        aria-label={`编辑维度 ${dim.shortLabel}`}
                        title="修改维度名称、口径或颜色"
                        className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded disabled:opacity-40"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busy || dimensions.length <= 1}
                        onClick={() => void handleDeleteDimension(dim.id)}
                        aria-label={`删除维度 ${dim.shortLabel}`}
                        title={
                          dimensions.length <= 1
                            ? '至少需保留 1 个统计归属维度'
                            : '删除该统计归属维度'
                        }
                        className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Add New Statistical Dimension Form */}
        <form
          onSubmit={handleAddDimension}
          className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md space-y-3"
        >
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            新增统计归属维度
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label
                htmlFor="new-dim-label"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                维度名称
              </label>
              <input
                id="new-dim-label"
                type="text"
                maxLength={32}
                value={newDimLabel}
                onChange={(e) => setNewDimLabel(e.target.value)}
                placeholder="例如：宠物专项 / 自我提升 / 旅行基金"
                className="w-full px-3 py-2 text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
              />
            </div>

            <div className="sm:col-span-4">
              <label
                htmlFor="new-dim-role"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                核算口径（日常维持 / 独立剥离）
              </label>
              <select
                id="new-dim-role"
                value={newDimRole}
                onChange={(e) => setNewDimRole(e.target.value as StatDimensionRole)}
                className="w-full px-3 py-2 text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
              >
                {STAT_DIMENSION_ROLE_OPTIONS.map((opt) => (
                  <option key={opt.role} value={opt.role}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="new-dim-color"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                标签色系
              </label>
              <select
                id="new-dim-color"
                value={newDimColor}
                onChange={(e) =>
                  setNewDimColor(e.target.value as StatDimensionColorToken)
                }
                className="w-full px-2.5 py-2 text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
              >
                {(
                  Object.keys(STAT_DIMENSION_COLORS) as StatDimensionColorToken[]
                ).map((token) => (
                  <option key={token} value={token}>
                    {STAT_DIMENSION_COLORS[token].label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 flex items-end">
              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-md hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>添加维度</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Section A: Custom Expense Major Categories & Sub-Categories */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Tag className="w-4 h-4 text-slate-600 dark:text-slate-400" />
              <span>支出大类与细分分类自定义管理</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              可自由增删记账时的「支出大类」与对应「细分分类」下拉选项；每个大类可选择上方配置的任意统计归属维度。
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleResetCategories()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>恢复默认分类</span>
          </button>
        </div>

        <div className="space-y-4">
          {categories.map((cat) => {
            const dimMeta = resolveStatDimensionMeta(cat.statGroup, settings);
            const colorMeta =
              STAT_DIMENSION_COLORS[dimMeta.colorToken] || STAT_DIMENSION_COLORS.teal;
            const isEditing = editingCatId === cat.id;

            return (
              <div
                key={cat.id}
                className="border border-slate-200 dark:border-slate-700 rounded-md p-4 space-y-3 bg-slate-50/40 dark:bg-slate-800/40"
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
                          className="px-2 py-1 text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded"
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
                          className="px-2.5 py-1 text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded"
                        />
                        <select
                          value={editCatStatGroup}
                          onChange={(e) => setEditCatStatGroup(e.target.value)}
                          aria-label="编辑大类统计归属维度"
                          className="px-2 py-1 text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded"
                        >
                          {dimensions.map((dim) => (
                            <option key={dim.id} value={dim.id}>
                              {dim.shortLabel}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSaveCategoryMeta(cat.id)}
                          aria-label="保存大类设置"
                          className="p-1.5 text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCatId(null)}
                          aria-label="取消编辑大类"
                          className="p-1.5 text-slate-500 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-700"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {cat.label}
                        </h3>
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 rounded border ${colorMeta.badgeClass}`}
                        >
                          {dimMeta.shortLabel}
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
                          setEditCatStatGroup(
                            dimensions.some((d) => d.id === cat.statGroup)
                              ? cat.statGroup
                              : dimensions[0]?.id || 'daily'
                          );
                        }}
                        aria-label={`编辑大类 ${cat.shortLabel}`}
                        title="修改大类名称、图标或统计归属"
                        className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded disabled:opacity-40"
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
                      className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded disabled:opacity-30 disabled:cursor-not-allowed"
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
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200"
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
                        className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-30 disabled:cursor-not-allowed"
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
                    className="flex-1 min-w-0 max-w-xs px-3 py-1.5 text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAddSubCategory(cat.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap shrink-0"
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
          className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md space-y-3"
        >
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            新增支出大类
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="new-major-icon"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                图标
              </label>
              <select
                id="new-major-icon"
                value={newMajorIcon}
                onChange={(e) => setNewMajorIcon(e.target.value)}
                className="w-full px-2.5 py-2 text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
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
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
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
                className="w-full px-3 py-2 text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
              />
            </div>

            <div className="sm:col-span-4">
              <label
                htmlFor="new-major-stat"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                统计归属维度
              </label>
              <select
                id="new-major-stat"
                value={newMajorStatGroup}
                onChange={(e) => setNewMajorStatGroup(e.target.value)}
                className="w-full px-3 py-2 text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
              >
                {dimensions.map((dim) => (
                  <option key={dim.id} value={dim.id}>
                    {dim.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 flex items-end">
              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-md hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>添加大类</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Section B: Optional Purchase Platform Source Management */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-slate-600 dark:text-slate-400" />
              <span>购买平台来源自定义管理</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              记录消费时「购买平台来源」为非必选项；不选或下拉选回「无来源」时，将自动标记为「无来源」。默认已预置小红书、京东、淘宝、天猫、拼多多、闲鱼。
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleResetSources()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>恢复默认来源</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <span className="inline-flex items-center px-2.5 py-1 text-xs bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-500 dark:text-slate-400">
            无来源（默认/可回退）
          </span>
          {purchaseSources.map((src) => (
            <span
              key={src}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-200"
            >
              <span>{src}</span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDeleteSource(src)}
                aria-label={`删除来源 ${src}`}
                title={`删除 ${src}`}
                className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-40"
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
            className="flex-1 min-w-[200px] max-w-sm px-3 py-2 text-base sm:text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
          />
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-md hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>添加平台来源</span>
          </button>
        </form>
      </div>
    </div>
  );
}
