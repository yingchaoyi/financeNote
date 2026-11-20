import { useEffect, useState } from 'react';
import { ShieldAlert, Unlock, X } from 'lucide-react';
import type { HouseholdSettings } from '../types/ledger';
import { formatCurrency } from '../utils/finance';

interface DualUnlockModalProps {
  open: boolean;
  recordTitle: string;
  recordAmount: number;
  settings: HouseholdSettings;
  onClose: () => void;
  onConfirmDualUnlock: (payload: {
    confirmA: boolean;
    confirmB: boolean;
    pinA?: string;
    pinB?: string;
  }) => Promise<void>;
}

export function DualUnlockModal({
  open,
  recordTitle,
  recordAmount,
  settings,
  onClose,
  onConfirmDualUnlock,
}: DualUnlockModalProps) {
  const [confirmA, setConfirmA] = useState(false);
  const [confirmB, setConfirmB] = useState(false);
  const [pinA, setPinA] = useState('');
  const [pinB, setPinB] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setConfirmA(false);
    setConfirmB(false);
    setPinA('');
    setPinB('');
    setError('');
    setSubmitting(false);
  }, [open]);

  if (!open) return null;

  const hasPinA = Boolean(settings.partnerA.pin?.trim());
  const hasPinB = Boolean(settings.partnerB.pin?.trim());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmA || !confirmB) {
      setError('必须由双方各自勾选确认，才可解除双方共锁状态。');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await onConfirmDualUnlock({
        confirmA,
        confirmB,
        pinA: hasPinA ? pinA : undefined,
        pinB: hasPinB ? pinB : undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '双人解锁失败，请核对口令。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 dark:bg-black/70 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dual-unlock-title"
    >
      <div className="bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-xl shadow-xl w-full max-w-md max-h-[92dvh] overflow-y-auto pb-[env(safe-area-inset-bottom,0px)] sm:pb-0">
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <h2 id="dual-unlock-title" className="text-base font-semibold">
              双人协同解锁验证
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭解锁弹窗"
            className="p-1.5 -mr-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
          <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
            <div className="text-xs text-slate-500 dark:text-slate-400">当前锁定记录</div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                {recordTitle}
              </span>
              <span className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100 shrink-0">
                {formatCurrency(recordAmount)}
              </span>
            </div>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            该消费记录已由双方共同确认上锁，任何单一方均无法直接修改或删除。请双方共同核对后分别确认解锁：
          </p>

          {error && (
            <div
              role="alert"
              className="px-3 py-2 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-md"
            >
              {error}
            </div>
          )}

          <div className="space-y-3">
            <div className="p-3.5 border border-slate-200 dark:border-slate-700 rounded-md space-y-2.5">
              <label className="flex items-center gap-2.5 text-sm font-medium text-slate-900 dark:text-slate-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmA}
                  onChange={(e) => setConfirmA(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-slate-900"
                />
                <span>{settings.partnerA.name} 同意解除锁定</span>
              </label>
              {hasPinA && (
                <div>
                  <label
                    htmlFor="unlock-pin-a"
                    className="block text-xs text-slate-500 dark:text-slate-400 mb-1"
                  >
                    请输入 {settings.partnerA.name} 解锁口令
                  </label>
                  <input
                    id="unlock-pin-a"
                    type="password"
                    value={pinA}
                    onChange={(e) => setPinA(e.target.value)}
                    placeholder="输入解锁 PIN"
                    className="w-full px-3 py-1.5 text-base sm:text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md font-mono-num"
                  />
                </div>
              )}
            </div>

            <div className="p-3.5 border border-slate-200 dark:border-slate-700 rounded-md space-y-2.5">
              <label className="flex items-center gap-2.5 text-sm font-medium text-slate-900 dark:text-slate-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmB}
                  onChange={(e) => setConfirmB(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-slate-900"
                />
                <span>{settings.partnerB.name} 同意解除锁定</span>
              </label>
              {hasPinB && (
                <div>
                  <label
                    htmlFor="unlock-pin-b"
                    className="block text-xs text-slate-500 dark:text-slate-400 mb-1"
                  >
                    请输入 {settings.partnerB.name} 解锁口令
                  </label>
                  <input
                    id="unlock-pin-b"
                    type="password"
                    value={pinB}
                    onChange={(e) => setPinB(e.target.value)}
                    placeholder="输入解锁 PIN"
                    className="w-full px-3 py-1.5 text-base sm:text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md font-mono-num"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg sm:rounded-md hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting || !confirmA || !confirmB}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 text-sm font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-lg sm:rounded-md hover:bg-slate-800 dark:hover:bg-white disabled:opacity-45"
            >
              <Unlock className="w-3.5 h-3.5" />
              <span>{submitting ? '验证中...' : '确认双方解锁'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
