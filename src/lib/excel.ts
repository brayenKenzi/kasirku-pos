import { todayIso } from './format';
import type { Product, ProductUnit } from '../types/pos';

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

const IMPORT_HEADERS = [
  'Kode',
  'Nama Barang',
  'Kategori',
  'Stok',
  'Satuan',
  'Harga Beli',
  'Harga Jual',
  'Harga Grosir',
  'Min Qty Grosir',
  'Satuan Besar',
  'Isi Satuan Besar',
  'Harga Satuan Besar',
  'Suplier',
  'Lokasi',
];

export async function downloadProductImportTemplate(storeName: string): Promise<void> {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.creator = storeName || 'KasirKu';
  const ws = wb.addWorksheet('Template Barang', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const headerRow = ws.addRow(IMPORT_HEADERS);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TEAL_HEADER } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'thin', color: { argb: BORDER_COLOR } },
      bottom: { style: 'thin', color: { argb: BORDER_COLOR } },
      left: { style: 'thin', color: { argb: BORDER_COLOR } },
      right: { style: 'thin', color: { argb: BORDER_COLOR } },
    };
  });

  ws.addRow([
    '8991009901',
    'BERAS PREMIUM 1 KG',
    'SEMBAKO',
    25.5,
    'KG',
    13000,
    15500,
    14800,
    10,
    'KARUNG',
    25,
    360000,
    'PT Sumber Pangan',
    'Rak S-1',
  ]);
  ws.addRow([
    '8991009902',
    'INDOMIE SOTO MIE 70G',
    'MAKANAN',
    80,
    'PCS',
    2700,
    3500,
    3100,
    10,
    'DUS',
    40,
    120000,
    'PT Indofood Distribusi',
    'Rak B-2',
  ]);

  const widths = [16, 28, 16, 10, 10, 13, 13, 13, 14, 14, 16, 18, 22, 12];
  widths.forEach((w, idx) => {
    ws.getColumn(idx + 1).width = w;
  });

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Template_Import_Barang_KasirKu.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function parseProductsFromExcel(file: File): Promise<Omit<Product, 'id'>[]> {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const arrayBuf = await file.arrayBuffer();
  await wb.xlsx.load(arrayBuf);
  const ws = wb.worksheets[0];
  if (!ws) return [];

  const getCellText = (row: import('exceljs').Row, col: number): string => {
    const val = row.getCell(col).value;
    if (val === null || val === undefined) return '';
    if (typeof val === 'object' && 'result' in val && val.result !== undefined) {
      return String(val.result).trim();
    }
    if (typeof val === 'object' && 'text' in val && val.text !== undefined) {
      return String(val.text).trim();
    }
    return String(val).trim();
  };

  const toNum = (s: string, fallback = 0): number => {
    const cleaned = s.replace(/[^0-9.,-]/g, '').replace(',', '.');
    const n = Number(cleaned);
    return isNaN(n) ? fallback : n;
  };

  const results: Omit<Product, 'id'>[] = [];
  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const kode = getCellText(row, 1);
    const nama = getCellText(row, 2);
    if (!kode || !nama) return;

    const kategori = (getCellText(row, 3) || 'LAINNYA').toUpperCase();
    const stok = Math.max(0, toNum(getCellText(row, 4), 0));
    const satuan = (getCellText(row, 5) || 'PCS').toUpperCase();
    const hargaBeli = Math.max(0, Math.round(toNum(getCellText(row, 6), 0)));
    const hargaJual = Math.max(0, Math.round(toNum(getCellText(row, 7), 0)));
    const hargaGrosir = Math.round(toNum(getCellText(row, 8), 0)) || undefined;
    const minQtyGrosir = Math.round(toNum(getCellText(row, 9), 0)) || undefined;
    const satuanBesar = getCellText(row, 10).toUpperCase() || undefined;
    const isiSatuanBesar = Math.round(toNum(getCellText(row, 11), 0)) || undefined;
    const hargaSatuanBesar = Math.round(toNum(getCellText(row, 12), 0)) || undefined;
    const suplier = getCellText(row, 13);
    const lokasi = getCellText(row, 14);

    let satuanJual: ProductUnit[] | undefined;
    if (satuanBesar && isiSatuanBesar && isiSatuanBesar > 1 && hargaSatuanBesar && hargaSatuanBesar > 0) {
      satuanJual = [{ nama: satuanBesar, isi: isiSatuanBesar, hargaJual: hargaSatuanBesar }];
    }

    results.push({
      kode,
      nama,
      kategori,
      stok,
      satuan,
      hargaBeli,
      hargaJual,
      hargaGrosir,
      minQtyGrosir,
      satuanBesar,
      isiSatuanBesar,
      satuanJual,
      stokMin: 5,
      diskonPersen: 0,
      suplier,
      lokasi,
      expired: '',
    });
  });

  return results;
}
