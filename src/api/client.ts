import type {
  ExpenseRecord,
  HouseholdSettings,
  IncomeRecord,
} from '../types/ledger';
import type { ExportGranularity } from '../utils/finance';

export const ledgerApi = {
  exportXlsx: async (payload: {
    granularity: ExportGranularity;
    target: string;
    chartPngBase64: string;
    expenses: ExpenseRecord[];
    incomes: IncomeRecord[];
    settings: HouseholdSettings;
  }): Promise<Blob> => {
    const res = await fetch('/api/export/xlsx', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || '导出 Excel 失败');
    }
    return res.blob();
  },
};
