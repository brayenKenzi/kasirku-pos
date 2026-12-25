import { todayIso } from './format';

export type ExcelColumnType = 'text' | 'number' | 'currency' | 'percent';

export interface ExcelColumn {
  header: string;
  key: string;
  type?: ExcelColumnType;
  align?: 'left' | 'center' | 'right';
  minWidth?: number;
}

export interface ExportExcelOptions {
  filename: string;
  storeName: string;
  reportTitle: string;
  period?: string;
  sheetName?: string;
  columns: ExcelColumn[];
  rows: Record<string, string | number | null | undefined>[];
  totals?: Record<string, string | number>;
}

const TEAL_DARK = 'FF0F766E';
const TEAL_HEADER = 'FF0D9488';
const TEAL_TOTAL_BG = 'FFCCFBF1';
const ZEBRA_BG = 'FFF8FAFC';
const BORDER_COLOR = 'FFE2E8F0';
const SLATE_TEXT = 'FF475569';

export async function exportStyledExcel(opts: ExportExcelOptions): Promise<void> {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.creator = opts.storeName || 'KasirKu';
  wb.created = new Date();

  const safeSheet = (opts.sheetName || opts.reportTitle || 'Laporan').replace(/[\\/?*[\]]/g, '').slice(0, 31);
  const ws = wb.addWorksheet(safeSheet, {
    views: [{ state: 'frozen', ySplit: 5 }],
  });

  const colCount = Math.max(1, opts.columns.length);
  const lastColLetter = ws.getColumn(colCount).letter;

  // Row 1: Store Name
  ws.mergeCells(`A1:${lastColLetter}1`);
  const r1 = ws.getCell('A1');
  r1.value = opts.storeName.toUpperCase();
  r1.font = { name: 'Calibri', size: 14, bold: true, color: { argb: TEAL_DARK } };
  r1.alignment = { vertical: 'middle', horizontal: 'left' };
  ws.getRow(1).height = 24;

  // Row 2: Report Title
  ws.mergeCells(`A2:${lastColLetter}2`);
  const r2 = ws.getCell('A2');
  r2.value = opts.reportTitle;
  r2.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } };
  r2.alignment = { vertical: 'middle', horizontal: 'left' };
  ws.getRow(2).height = 19;

  // Row 3: Period & Print Timestamp
  ws.mergeCells(`A3:${lastColLetter}3`);
  const r3 = ws.getCell('A3');
  const printTime = new Date().toLocaleString('id-ID');
  r3.value = `${opts.period ? `Periode: ${opts.period}  |  ` : ''}Dicetak: ${printTime}`;
  r3.font = { name: 'Calibri', size: 9, italic: true, color: { argb: SLATE_TEXT } };
  r3.alignment = { vertical: 'middle', horizontal: 'left' };
  ws.getRow(3).height = 16;

  // Row 4: Blank spacer
  ws.getRow(4).height = 8;

  // Row 5: Table Headers
  const headerRow = ws.getRow(5);
  headerRow.height = 26;
  opts.columns.forEach((col, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = col.header;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TEAL_HEADER } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: col.align || (col.type === 'currency' || col.type === 'number' || col.type === 'percent' ? 'right' : 'left'),
      wrapText: true,
    };
    cell.border = {
      top: { style: 'thin', color: { argb: TEAL_DARK } },
      bottom: { style: 'medium', color: { argb: TEAL_DARK } },
      left: { style: 'thin', color: { argb: TEAL_DARK } },
      right: { style: 'thin', color: { argb: TEAL_DARK } },
    };
  });

  // Data Rows
  const maxWidths = opts.columns.map((c) => Math.max(c.minWidth || 10, c.header.length + 4));

  opts.rows.forEach((rowData, rIdx) => {
    const row = ws.getRow(6 + rIdx);
    row.height = 20;
    const isEven = rIdx % 2 === 1;

    opts.columns.forEach((col, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      const raw = rowData[col.key] ?? '';
      cell.value = raw;
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF1E293B' } };
      if (isEven) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ZEBRA_BG } };
      }

      const align = col.align || (col.type === 'currency' || col.type === 'number' || col.type === 'percent' ? 'right' : 'left');
      cell.alignment = { vertical: 'middle', horizontal: align };

      if (col.type === 'currency' && typeof raw === 'number') {
        cell.numFmt = '"Rp "#,##0';
      } else if (col.type === 'number' && typeof raw === 'number') {
        cell.numFmt = '#,##0';
      } else if (col.type === 'percent' && typeof raw === 'number') {
        cell.numFmt = '0.0"%"';
      }

      cell.border = {
        top: { style: 'thin', color: { argb: BORDER_COLOR } },
        bottom: { style: 'thin', color: { argb: BORDER_COLOR } },
        left: { style: 'thin', color: { argb: BORDER_COLOR } },
        right: { style: 'thin', color: { argb: BORDER_COLOR } },
      };

      const strLen =
        col.type === 'currency' && typeof raw === 'number'
          ? `Rp ${raw.toLocaleString('id-ID')}`.length + 3
          : String(raw).length + 3;
      if (strLen > maxWidths[cIdx]) maxWidths[cIdx] = Math.min(48, strLen);
    });
  });

  // Optional Total Row
  if (opts.totals) {
    const totalRowIdx = 6 + opts.rows.length;
    const totalRow = ws.getRow(totalRowIdx);
    totalRow.height = 24;

    opts.columns.forEach((col, cIdx) => {
      const cell = totalRow.getCell(cIdx + 1);
      const val = opts.totals?.[col.key] ?? '';
      cell.value = val;
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TEAL_TOTAL_BG } };
      const align = col.align || (col.type === 'currency' || col.type === 'number' || col.type === 'percent' ? 'right' : 'left');
      cell.alignment = { vertical: 'middle', horizontal: align };

      if (col.type === 'currency' && typeof val === 'number') {
        cell.numFmt = '"Rp "#,##0';
      } else if (col.type === 'number' && typeof val === 'number') {
        cell.numFmt = '#,##0';
      } else if (col.type === 'percent' && typeof val === 'number') {
        cell.numFmt = '0.0"%"';
      }

      cell.border = {
        top: { style: 'medium', color: { argb: TEAL_DARK } },
        bottom: { style: 'double', color: { argb: TEAL_DARK } },
        left: { style: 'thin', color: { argb: TEAL_HEADER } },
        right: { style: 'thin', color: { argb: TEAL_HEADER } },
      };

      const strLen =
        col.type === 'currency' && typeof val === 'number'
          ? `Rp ${val.toLocaleString('id-ID')}`.length + 4
          : String(val).length + 4;
      if (strLen > maxWidths[cIdx]) maxWidths[cIdx] = Math.min(50, strLen);
    });
  }

  // Apply column widths
  opts.columns.forEach((_, idx) => {
    ws.getColumn(idx + 1).width = maxWidths[idx];
  });

  // Trigger download
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = opts.filename.endsWith('.xlsx') ? opts.filename : `${opts.filename}_${todayIso()}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}

export function getDatePresetRange(preset: 'today' | '7d' | 'month' | 'all'): { from: string; to: string } {
  const to = todayIso();
  const now = new Date();
  if (preset === 'today') return { from: to, to };
  if (preset === '7d') {
    const d = new Date();
    d.setDate(now.getDate() - 6);
    return { from: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, to };
  }
  if (preset === 'month') {
    return { from: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`, to };
  }
  return { from: '2020-01-01', to };
}
