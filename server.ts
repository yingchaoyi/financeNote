import ExcelJS from 'exceljs';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  calculatePaymentSummary,
  expandExpensesForStats,
  filterExpensesByGranularity,
  filterIncomesByGranularity,
  getChannelMeta,
  getExpenseIcon,
  getLockIcon,
  getPayerLabel,
  getPeriodLabel,
  getPurchaseSourceLabel,
  getWeekdayLabel,
  resolveExpenseAccountLabel,
  resolveExpenseMajorCategoryMeta,
  resolveExpensePayer,
  type ExportGranularity,
} from './src/utils/finance';
import type {
  ExpenseRecord,
  HouseholdSettings,
  IncomeRecord,
} from './src/types/ledger';

const app = express();
app.use(express.json({ limit: '10mb' }));

const FALLBACK_SETTINGS: HouseholdSettings = {
  householdName: '栖居小筑 · 租房共居账本',
  moveInDate: new Date().toISOString().slice(0, 10),
  partnerA: { id: 'A', name: '我' },
  partnerB: { id: 'B', name: '爱人' },
  accounts: [],
  budgets: {
    dailyBudget: 3200,
    fixedBudget: 5000,
    durableAnnualBudget: 25000,
    monthlyOverrides: {},
  },
};

// Stateless Excel (.xlsx) workbook export with icons, summary, filtered rows, and embedded chart PNG
app.post('/api/export/xlsx', async (req, res) => {
  try {
    const {
      granularity = 'month',
      target = '',
      chartPngBase64,
      expenses: rawExpenses = [],
      incomes: rawIncomes = [],
      settings: rawSettings,
    } = req.body as {
      granularity?: ExportGranularity;
      target?: string;
      chartPngBase64?: string;
      expenses?: ExpenseRecord[];
      incomes?: IncomeRecord[];
      settings?: HouseholdSettings;
    };

    const settings: HouseholdSettings = rawSettings || FALLBACK_SETTINGS;
    const expenses = filterExpensesByGranularity(
      Array.isArray(rawExpenses) ? rawExpenses : [],
      granularity,
      target
    );
    const incomes = filterIncomesByGranularity(
      Array.isArray(rawIncomes) ? rawIncomes : [],
      granularity,
      target
    );
    const periodLabel = getPeriodLabel(granularity, target);

    const statExpenses = expandExpensesForStats(expenses);
    const dailyTotal = statExpenses
      .filter((e) => resolveExpenseMajorCategoryMeta(e, settings).statGroup === 'daily')
      .reduce((s, e) => s + e.amount, 0);
    const fixedTotal = statExpenses
      .filter((e) => resolveExpenseMajorCategoryMeta(e, settings).statGroup === 'fixed')
      .reduce((s, e) => s + e.amount, 0);
    const durableTotal = statExpenses
      .filter((e) => resolveExpenseMajorCategoryMeta(e, settings).statGroup === 'durable')
      .reduce((s, e) => s + e.amount, 0);
    const routineTotal = dailyTotal + fixedTotal;
    const grandTotal = routineTotal + durableTotal;
    const incomeTotal = incomes.reduce((s, i) => s + i.amount, 0);
    const paymentSummary = calculatePaymentSummary(statExpenses, settings.accounts || []);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = settings.householdName;
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('消费明细与图表');

    sheet.columns = [
      { key: 'icon', width: 8 },
      { key: 'date', width: 13 },
      { key: 'weekday', width: 8 },
      { key: 'title', width: 32 },
      { key: 'major', width: 22 },
      { key: 'sub', width: 16 },
      { key: 'amount', width: 14 },
      { key: 'source', width: 16 },
      { key: 'payer', width: 15 },
      { key: 'channel', width: 16 },
      { key: 'account', width: 26 },
      { key: 'lock', width: 18 },
      { key: 'notes', width: 28 },
    ];

    const titleRow = sheet.addRow([
      `📊 ${settings.householdName} — 消费导出报表 (${periodLabel})`,
    ]);
    titleRow.font = { bold: true, size: 14 };
    sheet.mergeCells('A1:M1');

    sheet.addRow([
      '🛒 日常消费',
      dailyTotal,
      '🏠 固定周期',
      fixedTotal,
      '📌 日常维持合计(不含耐用品)',
      routineTotal,
      '🛋️ 一次性耐用品',
      durableTotal,
      '💳 总支出',
      grandTotal,
      '💰 周期收入',
      incomeTotal,
    ]);
    const summaryRow = sheet.getRow(2);
    summaryRow.font = { bold: true, size: 11 };

    sheet.addRow([
      `${settings.partnerA.name} 支付`,
      paymentSummary.paidByA,
      `${settings.partnerB.name} 支付`,
      paymentSummary.paidByB,
      '共同账户支付',
      paymentSummary.paidByShared,
    ]);
    sheet.addRow([]);

    if (chartPngBase64 && chartPngBase64.startsWith('data:image/png;base64,')) {
      const base64Data = chartPngBase64.replace(/^data:image\/png;base64,/, '');
      const imageId = workbook.addImage({
        base64: base64Data,
        extension: 'png',
      });
      sheet.addImage(imageId, {
        tl: { col: 0, row: 4 },
        ext: { width: 760, height: 348 },
      });
      for (let r = 0; r < 19; r++) {
        sheet.addRow([]);
      }
    }

    const headerRow = sheet.addRow([
      '图标',
      '日期',
      '星期',
      '消费项目',
      '支出大类',
      '细分分类',
      '金额(元)',
      '购买平台来源',
      '付款人',
      '支付渠道',
      '付款账户(含归属)',
      '锁定状态',
      '备注',
    ]);
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF0F172A' },
      };
      cell.alignment = { vertical: 'middle' };
    });

    for (const e of expenses) {
      const lockIcon = getLockIcon(e);
      const payerLabel = getPayerLabel(
        resolveExpensePayer(e, settings.accounts || []),
        settings
      );
      const chMeta = getChannelMeta(e.paymentChannel);
      const accountLabel = resolveExpenseAccountLabel(e, settings);
      const lockLabel =
        e.lockByA && e.lockByB
          ? '双方确认锁定'
          : e.lockByA
            ? `${settings.partnerA.name}单方锁`
            : e.lockByB
              ? `${settings.partnerB.name}单方锁`
              : '未锁定';

      if (e.isMerged) {
        const splitItems = Array.isArray(e.splitItems) ? e.splitItems : [];
        const parentRow = sheet.addRow([
          '📦',
          e.date,
          getWeekdayLabel(e.date),
          e.title,
          `📦 合单 (${splitItems.length} 笔明细)`,
          '合单汇总',
          e.amount,
          getPurchaseSourceLabel(e.purchaseSource),
          payerLabel,
          `${chMeta.icon} ${chMeta.label}`,
          accountLabel,
          `${lockIcon} ${lockLabel}`,
          e.notes || '',
        ]);
        parentRow.getCell(7).numFmt = '¥#,##0.00';
        parentRow.eachCell((cell) => {
          cell.font = { bold: true, color: { argb: 'FF1E293B' } };
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFF1F5F9' },
          };
        });

        for (const item of splitItems) {
          const childIcon = getExpenseIcon(
            {
              majorCategory: item.majorCategory,
              majorCategoryId: item.majorCategoryId,
              majorCategoryLabel: item.majorCategoryLabel,
              subCategory: item.subCategory,
            },
            settings
          );
          const childMajor = resolveExpenseMajorCategoryMeta(
            {
              majorCategory: item.majorCategory,
              majorCategoryId: item.majorCategoryId,
              majorCategoryLabel: item.majorCategoryLabel,
            },
            settings
          );
          const childRow = sheet.addRow([
            childIcon,
            e.date,
            getWeekdayLabel(e.date),
            `  ↳ ${item.title}`,
            `${childMajor.icon} ${childMajor.shortLabel}`,
            `${childIcon} ${item.subCategory}`,
            item.amount,
            getPurchaseSourceLabel(item.purchaseSource),
            payerLabel,
            `${chMeta.icon} ${chMeta.label}`,
            accountLabel,
            `${lockIcon} ${lockLabel}`,
            item.notes || '',
          ]);
          childRow.getCell(7).numFmt = '¥#,##0.00';
          childRow.eachCell((cell) => {
            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFFAFAFC' },
            };
          });
        }
        continue;
      }

      const icon = getExpenseIcon(e, settings);
      const majorMeta = resolveExpenseMajorCategoryMeta(e, settings);
      const sourceLabel = getPurchaseSourceLabel(e.purchaseSource);

      const row = sheet.addRow([
        icon,
        e.date,
        getWeekdayLabel(e.date),
        e.title,
        `${majorMeta.icon} ${majorMeta.shortLabel}`,
        `${icon} ${e.subCategory}`,
        e.amount,
        sourceLabel,
        payerLabel,
        `${chMeta.icon} ${chMeta.label}`,
        accountLabel,
        `${lockIcon} ${lockLabel}`,
        e.notes || '',
      ]);
      row.getCell(7).numFmt = '¥#,##0.00';
    }

    const incSheet = workbook.addWorksheet('周期收入记录');
    incSheet.columns = [
      { key: 'icon', width: 8 },
      { key: 'date', width: 13 },
      { key: 'weekday', width: 8 },
      { key: 'title', width: 32 },
      { key: 'category', width: 18 },
      { key: 'amount', width: 14 },
      { key: 'recipient', width: 16 },
      { key: 'lock', width: 18 },
      { key: 'notes', width: 28 },
    ];
    const incHeader = incSheet.addRow([
      '图标',
      '日期',
      '星期',
      '收入项目',
      '收入类型',
      '金额(元)',
      '归属账户',
      '锁定状态',
      '备注',
    ]);
    incHeader.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF0F172A' },
      };
    });
    for (const inc of incomes) {
      const lockIcon = getLockIcon(inc);
      const recipientLabel =
        inc.recipient === 'A'
          ? settings.partnerA.name
          : inc.recipient === 'B'
            ? settings.partnerB.name
            : '共同账户';
      const row = incSheet.addRow([
        '💰',
        inc.date,
        getWeekdayLabel(inc.date),
        inc.title,
        inc.category,
        inc.amount,
        recipientLabel,
        `${lockIcon} ${inc.lockByA && inc.lockByB ? '双方锁定' : inc.lockByA || inc.lockByB ? '单方锁定' : '未锁定'}`,
        inc.notes || '',
      ]);
      row.getCell(6).numFmt = '¥#,##0.00';
    }

    const buffer = await workbook.xlsx.writeBuffer();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="ledger_export_${granularity}_${(target || 'all').replace(/[^a-zA-Z0-9_-]/g, '_')}.xlsx"`
    );
    res.send(Buffer.from(buffer));
  } catch (err) {
    console.error('Excel export failed:', err);
    res.status(500).json({ error: '生成 Excel 表格失败，请重试。' });
  }
});

async function startServer() {
  const PORT = 3000;
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer();
