import React, { useMemo, useState } from 'react';
import { BarChart3, Download, FileSpreadsheet, Printer } from 'lucide-react';
import { exportToCsv, formatRp, todayIso, triggerPrint } from '../lib/format';
import { exportStyledExcel, getDatePresetRange } from '../lib/excel';
import {
  getSaleItemNetQty,
  getSaleNetHpp,
  getSaleNetTotal,
  getSaleReturnedAmount,
  roundStock,
} from '../lib/pricing';
import { useAppStore } from '../store/useAppStore';
import { useUiStore } from '../components/UiFeedback';

type RepSub = 'keuangan' | 'penjualan' | 'pembelian' | 'hutang' | 'piutang' | 'cashflow' | 'barang' | 'komisi';

const REPORT_TITLES: Record<RepSub, string> = {
  keuangan: 'Laporan Keuangan (Laba Rugi)',
  penjualan: 'Laporan Penjualan',
  pembelian: 'Laporan Pembelian',
  hutang: 'Laporan Hutang Suplier',
  piutang: 'Laporan Piutang Pelanggan',
  cashflow: 'Laporan Arus Kas (Cashflow)',
  barang: 'Laporan Barang & Stok',
  komisi: 'Laporan Komisi Sales & Performa Kasir',
};

export const ReportsPage: React.FC = () => {
  const { settings, sales, purchases, expenses, cashflows, products, salesPeople } = useAppStore();
  const { toast } = useUiStore();
  const [sub, setSub] = useState<RepSub>('keuangan');
  const [fromDate, setFromDate] = useState('2025-01-01');
  const [toDate, setToDate] = useState(() => todayIso());
  const [debtStatus, setDebtStatus] = useState<'Semua' | 'Lunas' | 'Belum Lunas'>('Semua');
  const [barangMode, setBarangMode] = useState<'Semua' | 'Menipis' | 'Terlaris'>('Semua');
  const [exporting, setExporting] = useState(false);

  const inRange = (d: string) => d >= fromDate && d <= toDate;

  const rSales = useMemo(() => sales.filter((s) => inRange(s.tanggal) && s.status !== 'Retur'), [sales, fromDate, toDate]);
  const rPurchases = useMemo(() => purchases.filter((p) => inRange(p.tanggal) && p.status !== 'Retur'), [purchases, fromDate, toDate]);
  const rExpenses = useMemo(() => expenses.filter((e) => inRange(e.tanggal)), [expenses, fromDate, toDate]);
  const rCashflow = useMemo(() => cashflows.filter((c) => inRange(c.tanggal)), [cashflows, fromDate, toDate]);

  const financeSummary = useMemo(() => {
    const omzet = rSales.reduce((a, b) => a + getSaleNetTotal(b), 0);
    const hpp = rSales.reduce((a, s) => a + getSaleNetHpp(s), 0);
    const biaya = rExpenses.reduce((a, e) => a + e.total, 0);
    const labaKotor = omzet - hpp;
    const labaBersih = labaKotor - biaya;
    const marginPersen = omzet > 0 ? (labaBersih / omzet) * 100 : 0;
    return { omzet, hpp, biaya, labaKotor, labaBersih, marginPersen };
  }, [rSales, rExpenses]);

  const salesTotals = useMemo(() => {
    const subtotal = rSales.reduce((a, s) => a + s.subtotal, 0);
    const diskon = rSales.reduce((a, s) => a + s.diskonNominal, 0);
    const pajak = rSales.reduce((a, s) => a + s.pajakNominal, 0);
    const total = rSales.reduce((a, s) => a + getSaleNetTotal(s), 0);
    const qty = rSales.reduce(
      (a, s) => a + s.items.reduce((x, i) => x + getSaleItemNetQty(i), 0),
      0
    );
    return { count: rSales.length, qty: roundStock(qty), subtotal, diskon, pajak, total };
  }, [rSales]);

  const purchaseTotals = useMemo(() => {
    const qty = rPurchases.reduce((a, p) => a + p.items.reduce((x, i) => x + i.qty, 0), 0);
    const diskon = rPurchases.reduce((a, p) => a + (p.diskonNominal || 0), 0);
    const ongkir = rPurchases.reduce((a, p) => a + (p.ongkir || 0), 0);
    const total = rPurchases.reduce((a, p) => a + p.total, 0);
    return { count: rPurchases.length, qty, diskon, ongkir, total };
  }, [rPurchases]);

  const filteredHutang = useMemo(
    () => rPurchases.filter((x) => x.jenisBayar === 'Kredit' && (debtStatus === 'Semua' || x.status === debtStatus)),
    [rPurchases, debtStatus]
  );
  const hutangTotals = useMemo(() => {
    const total = filteredHutang.reduce((a, x) => a + x.total, 0);
    const terbayar = filteredHutang.reduce((a, x) => a + x.terbayar, 0);
    return { count: filteredHutang.length, total, terbayar, sisa: total - terbayar };
  }, [filteredHutang]);

  const filteredPiutang = useMemo(
    () => rSales.filter((x) => x.jenisBayar === 'Kredit' && (debtStatus === 'Semua' || x.status === debtStatus)),
    [rSales, debtStatus]
  );
  const piutangTotals = useMemo(() => {
    const total = filteredPiutang.reduce((a, x) => a + getSaleNetTotal(x), 0);
    const terbayar = filteredPiutang.reduce((a, x) => a + x.terbayar, 0);
    return { count: filteredPiutang.length, total, terbayar, sisa: Math.max(0, total - terbayar) };
  }, [filteredPiutang]);

  const cashTotals = useMemo(() => {
    const masuk = rCashflow.reduce((a, c) => a + c.pemasukan, 0);
    const keluar = rCashflow.reduce((a, c) => a + c.pengeluaran, 0);
    return { count: rCashflow.length, masuk, keluar, saldo: masuk - keluar };
  }, [rCashflow]);

  const filteredBarangList = useMemo(
    () => products.filter((p) => (barangMode === 'Menipis' ? p.stok <= p.stokMin : true)),
    [products, barangMode]
  );
  const barangTotals = useMemo(() => {
    const totalQty = filteredBarangList.reduce((a, p) => a + p.stok, 0);
    const nilaiHpp = filteredBarangList.reduce((a, p) => a + p.stok * p.hargaBeli, 0);
    const potensiJual = filteredBarangList.reduce((a, p) => a + p.stok * p.hargaJual, 0);
    return { sku: filteredBarangList.length, totalQty, nilaiHpp, potensiJual };
  }, [filteredBarangList]);

  const paymentBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of rSales) {
      const ret = getSaleReturnedAmount(s);
      if (s.splitPayments && s.splitPayments.length > 0) {
        let remRet = ret;
        let remChange = s.kembali || 0;
        for (const sp of s.splitPayments) {
          let amt = sp.amount;
          if (sp.method === 'Tunai' && remChange > 0) {
            const cut = Math.min(amt, remChange);
            amt -= cut;
            remChange -= cut;
          }
          if (remRet > 0) {
            const rCut = Math.min(amt, remRet);
            amt -= rCut;
            remRet -= rCut;
          }
          if (amt > 0) map.set(sp.method, (map.get(sp.method) || 0) + amt);
        }
      } else {
        const net = getSaleNetTotal(s);
        if (net > 0) map.set(s.metodeBayar, (map.get(s.metodeBayar) || 0) + net);
      }
    }
    return Array.from(map.entries());
  }, [rSales]);

  const dailyTrend = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of rSales) {
      map.set(s.tanggal, (map.get(s.tanggal) || 0) + getSaleNetTotal(s));
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0])).slice(-10);
  }, [rSales]);

  const maxTrend = Math.max(1, ...dailyTrend.map((x) => x[1]));

  const topProducts = useMemo(() => {
    const map = new Map<string, { nama: string; qty: number; rev: number }>();
    for (const s of rSales) {
      for (const i of s.items) {
        const netQty = getSaleItemNetQty(i);
        if (netQty <= 0) continue;
        const netRev = i.qty > 0 ? Math.round((i.total / i.qty) * netQty) : 0;
        const cur = map.get(i.productId) || { nama: i.nama, qty: 0, rev: 0 };
        cur.qty = roundStock(cur.qty + netQty);
        cur.rev += netRev;
        map.set(i.productId, cur);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.qty - a.qty);
  }, [rSales]);

  const salesCommission = useMemo(() => {
    return salesPeople.map((sp) => {
      const spSales = rSales.filter((s) => s.sales === sp.nama);
      const totalOmzet = spSales.reduce((a, b) => a + getSaleNetTotal(b), 0);
      return {
        nama: sp.nama,
        transaksi: spSales.length,
        omzet: totalOmzet,
        komisiPersen: sp.komisiPersen,
        komisiRp: Math.round((totalOmzet * sp.komisiPersen) / 100),
      };
    });
  }, [rSales, salesPeople]);

  const komisiTotals = useMemo(() => {
    const transaksi = salesCommission.reduce((a, s) => a + s.transaksi, 0);
    const omzet = salesCommission.reduce((a, s) => a + s.omzet, 0);
    const komisi = salesCommission.reduce((a, s) => a + s.komisiRp, 0);
    return { transaksi, omzet, komisi };
  }, [salesCommission]);

  const operatorPerf = useMemo(() => {
    const map = new Map<string, { count: number; total: number }>();
    for (const s of rSales) {
      const cur = map.get(s.operator) || { count: 0, total: 0 };
      cur.count += 1;
      cur.total += getSaleNetTotal(s);
      map.set(s.operator, cur);
    }
    return Array.from(map.entries());
  }, [rSales]);

  const operatorTotals = useMemo(() => {
    const count = operatorPerf.reduce((a, [, d]) => a + d.count, 0);
    const total = operatorPerf.reduce((a, [, d]) => a + d.total, 0);
    return { count, total };
  }, [operatorPerf]);

  const periodLabel = `${fromDate} s/d ${toDate}`;

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const base = { storeName: settings.namaToko, period: periodLabel };
      if (sub === 'keuangan') {
        await exportStyledExcel({
          ...base,
          filename: `Laporan_Keuangan_${todayIso()}.xlsx`,
          reportTitle: REPORT_TITLES.keuangan,
          columns: [
            { header: 'Komponen Laporan', key: 'komponen', minWidth: 28 },
            { header: 'Nominal (Rp)', key: 'nominal', type: 'currency', minWidth: 20 },
            { header: 'Keterangan', key: 'ket', minWidth: 26 },
          ],
          rows: [
            { komponen: 'Total Penjualan (Omzet)', nominal: financeSummary.omzet, ket: `${salesTotals.count} transaksi` },
            { komponen: 'Harga Pokok Penjualan (HPP)', nominal: financeSummary.hpp, ket: 'Modal barang terjual' },
            { komponen: 'Laba Kotor', nominal: financeSummary.labaKotor, ket: 'Omzet - HPP' },
            { komponen: 'Total Biaya Operasional', nominal: financeSummary.biaya, ket: `${rExpenses.length} catatan biaya` },
            ...paymentBreakdown.map(([m, amt]) => ({ komponen: `Pembayaran: ${m}`, nominal: amt, ket: 'Rekap metode bayar' })),
          ],
          totals: {
            komponen: 'LABA BERSIH',
            nominal: financeSummary.labaBersih,
            ket: `Margin ${financeSummary.marginPersen.toFixed(1)}%`,
          },
        });
      } else if (sub === 'penjualan') {
        await exportStyledExcel({
          ...base,
          filename: `Laporan_Penjualan_${todayIso()}.xlsx`,
          reportTitle: REPORT_TITLES.penjualan,
          columns: [
            { header: 'Faktur', key: 'faktur', minWidth: 18 },
            { header: 'Tanggal', key: 'tanggal', align: 'center', minWidth: 12 },
            { header: 'Waktu', key: 'waktu', align: 'center', minWidth: 8 },
            { header: 'Pelanggan', key: 'pelanggan', minWidth: 18 },
            { header: 'Metode', key: 'metode', align: 'center', minWidth: 12 },
            { header: 'Qty', key: 'qty', type: 'number', minWidth: 8 },
            { header: 'Subtotal', key: 'subtotal', type: 'currency', minWidth: 16 },
            { header: 'Diskon', key: 'diskon', type: 'currency', minWidth: 14 },
            { header: 'Total', key: 'total', type: 'currency', minWidth: 16 },
            { header: 'Status', key: 'status', align: 'center', minWidth: 12 },
          ],
          rows: rSales.map((s) => ({
            faktur: s.faktur,
            tanggal: s.tanggal,
            waktu: s.waktu,
            pelanggan: s.pelanggan,
            metode: s.metodeBayar,
            qty: s.items.reduce((a, i) => a + getSaleItemNetQty(i), 0),
            subtotal: s.subtotal,
            diskon: s.diskonNominal,
            total: getSaleNetTotal(s),
            status: s.status,
          })),
          totals: {
            faktur: `TOTAL (${salesTotals.count} Struk)`,
            qty: salesTotals.qty,
            subtotal: salesTotals.subtotal,
            diskon: salesTotals.diskon,
            total: salesTotals.total,
          },
        });
      } else if (sub === 'pembelian') {
        await exportStyledExcel({
          ...base,
          filename: `Laporan_Pembelian_${todayIso()}.xlsx`,
          reportTitle: REPORT_TITLES.pembelian,
          columns: [
            { header: 'Faktur', key: 'faktur', minWidth: 18 },
            { header: 'Tanggal', key: 'tanggal', align: 'center', minWidth: 12 },
            { header: 'Suplier', key: 'suplier', minWidth: 22 },
            { header: 'Jenis', key: 'jenis', align: 'center', minWidth: 10 },
            { header: 'Qty', key: 'qty', type: 'number', minWidth: 8 },
            { header: 'Diskon', key: 'diskon', type: 'currency', minWidth: 14 },
            { header: 'Ongkir', key: 'ongkir', type: 'currency', minWidth: 14 },
            { header: 'Total', key: 'total', type: 'currency', minWidth: 16 },
            { header: 'Status', key: 'status', align: 'center', minWidth: 12 },
          ],
          rows: rPurchases.map((p) => ({
            faktur: p.faktur,
            tanggal: p.tanggal,
            suplier: p.suplier,
            jenis: p.jenisBayar,
            qty: p.items.reduce((a, i) => a + i.qty, 0),
            diskon: p.diskonNominal || 0,
            ongkir: p.ongkir || 0,
            total: p.total,
            status: p.status,
          })),
          totals: {
            faktur: `TOTAL (${purchaseTotals.count} Faktur)`,
            qty: purchaseTotals.qty,
            diskon: purchaseTotals.diskon,
            ongkir: purchaseTotals.ongkir,
            total: purchaseTotals.total,
          },
        });
      } else if (sub === 'hutang' || sub === 'piutang') {
        const list = sub === 'hutang' ? filteredHutang : filteredPiutang;
        const tot = sub === 'hutang' ? hutangTotals : piutangTotals;
        await exportStyledExcel({
          ...base,
          filename: `Laporan_${sub === 'hutang' ? 'Hutang' : 'Piutang'}_${todayIso()}.xlsx`,
          reportTitle: `${REPORT_TITLES[sub]} (${debtStatus})`,
          columns: [
            { header: 'Faktur', key: 'faktur', minWidth: 18 },
            { header: sub === 'hutang' ? 'Suplier' : 'Pelanggan', key: 'pihak', minWidth: 22 },
            { header: 'Jatuh Tempo', key: 'jt', align: 'center', minWidth: 13 },
            { header: 'Total', key: 'total', type: 'currency', minWidth: 16 },
            { header: 'Terbayar', key: 'terbayar', type: 'currency', minWidth: 16 },
            { header: 'Sisa', key: 'sisa', type: 'currency', minWidth: 16 },
            { header: 'Status', key: 'status', align: 'center', minWidth: 13 },
          ],
          rows: list.map((x) => ({
            faktur: x.faktur,
            pihak: 'suplier' in x ? x.suplier : x.pelanggan,
            jt: x.jatuhTempo,
            total: x.total,
            terbayar: x.terbayar,
            sisa: x.total - x.terbayar,
            status: x.status,
          })),
          totals: {
            faktur: `TOTAL (${tot.count} Faktur)`,
            total: tot.total,
            terbayar: tot.terbayar,
            sisa: tot.sisa,
          },
        });
      } else if (sub === 'cashflow') {
        await exportStyledExcel({
          ...base,
          filename: `Laporan_Cashflow_${todayIso()}.xlsx`,
          reportTitle: REPORT_TITLES.cashflow,
          columns: [
            { header: 'Faktur', key: 'faktur', minWidth: 18 },
            { header: 'Tanggal', key: 'tanggal', align: 'center', minWidth: 12 },
            { header: 'Jenis', key: 'jenis', align: 'center', minWidth: 10 },
            { header: 'Kategori', key: 'kategori', minWidth: 20 },
            { header: 'Pemasukan', key: 'masuk', type: 'currency', minWidth: 16 },
            { header: 'Pengeluaran', key: 'keluar', type: 'currency', minWidth: 16 },
            { header: 'Keterangan', key: 'ket', minWidth: 24 },
          ],
          rows: rCashflow.map((c) => ({
            faktur: c.faktur,
            tanggal: c.tanggal,
            jenis: c.jenis,
            kategori: c.kategori,
            masuk: c.pemasukan,
            keluar: c.pengeluaran,
            ket: c.keterangan,
          })),
          totals: {
            faktur: `TOTAL (${cashTotals.count} Mutasi)`,
            masuk: cashTotals.masuk,
            keluar: cashTotals.keluar,
            ket: `Saldo Bersih: ${formatRp(cashTotals.saldo)}`,
          },
        });
      } else if (sub === 'barang') {
        if (barangMode === 'Terlaris') {
          await exportStyledExcel({
            ...base,
            filename: `Laporan_Barang_Terlaris_${todayIso()}.xlsx`,
            reportTitle: 'Laporan Barang Terlaris',
            columns: [
              { header: 'Ranking', key: 'rank', type: 'number', align: 'center', minWidth: 10 },
              { header: 'Nama Barang', key: 'nama', minWidth: 28 },
              { header: 'Qty Terjual', key: 'qty', type: 'number', minWidth: 12 },
              { header: 'Total Omzet', key: 'rev', type: 'currency', minWidth: 18 },
            ],
            rows: topProducts.map((tp, i) => ({ rank: i + 1, nama: tp.nama, qty: tp.qty, rev: tp.rev })),
            totals: {
              nama: `TOTAL (${topProducts.length} Produk)`,
              qty: topProducts.reduce((a, x) => a + x.qty, 0),
              rev: topProducts.reduce((a, x) => a + x.rev, 0),
            },
          });
        } else {
          await exportStyledExcel({
            ...base,
            filename: `Laporan_Stok_Barang_${todayIso()}.xlsx`,
            reportTitle: `Laporan Stok Barang (${barangMode})`,
            columns: [
              { header: 'Kode', key: 'kode', minWidth: 14 },
              { header: 'Nama Barang', key: 'nama', minWidth: 28 },
              { header: 'Kategori', key: 'kat', minWidth: 16 },
              { header: 'Stok', key: 'stok', type: 'number', minWidth: 10 },
              { header: 'Satuan', key: 'sat', align: 'center', minWidth: 9 },
              { header: 'HPP', key: 'hpp', type: 'currency', minWidth: 14 },
              { header: 'Nilai Aset (HPP)', key: 'aset', type: 'currency', minWidth: 18 },
              { header: 'Potensi Omzet', key: 'potensi', type: 'currency', minWidth: 18 },
            ],
            rows: filteredBarangList.map((p) => ({
              kode: p.kode,
              nama: p.nama,
              kat: p.kategori,
              stok: p.stok,
              sat: p.satuan,
              hpp: p.hargaBeli,
              aset: p.stok * p.hargaBeli,
              potensi: p.stok * p.hargaJual,
            })),
            totals: {
              kode: `TOTAL (${barangTotals.sku} SKU)`,
              stok: barangTotals.totalQty,
              aset: barangTotals.nilaiHpp,
              potensi: barangTotals.potensiJual,
            },
          });
        }
      } else if (sub === 'komisi') {
        await exportStyledExcel({
          ...base,
          filename: `Laporan_Komisi_Sales_${todayIso()}.xlsx`,
          reportTitle: 'Laporan Komisi Sales',
          columns: [
            { header: 'Nama Sales', key: 'nama', minWidth: 22 },
            { header: 'Transaksi', key: 'trx', type: 'number', minWidth: 12 },
            { header: 'Total Omzet', key: 'omzet', type: 'currency', minWidth: 18 },
            { header: 'Komisi %', key: 'pct', type: 'percent', minWidth: 12 },
            { header: 'Total Komisi (Rp)', key: 'komisi', type: 'currency', minWidth: 18 },
          ],
          rows: salesCommission.map((sc) => ({
            nama: sc.nama,
            trx: sc.transaksi,
            omzet: sc.omzet,
            pct: sc.komisiPersen,
            komisi: sc.komisiRp,
          })),
          totals: {
            nama: 'TOTAL KESELURUHAN',
            trx: komisiTotals.transaksi,
            omzet: komisiTotals.omzet,
            komisi: komisiTotals.komisi,
          },
        });
      }
      toast('Excel (.xlsx) berhasil diunduh!');
    } catch (err) {
      toast(`Gagal export Excel: ${String(err)}`, 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleExportCsv = () => {
    if (sub === 'keuangan') {
      exportToCsv(`laporan_keuangan_${todayIso()}.csv`, ['Komponen', 'Nominal'], [
        ['Total Penjualan (Omzet)', financeSummary.omzet],
        ['Total HPP', financeSummary.hpp],
        ['Laba Kotor', financeSummary.labaKotor],
        ['Total Biaya Operasional', financeSummary.biaya],
        ['Laba Bersih', financeSummary.labaBersih],
      ]);
    } else if (sub === 'penjualan') {
      exportToCsv(`laporan_penjualan_${todayIso()}.csv`, ['Faktur', 'Tanggal', 'Pelanggan', 'Metode', 'Total', 'Status'], rSales.map((s) => [s.faktur, s.tanggal, s.pelanggan, s.metodeBayar, s.total, s.status]));
    } else if (sub === 'pembelian') {
      exportToCsv(`laporan_pembelian_${todayIso()}.csv`, ['Faktur', 'Tanggal', 'Suplier', 'Jenis', 'Total', 'Status'], rPurchases.map((p) => [p.faktur, p.tanggal, p.suplier, p.jenisBayar, p.total, p.status]));
    } else if (sub === 'hutang') {
      exportToCsv(`laporan_hutang_${todayIso()}.csv`, ['Faktur', 'Suplier', 'Jatuh Tempo', 'Total', 'Terbayar', 'Sisa', 'Status'], filteredHutang.map((h) => [h.faktur, h.suplier, h.jatuhTempo, h.total, h.terbayar, h.total - h.terbayar, h.status]));
    } else if (sub === 'piutang') {
      exportToCsv(`laporan_piutang_${todayIso()}.csv`, ['Faktur', 'Pelanggan', 'Jatuh Tempo', 'Total', 'Terbayar', 'Sisa', 'Status'], filteredPiutang.map((p) => [p.faktur, p.pelanggan, p.jatuhTempo, p.total, p.terbayar, p.total - p.terbayar, p.status]));
    } else if (sub === 'cashflow') {
      exportToCsv(`laporan_cashflow_${todayIso()}.csv`, ['Faktur', 'Tanggal', 'Jenis', 'Kategori', 'Pemasukan', 'Pengeluaran', 'Keterangan'], rCashflow.map((c) => [c.faktur, c.tanggal, c.jenis, c.kategori, c.pemasukan, c.pengeluaran, c.keterangan]));
    } else if (sub === 'komisi') {
      exportToCsv(`laporan_komisi_sales_${todayIso()}.csv`, ['Sales', 'Transaksi', 'Omzet', 'Komisi %', 'Komisi Rp'], salesCommission.map((sc) => [sc.nama, sc.transaksi, sc.omzet, sc.komisiPersen, sc.komisiRp]));
    } else if (sub === 'barang') {
      exportToCsv(`laporan_barang_${todayIso()}.csv`, ['Kode', 'Nama', 'Kategori', 'Stok', 'Nilai Aset (HPP)'], filteredBarangList.map((p) => [p.kode, p.nama, p.kategori, p.stok, p.stok * p.hargaBeli]));
    }
    toast('CSV berhasil diunduh');
  };

  return (
    <div className="flex h-full flex-col p-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="tab-rail flex flex-wrap gap-1">
          {[
            { id: 'keuangan', label: 'Keuangan (Laba Rugi)' },
            { id: 'penjualan', label: 'Penjualan' },
            { id: 'pembelian', label: 'Pembelian' },
            { id: 'hutang', label: 'Hutang' },
            { id: 'piutang', label: 'Piutang' },
            { id: 'cashflow', label: 'Cashflow' },
            { id: 'barang', label: 'Barang & Stok' },
            { id: 'komisi', label: 'Komisi & Kasir' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setSub(t.id as RepSub)}
              className={`tab-pill px-3.5 py-2 text-xs font-semibold ${
                sub === t.id ? 'bg-[var(--accent-primary)] text-white shadow-sm' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            {[
              { id: 'today', label: 'Hari Ini' },
              { id: '7d', label: '7 Hari' },
              { id: 'month', label: 'Bulan Ini' },
              { id: 'all', label: 'Semua' },
            ].map((pr) => (
              <button
                key={pr.id}
                onClick={() => {
                  const r = getDatePresetRange(pr.id as 'today' | '7d' | 'month' | 'all');
                  setFromDate(r.from);
                  setToDate(r.to);
                }}
                className="px-2.5 py-2 font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                {pr.label}
              </button>
            ))}
          </div>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="font-mono-tabular rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2" />
          <span>s/d</span>
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="font-mono-tabular rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2" />
          <button onClick={() => triggerPrint('report')} className="ui-btn flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 font-medium">
            <Printer className="h-3.5 w-3.5" /> Cetak
          </button>
          <button onClick={handleExportCsv} className="ui-btn flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 font-medium" title="Export CSV">
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          <button
            disabled={exporting}
            onClick={handleExportExcel}
            className="ui-btn flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> {exporting ? 'Menyiapkan...' : 'Excel (.xlsx)'}
          </button>
        </div>
      </div>

      <div id="print-report" className="surface-card flex-1 overflow-auto p-5">
        {/* Print-only Header */}
        <div className="mb-4 hidden items-center gap-3 border-b border-black pb-3 print:flex">
          {settings.logoDataUrl && (
            <img src={settings.logoDataUrl} alt="Logo" className="h-12 w-12 object-contain" />
          )}
          <div>
            <div className="text-lg font-bold uppercase">{settings.namaToko}</div>
            <div className="text-xs">{settings.alamat} · Telp: {settings.telepon}</div>
            <div className="mt-1 text-sm font-semibold">{REPORT_TITLES[sub]} ({periodLabel})</div>
          </div>
        </div>

        {sub === 'keuangan' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {[
                { label: 'Total Omzet', val: formatRp(financeSummary.omzet), sub: `${salesTotals.count} transaksi`, color: 'text-[var(--accent-primary)]' },
                { label: 'Total HPP', val: formatRp(financeSummary.hpp), sub: 'Modal barang terjual', color: 'text-[var(--text-primary)]' },
                { label: 'Laba Kotor', val: formatRp(financeSummary.labaKotor), sub: 'Omzet - HPP', color: 'text-emerald-500' },
                { label: 'Total Biaya', val: formatRp(financeSummary.biaya), sub: `${rExpenses.length} catatan`, color: 'text-rose-500' },
                { label: 'Laba Bersih', val: formatRp(financeSummary.labaBersih), sub: `Margin ${financeSummary.marginPersen.toFixed(1)}%`, color: financeSummary.labaBersih >= 0 ? 'text-emerald-500' : 'text-rose-500' },
              ].map((c) => (
                <div key={c.label} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                  <div className="text-xs text-[var(--text-secondary)]">{c.label}</div>
                  <div className={`font-mono-tabular mt-1 text-xl font-bold ${c.color}`}>{c.val}</div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{c.sub}</div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-4 lg:col-span-7">
                <h3 className="mb-3 flex items-center gap-2 text-sm font-bold"><BarChart3 className="h-4 w-4 text-[var(--accent-primary)]" /> Tren Penjualan Harian</h3>
                {dailyTrend.length > 0 ? (
                  <div className="flex h-44 items-end gap-2 pt-3">
                    {dailyTrend.map(([tgl, val]) => (
                      <div key={tgl} className="flex flex-1 flex-col items-center gap-1">
                        <div
                          className="w-full rounded-t-lg bg-[var(--accent-primary)]"
                          style={{ height: `${Math.max(10, (val / maxTrend) * 100)}%` }}
                          title={`${tgl}: ${formatRp(val)}`}
                        />
                        <span className="font-mono-tabular text-[10px] text-[var(--text-secondary)]">{tgl.slice(5)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-12 text-center text-xs text-[var(--text-secondary)]">Belum ada data tren.</div>
                )}
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-4 lg:col-span-5">
                <h3 className="mb-3 text-sm font-bold">Rekap Per Metode Pembayaran</h3>
                <div className="space-y-2 text-xs">
                  {paymentBreakdown.map(([method, amt]) => (
                    <div key={method} className="flex justify-between rounded-lg bg-[var(--bg-surface)] px-3 py-2">
                      <span className="font-semibold">{method}</span>
                      <span className="font-mono-tabular font-bold text-emerald-500">{formatRp(amt)}</span>
                    </div>
                  ))}
                  {paymentBreakdown.length === 0 && <p className="text-[var(--text-secondary)]">Belum ada data.</p>}
                </div>
              </div>
            </div>
          </div>
        )}

        {sub === 'komisi' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                <div className="text-xs text-[var(--text-secondary)]">Total Omzet Sales</div>
                <div className="font-mono-tabular mt-1 text-xl font-bold text-[var(--accent-primary)]">{formatRp(komisiTotals.omzet)}</div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                <div className="text-xs text-[var(--text-secondary)]">Total Komisi Sales</div>
                <div className="font-mono-tabular mt-1 text-xl font-bold text-emerald-500">{formatRp(komisiTotals.komisi)}</div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                <div className="text-xs text-[var(--text-secondary)]">Total Transaksi Kasir</div>
                <div className="font-mono-tabular mt-1 text-xl font-bold">{operatorTotals.count} struk ({formatRp(operatorTotals.total)})</div>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div>
                <h3 className="mb-3 text-sm font-bold">Laporan Komisi Sales</h3>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                    <tr><th className="py-2">Sales</th><th className="py-2 text-center">Struk</th><th className="py-2 text-right">Omzet</th><th className="py-2 text-right">Komisi</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {salesCommission.map((sc) => (
                      <tr key={sc.nama}>
                        <td className="py-2.5 font-semibold">{sc.nama} ({sc.komisiPersen}%)</td>
                        <td className="font-mono-tabular py-2.5 text-center">{sc.transaksi}</td>
                        <td className="font-mono-tabular py-2.5 text-right">{formatRp(sc.omzet)}</td>
                        <td className="font-mono-tabular py-2.5 text-right font-bold text-emerald-500">{formatRp(sc.komisiRp)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t-2 border-[var(--accent-border)] bg-[var(--accent-soft)] font-bold">
                    <tr>
                      <td className="py-2.5 pl-2">TOTAL</td>
                      <td className="font-mono-tabular py-2.5 text-center">{komisiTotals.transaksi}</td>
                      <td className="font-mono-tabular py-2.5 text-right">{formatRp(komisiTotals.omzet)}</td>
                      <td className="font-mono-tabular py-2.5 pr-2 text-right text-emerald-500">{formatRp(komisiTotals.komisi)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div>
                <h3 className="mb-3 text-sm font-bold">Performa Per Kasir / Operator</h3>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                    <tr><th className="py-2">Operator</th><th className="py-2 text-center">Jumlah Transaksi</th><th className="py-2 text-right">Total Penjualan</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {operatorPerf.map(([op, d]) => (
                      <tr key={op}>
                        <td className="py-2.5 font-semibold">{op}</td>
                        <td className="font-mono-tabular py-2.5 text-center">{d.count}</td>
                        <td className="font-mono-tabular py-2.5 text-right font-bold">{formatRp(d.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t-2 border-[var(--accent-border)] bg-[var(--accent-soft)] font-bold">
                    <tr>
                      <td className="py-2.5 pl-2">TOTAL</td>
                      <td className="font-mono-tabular py-2.5 text-center">{operatorTotals.count}</td>
                      <td className="font-mono-tabular py-2.5 pr-2 text-right">{formatRp(operatorTotals.total)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        )}

        {(sub === 'hutang' || sub === 'piutang') && (() => {
          const list = sub === 'hutang' ? filteredHutang : filteredPiutang;
          const tot = sub === 'hutang' ? hutangTotals : piutangTotals;
          return (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                  <div className="text-xs text-[var(--text-secondary)]">Jumlah Faktur</div>
                  <div className="font-mono-tabular mt-1 text-xl font-bold">{tot.count}</div>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                  <div className="text-xs text-[var(--text-secondary)]">Total {sub === 'hutang' ? 'Hutang' : 'Piutang'}</div>
                  <div className="font-mono-tabular mt-1 text-xl font-bold">{formatRp(tot.total)}</div>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                  <div className="text-xs text-[var(--text-secondary)]">Total Terbayar</div>
                  <div className="font-mono-tabular mt-1 text-xl font-bold text-emerald-500">{formatRp(tot.terbayar)}</div>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                  <div className="text-xs text-[var(--text-secondary)]">Sisa Belum Lunas</div>
                  <div className="font-mono-tabular mt-1 text-xl font-bold text-rose-500">{formatRp(tot.sisa)}</div>
                </div>
              </div>
              <div className="flex gap-2 text-xs">
                {(['Semua', 'Lunas', 'Belum Lunas'] as const).map((st) => (
                  <button key={st} onClick={() => setDebtStatus(st)} className={`rounded-lg px-3 py-1.5 font-semibold ${debtStatus === st ? 'bg-[var(--accent-primary)] text-white' : 'bg-[var(--bg-elevated)]'}`}>
                    {st}
                  </button>
                ))}
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                  <tr><th className="py-2">Faktur</th><th className="py-2">{sub === 'hutang' ? 'Suplier' : 'Pelanggan'}</th><th className="py-2">Jatuh Tempo</th><th className="py-2 text-right">Total</th><th className="py-2 text-right">Terbayar</th><th className="py-2 text-right">Sisa</th><th className="py-2 text-center">Status</th></tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {list.map((x) => {
                    const rowTotal = sub === 'piutang' && 'items' in x ? getSaleNetTotal(x as typeof rSales[number]) : x.total;
                    const rowSisa = Math.max(0, rowTotal - x.terbayar);
                    return (
                      <tr key={x.id}>
                        <td className="font-mono-tabular py-2.5 font-semibold">{x.faktur}</td>
                        <td className="py-2.5">{'suplier' in x ? x.suplier : x.pelanggan}</td>
                        <td className="font-mono-tabular py-2.5">{x.jatuhTempo}</td>
                        <td className="font-mono-tabular py-2.5 text-right">{formatRp(rowTotal)}</td>
                        <td className="font-mono-tabular py-2.5 text-right text-emerald-500">{formatRp(x.terbayar)}</td>
                        <td className="font-mono-tabular py-2.5 text-right font-bold text-rose-500">{formatRp(rowSisa)}</td>
                        <td className="py-2.5 text-center">{x.status}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="border-t-2 border-[var(--accent-border)] bg-[var(--accent-soft)] font-bold">
                  <tr>
                    <td colSpan={3} className="py-2.5 pl-2">TOTAL ({tot.count} Faktur)</td>
                    <td className="font-mono-tabular py-2.5 text-right">{formatRp(tot.total)}</td>
                    <td className="font-mono-tabular py-2.5 text-right text-emerald-500">{formatRp(tot.terbayar)}</td>
                    <td className="font-mono-tabular py-2.5 text-right text-rose-500">{formatRp(tot.sisa)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          );
        })()}

        {sub === 'penjualan' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                <div className="text-xs text-[var(--text-secondary)]">Total Transaksi</div>
                <div className="font-mono-tabular mt-1 text-xl font-bold">{salesTotals.count} struk ({salesTotals.qty} qty)</div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                <div className="text-xs text-[var(--text-secondary)]">Total Subtotal</div>
                <div className="font-mono-tabular mt-1 text-xl font-bold">{formatRp(salesTotals.subtotal)}</div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                <div className="text-xs text-[var(--text-secondary)]">Total Diskon</div>
                <div className="font-mono-tabular mt-1 text-xl font-bold text-rose-500">{formatRp(salesTotals.diskon)}</div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                <div className="text-xs text-[var(--text-secondary)]">Grand Total Omzet</div>
                <div className="font-mono-tabular mt-1 text-xl font-bold text-[var(--accent-primary)]">{formatRp(salesTotals.total)}</div>
              </div>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                <tr><th className="py-2">Faktur</th><th className="py-2">Tanggal</th><th className="py-2">Pelanggan</th><th className="py-2">Metode</th><th className="py-2 text-right">Subtotal</th><th className="py-2 text-right">Diskon</th><th className="py-2 text-right">Total</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {rSales.map((s) => (
                  <tr key={s.id}>
                    <td className="font-mono-tabular py-2.5 font-semibold">{s.faktur}</td>
                    <td className="font-mono-tabular py-2.5">{s.tanggal}</td>
                    <td className="py-2.5">{s.pelanggan}</td>
                    <td className="py-2.5">{s.metodeBayar}</td>
                    <td className="font-mono-tabular py-2.5 text-right">{formatRp(s.subtotal)}</td>
                    <td className="font-mono-tabular py-2.5 text-right text-rose-500">{s.diskonNominal ? formatRp(s.diskonNominal) : '-'}</td>
                    <td className="font-mono-tabular py-2.5 text-right font-bold">
                      {formatRp(getSaleNetTotal(s))}
                      {getSaleReturnedAmount(s) > 0 && (
                        <div className="text-[10px] font-medium text-amber-500">
                          Retur -{formatRp(getSaleReturnedAmount(s))}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-[var(--accent-border)] bg-[var(--accent-soft)] font-bold">
                <tr>
                  <td colSpan={4} className="py-2.5 pl-2">TOTAL ({salesTotals.count} Struk)</td>
                  <td className="font-mono-tabular py-2.5 text-right">{formatRp(salesTotals.subtotal)}</td>
                  <td className="font-mono-tabular py-2.5 text-right text-rose-500">{formatRp(salesTotals.diskon)}</td>
                  <td className="font-mono-tabular py-2.5 pr-2 text-right text-[var(--accent-primary)]">{formatRp(salesTotals.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {sub === 'pembelian' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                <div className="text-xs text-[var(--text-secondary)]">Jumlah Faktur</div>
                <div className="font-mono-tabular mt-1 text-xl font-bold">{purchaseTotals.count}</div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                <div className="text-xs text-[var(--text-secondary)]">Total Item Restok</div>
                <div className="font-mono-tabular mt-1 text-xl font-bold">{purchaseTotals.qty} pcs</div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                <div className="text-xs text-[var(--text-secondary)]">Diskon / Ongkir</div>
                <div className="font-mono-tabular mt-1 text-base font-bold">-{formatRp(purchaseTotals.diskon)} / +{formatRp(purchaseTotals.ongkir)}</div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                <div className="text-xs text-[var(--text-secondary)]">Total Pembelian</div>
                <div className="font-mono-tabular mt-1 text-xl font-bold text-[var(--accent-primary)]">{formatRp(purchaseTotals.total)}</div>
              </div>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                <tr><th className="py-2">Faktur</th><th className="py-2">Tanggal</th><th className="py-2">Suplier</th><th className="py-2 text-center">Qty</th><th className="py-2 text-right">Total</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {rPurchases.map((p) => (
                  <tr key={p.id}><td className="font-mono-tabular py-2.5 font-semibold">{p.faktur}</td><td className="font-mono-tabular py-2.5">{p.tanggal}</td><td className="py-2.5">{p.suplier}</td><td className="font-mono-tabular py-2.5 text-center">{p.items.reduce((a, i) => a + i.qty, 0)}</td><td className="font-mono-tabular py-2.5 text-right font-bold">{formatRp(p.total)}</td></tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-[var(--accent-border)] bg-[var(--accent-soft)] font-bold">
                <tr>
                  <td colSpan={3} className="py-2.5 pl-2">TOTAL ({purchaseTotals.count} Faktur)</td>
                  <td className="font-mono-tabular py-2.5 text-center">{purchaseTotals.qty}</td>
                  <td className="font-mono-tabular py-2.5 pr-2 text-right text-[var(--accent-primary)]">{formatRp(purchaseTotals.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {sub === 'cashflow' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                <div className="text-xs text-[var(--text-secondary)]">Total Pemasukan</div>
                <div className="font-mono-tabular mt-1 text-xl font-bold text-emerald-500">{formatRp(cashTotals.masuk)}</div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                <div className="text-xs text-[var(--text-secondary)]">Total Pengeluaran</div>
                <div className="font-mono-tabular mt-1 text-xl font-bold text-rose-500">{formatRp(cashTotals.keluar)}</div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                <div className="text-xs text-[var(--text-secondary)]">Selisih (Saldo Bersih)</div>
                <div className="font-mono-tabular mt-1 text-xl font-bold text-[var(--accent-primary)]">{formatRp(cashTotals.saldo)}</div>
              </div>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                <tr><th className="py-2">Faktur</th><th className="py-2">Tanggal</th><th className="py-2">Kategori</th><th className="py-2 text-right">Masuk</th><th className="py-2 text-right">Keluar</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {rCashflow.map((c) => (
                  <tr key={c.id}><td className="font-mono-tabular py-2.5">{c.faktur}</td><td className="font-mono-tabular py-2.5">{c.tanggal}</td><td className="py-2.5">{c.kategori}</td><td className="font-mono-tabular py-2.5 text-right text-emerald-500">{c.pemasukan ? formatRp(c.pemasukan) : '-'}</td><td className="font-mono-tabular py-2.5 text-right text-rose-500">{c.pengeluaran ? formatRp(c.pengeluaran) : '-'}</td></tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-[var(--accent-border)] bg-[var(--accent-soft)] font-bold">
                <tr>
                  <td colSpan={3} className="py-2.5 pl-2">TOTAL ({cashTotals.count} Mutasi) · Saldo: {formatRp(cashTotals.saldo)}</td>
                  <td className="font-mono-tabular py-2.5 text-right text-emerald-500">{formatRp(cashTotals.masuk)}</td>
                  <td className="font-mono-tabular py-2.5 pr-2 text-right text-rose-500">{formatRp(cashTotals.keluar)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {sub === 'barang' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                <div className="text-xs text-[var(--text-secondary)]">Total SKU</div>
                <div className="font-mono-tabular mt-1 text-xl font-bold">{barangTotals.sku}</div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                <div className="text-xs text-[var(--text-secondary)]">Total Qty Stok</div>
                <div className="font-mono-tabular mt-1 text-xl font-bold">{barangTotals.totalQty.toLocaleString('id-ID')}</div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                <div className="text-xs text-[var(--text-secondary)]">Total Nilai Aset (HPP)</div>
                <div className="font-mono-tabular mt-1 text-xl font-bold text-[var(--accent-primary)]">{formatRp(barangTotals.nilaiHpp)}</div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                <div className="text-xs text-[var(--text-secondary)]">Potensi Omzet Jual</div>
                <div className="font-mono-tabular mt-1 text-xl font-bold text-emerald-500">{formatRp(barangTotals.potensiJual)}</div>
              </div>
            </div>
            <div className="flex gap-2 text-xs">
              {(['Semua', 'Menipis', 'Terlaris'] as const).map((m) => (
                <button key={m} onClick={() => setBarangMode(m)} className={`rounded-lg px-3 py-1.5 font-semibold ${barangMode === m ? 'bg-[var(--accent-primary)] text-white' : 'bg-[var(--bg-elevated)]'}`}>
                  {m}
                </button>
              ))}
            </div>
            {barangMode === 'Terlaris' ? (
              <div className="space-y-2">
                {topProducts.map((tp, i) => (
                  <div key={tp.nama} className="flex justify-between rounded-xl bg-[var(--bg-elevated)] px-4 py-2.5 text-xs">
                    <span>#{i + 1} {tp.nama}</span>
                    <span className="font-mono-tabular font-bold">{tp.qty} terjual • {formatRp(tp.rev)}</span>
                  </div>
                ))}
                {topProducts.length > 0 && (
                  <div className="flex justify-between rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-2.5 text-xs font-bold">
                    <span>TOTAL ({topProducts.length} Produk)</span>
                    <span className="font-mono-tabular">
                      {topProducts.reduce((a, x) => a + x.qty, 0)} terjual • {formatRp(topProducts.reduce((a, x) => a + x.rev, 0))}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                  <tr><th className="py-2">Kode</th><th className="py-2">Nama</th><th className="py-2 text-center">Stok</th><th className="py-2 text-right">Nilai Aset (HPP)</th><th className="py-2 text-right">Potensi Jual</th></tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filteredBarangList.map((p) => (
                    <tr key={p.id}><td className="font-mono-tabular py-2.5">{p.kode}</td><td className="py-2.5 font-medium">{p.nama}</td><td className="font-mono-tabular py-2.5 text-center font-bold">{p.stok} {p.satuan}</td><td className="font-mono-tabular py-2.5 text-right">{formatRp(p.stok * p.hargaBeli)}</td><td className="font-mono-tabular py-2.5 text-right text-emerald-500">{formatRp(p.stok * p.hargaJual)}</td></tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-[var(--accent-border)] bg-[var(--accent-soft)] font-bold">
                  <tr>
                    <td colSpan={2} className="py-2.5 pl-2">TOTAL ({barangTotals.sku} SKU)</td>
                    <td className="font-mono-tabular py-2.5 text-center">{barangTotals.totalQty}</td>
                    <td className="font-mono-tabular py-2.5 text-right text-[var(--accent-primary)]">{formatRp(barangTotals.nilaiHpp)}</td>
                    <td className="font-mono-tabular py-2.5 pr-2 text-right text-emerald-500">{formatRp(barangTotals.potensiJual)}</td>
                  </tr>
                </tfoot>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
