import { invoke } from '@tauri-apps/api/core';
import type { Sale, StoreSettings } from '../types/pos';
import { formatRp, triggerPrint } from './format';
import { isTauriDesktop } from './storage';

export { isTauriDesktop };

function centerLine(text: string, width: number): string {
  const t = text.trim();
  if (t.length >= width) return t.slice(0, width);
  const pad = Math.floor((width - t.length) / 2);
  return ' '.repeat(pad) + t;
}

function pairLine(left: string, right: string, width: number): string {
  const r = right.trim();
  const maxLeft = Math.max(1, width - r.length - 1);
  const l = left.length > maxLeft ? left.slice(0, maxLeft) : left;
  const spaces = Math.max(1, width - l.length - r.length);
  return l + ' '.repeat(spaces) + r;
}

function wrapText(text: string, width: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= width) cur += ' ' + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function formatPlainReceipt(sale: Sale, settings: StoreSettings): string {
  const width = settings.ukuranKertas === '58mm' ? 32 : settings.ukuranKertas === '80mm' ? 42 : 60;
  const sep = '-'.repeat(width);
  const lines: string[] = [];

  lines.push(centerLine(settings.namaToko.toUpperCase(), width));
  if (settings.alamat) {
    for (const l of wrapText(settings.alamat, width)) lines.push(centerLine(l, width));
  }
  if (settings.telepon) {
    lines.push(centerLine(`Telp: ${settings.telepon}`, width));
  }
  lines.push(sep);
  lines.push(pairLine(sale.faktur, `${sale.tanggal} ${sale.waktu}`, width));
  lines.push(`Kasir: ${sale.operator}`);
  lines.push(`Pelanggan: ${sale.pelanggan}`);
  lines.push(sep);

  for (const item of sale.items) {
    lines.push(item.nama.slice(0, width));
    const disc = item.diskonPersen > 0 ? ` (-${item.diskonPersen}%)` : '';
    const left = `${item.qty} ${item.satuan} x ${formatRp(item.hargaJual)}${disc}`;
    lines.push(pairLine(left, formatRp(item.total), width));
  }

  lines.push(sep);
  lines.push(pairLine('Sub Total', formatRp(sale.subtotal), width));
  if (sale.diskonNominal > 0) {
    lines.push(pairLine(`Diskon (${sale.diskonPersen}%)`, `-${formatRp(sale.diskonNominal)}`, width));
  }
  if (sale.pajakNominal > 0) {
    lines.push(pairLine('PPN', formatRp(sale.pajakNominal), width));
  }
  lines.push(pairLine('GRAND TOTAL', formatRp(sale.total), width));

  if (sale.splitPayments && sale.splitPayments.length > 0) {
    for (const sp of sale.splitPayments) {
      lines.push(pairLine(`Bayar (${sp.method})`, formatRp(sp.amount), width));
    }
  } else {
    lines.push(pairLine(`Bayar (${sale.metodeBayar})`, formatRp(sale.bayar), width));
  }
  lines.push(pairLine('Kembali', formatRp(sale.kembali), width));

  lines.push(sep);
  if (settings.footerStruk) {
    for (const l of wrapText(settings.footerStruk, width)) lines.push(centerLine(l, width));
  }
  lines.push('');
  lines.push('');

  return lines.join('\n').replace(/\u00a0/g, ' ');
}

export async function listInstalledPrinters(): Promise<string[]> {
  if (!isTauriDesktop()) return [];
  try {
    return await invoke<string[]>('list_printers');
  } catch {
    return [];
  }
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function buildEscPosReceiptBytes(
  sale: Sale,
  settings: StoreSettings,
  opts?: { openDrawer?: boolean; autoCut?: boolean }
): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: number[] = [];
  const pushBytes = (arr: ArrayLike<number>) => {
    for (let i = 0; i < arr.length; i++) chunks.push(arr[i]);
  };
  const pushText = (text: string) => pushBytes(encoder.encode(text));

  // ESC @ — Initialize printer
  pushBytes([0x1b, 0x40]);

  if (opts?.openDrawer) {
    // ESC p m t1 t2 — Pulse pin 2 & pin 5 to kick cash drawer
    pushBytes([0x1b, 0x70, 0x00, 0x19, 0xfa, 0x1b, 0x70, 0x01, 0x19, 0xfa]);
  }

  // Center + Bold store header
  pushBytes([0x1b, 0x61, 0x01, 0x1b, 0x45, 0x01]);
  pushText(`${settings.namaToko.toUpperCase()}\n`);
  pushBytes([0x1b, 0x45, 0x00, 0x1b, 0x61, 0x00]);

  const body = formatPlainReceipt(sale, settings);
  // Skip first line because header was already printed bold & centered
  const lines = body.split('\n');
  const rest = lines.slice(1).join('\n');
  pushText(rest);
  pushText('\n\n\n');

  if (opts?.autoCut !== false) {
    // GS V B 0 — Partial paper cut
    pushBytes([0x1d, 0x56, 0x42, 0x00]);
  }

  return new Uint8Array(chunks);
}

export async function openCashDrawer(settings: StoreSettings): Promise<string> {
  if (!isTauriDesktop()) {
    throw new Error('Buka laci kas hanya tersedia di aplikasi desktop KasirKu.exe');
  }
  return invoke<string>('open_cash_drawer', {
    printerName: settings.printerName?.trim() || null,
  });
}

export async function printSaleReceipt(
  sale: Sale,
  settings: StoreSettings
): Promise<{ mode: 'silent' | 'browser'; printer?: string }> {
  if (isTauriDesktop() && settings.autoPrintSilent !== false) {
    const shouldKickDrawer = Boolean(settings.autoOpenDrawer && sale.metodeBayar === 'Tunai');

    if (settings.printMode === 'escpos') {
      const bytes = buildEscPosReceiptBytes(sale, settings, {
        openDrawer: shouldKickDrawer,
        autoCut: settings.autoCutPaper !== false,
      });
      const usedPrinter = await invoke<string>('print_escpos_raw', {
        dataBase64: bytesToBase64(bytes),
        printerName: settings.printerName?.trim() || null,
      });
      return { mode: 'silent', printer: usedPrinter };
    }

    const receiptText = formatPlainReceipt(sale, settings);
    const usedPrinter = await invoke<string>('print_receipt_silent', {
      receiptText,
      printerName: settings.printerName?.trim() || null,
      paperSize: settings.ukuranKertas,
    });
    if (shouldKickDrawer) {
      void openCashDrawer(settings).catch(() => {});
    }
    return { mode: 'silent', printer: usedPrinter };
  }
  triggerPrint('receipt');
  return { mode: 'browser' };
}
