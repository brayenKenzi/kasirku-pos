import type { Sale, StoreSettings } from '../types/pos';
import { formatRp } from './format';
import { getSaleNetTotal } from './pricing';

export function normalizeIndoPhone(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length < 8) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return `62${digits}`;
}

export function buildSaleReceiptWaText(sale: Sale, settings: StoreSettings): string {
  const lines: string[] = [];
  lines.push(`*${settings.namaToko.toUpperCase()}*`);
  if (settings.alamat) lines.push(settings.alamat);
  if (settings.telepon) lines.push(`Telp: ${settings.telepon}`);
  lines.push('------------------------');
  lines.push(`Faktur: ${sale.faktur}`);
  lines.push(`Tanggal: ${sale.tanggal} ${sale.waktu}`);
  lines.push(`Pelanggan: ${sale.pelanggan}`);
  lines.push(`Kasir: ${sale.operator}`);
  lines.push('------------------------');
  for (const item of sale.items) {
    lines.push(`${item.nama}`);
    lines.push(`  ${item.qty} ${item.satuan} x ${formatRp(item.hargaJual)} = *${formatRp(item.total)}*`);
  }
  lines.push('------------------------');
  if (sale.diskonNominal > 0) lines.push(`Diskon: -${formatRp(sale.diskonNominal)}`);
  if (sale.potonganPoin && sale.potonganPoin > 0) lines.push(`Potongan Poin: -${formatRp(sale.potonganPoin)}`);
  if (sale.pajakNominal > 0) lines.push(`PPN: ${formatRp(sale.pajakNominal)}`);
  lines.push(`*TOTAL: ${formatRp(sale.total)}*`);
  lines.push(`Bayar (${sale.metodeBayar}): ${formatRp(sale.bayar)}`);
  if (sale.kembali > 0) lines.push(`Kembali: ${formatRp(sale.kembali)}`);
  lines.push(`Status: *${sale.status}*`);
  if (settings.footerStruk) {
    lines.push('');
    lines.push(settings.footerStruk);
  }
  return lines.join('\n').replace(/\u00a0/g, ' ');
}

export function buildPiutangReminderWaText(sale: Sale, settings: StoreSettings): string {
  const netTotal = getSaleNetTotal(sale);
  const sisa = Math.max(0, netTotal - sale.terbayar);
  const lines: string[] = [];
  lines.push(`Halo *${sale.pelanggan}*,`);
  lines.push('');
  lines.push(`Pengingat tagihan dari *${settings.namaToko}*:`);
  lines.push(`• No. Faktur: *${sale.faktur}*`);
  lines.push(`• Tanggal Belanja: ${sale.tanggal}`);
  lines.push(`• Jatuh Tempo: *${sale.jatuhTempo}*`);
  lines.push(`• Total Faktur: ${formatRp(netTotal)}`);
  if (sale.terbayar > 0) lines.push(`• Sudah Dibayar: ${formatRp(sale.terbayar)}`);
  lines.push(`• *Sisa Tagihan: ${formatRp(sisa)}*`);
  lines.push('');
  lines.push('Mohon konfirmasi bila sudah melakukan pembayaran. Terima kasih!');
  if (settings.telepon) lines.push(`Hubungi kami: ${settings.telepon}`);
  return lines.join('\n').replace(/\u00a0/g, ' ');
}

export function openWhatsApp(phone: string, text: string): void {
  const norm = normalizeIndoPhone(phone);
  const base = norm ? `https://wa.me/${norm}` : 'https://wa.me/';
  const url = `${base}?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}
