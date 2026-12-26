import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Calculator,
  Clock,
  Command,
  Database,
  Delete,
  HelpCircle,
  LayoutDashboard,
  Lock,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShoppingCart,
  Sun,
} from 'lucide-react';
import { soundBeep, soundError, soundSuccess } from './lib/format';
import { useAppStore } from './store/useAppStore';
import { DashboardPage } from './pages/DashboardPage';
import { CashierPage } from './pages/CashierPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { MasterPage } from './pages/MasterPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { ReceiptThermal } from './components/ReceiptThermal';
import { UiFeedbackHost } from './components/UiFeedback';
import { DailyClosingModal } from './components/DailyClosingModal';
import { ShortcutHelpModal } from './components/ShortcutHelpModal';

type MainTab = 'dashboard' | 'cashier' | 'transactions' | 'master' | 'reports' | 'settings';

const TAB_LABELS: Record<MainTab, string> = {
  dashboard: 'Ringkasan',
  cashier: 'Kasir',
  transactions: 'Transaksi',
  master: 'Master Data',
  reports: 'Laporan',
  settings: 'Pengaturan',
};

export function App() {
  const { theme, currentUser, employees, settings, toggleTheme, login, logout, runAutoBackup, logAudit } =
    useAppStore();

  const [tab, setTab] = useState<MainTab>('dashboard');
  const [subTab, setSubTab] = useState<string | undefined>(undefined);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [selectedEmpId, setSelectedEmpId] = useState(employees[0]?.id || 'emp-1');
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [failedPins, setFailedPins] = useState<Record<string, number>>({});
  const [lockoutUntil, setLockoutUntil] = useState<Record<string, number>>({});
  const [nowTs, setNowTs] = useState(() => Date.now());
  const [showCmd, setShowCmd] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showClosing, setShowClosing] = useState(false);
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    runAutoBackup(false);
  }, [runAutoBackup]);

  useEffect(() => {
    const t = setInterval(() => {
      setClock(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }));
      setNowTs(Date.now());
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const remainingLockSec = Math.max(
    0,
    Math.ceil(((lockoutUntil[selectedEmpId] || 0) - nowTs) / 1000)
  );

  const tryLogin = (empId: string, code: string) => {
    const until = lockoutUntil[empId] || 0;
    if (Date.now() < until) {
      soundError();
      const left = Math.ceil((until - Date.now()) / 1000);
      setPinError(`Terlalu banyak percobaan salah. Tunggu ${left} detik.`);
      setPin('');
      return;
    }
    const user = login(empId, code);
    if (user) {
      soundSuccess();
      setPin('');
      setPinError('');
      setFailedPins((prev) => ({ ...prev, [empId]: 0 }));
      setLockoutUntil((prev) => ({ ...prev, [empId]: 0 }));
    } else {
      soundError();
      const nextCount = (failedPins[empId] || 0) + 1;
      setFailedPins((prev) => ({ ...prev, [empId]: nextCount }));
      if (nextCount >= 5) {
        const lockMs = 30000;
        setLockoutUntil((prev) => ({ ...prev, [empId]: Date.now() + lockMs }));
        setFailedPins((prev) => ({ ...prev, [empId]: 0 }));
        const empName = employees.find((e) => e.id === empId)?.nama || empId;
        logAudit('LOCKOUT_PIN', empName, 'Terkunci 30 detik karena 5x PIN salah', 'critical');
        setPinError('5x PIN salah! Akun dikunci sementara 30 detik.');
      } else {
        setPinError(`PIN salah (${nextCount}/5). Coba lagi.`);
      }
      setPin('');
    }
  };

  // Full keyboard support on Login / PIN screen
  useEffect(() => {
    if (currentUser) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        setPin((prev) => {
          if (prev.length >= 6) return prev;
          soundBeep();
          setPinError('');
          const next = prev + e.key;
          if (next.length === 6) {
            setTimeout(() => tryLogin(selectedEmpId, next), 0);
          }
          return next;
        });
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        setPin((p) => p.slice(0, -1));
        setPinError('');
      } else if (e.key === 'Escape' || e.key.toLowerCase() === 'c') {
        e.preventDefault();
        setPin('');
        setPinError('');
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const idx = employees.findIndex((emp) => emp.id === selectedEmpId);
        const dir = e.key === 'ArrowDown' ? 1 : -1;
        const nextIdx = (idx + dir + employees.length) % employees.length;
        if (employees[nextIdx]) {
          setSelectedEmpId(employees[nextIdx].id);
          setPin('');
          setPinError('');
        }
      } else if (e.key === 'Enter' && pin.length > 0) {
        e.preventDefault();
        tryLogin(selectedEmpId, pin);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentUser, selectedEmpId, employees, pin]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!currentUser) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCmd((v) => !v);
      } else if (e.key === '?' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName || '')) {
        e.preventDefault();
        setShowHelp((v) => !v);
      } else if (e.key === 'F2' && tab !== 'cashier') {
        e.preventDefault();
        setTab('cashier');
      } else if (e.key === 'Escape') {
        if (showHelp) setShowHelp(false);
        else if (showClosing) setShowClosing(false);
        else if (showCmd) setShowCmd(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentUser, tab, showCmd, showHelp, showClosing]);

  const navigate = (nextTab: MainTab, sub?: string) => {
    setTab(nextTab);
    setSubTab(sub);
  };

  // Lock / Login Screen
  if (!currentUser) {
    const handleDigit = (d: string) => {
      if (pin.length >= 6) return;
      soundBeep();
      const next = pin + d;
      setPin(next);
      setPinError('');
      if (next.length === 6) {
        tryLogin(selectedEmpId, next);
      }
    };

    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[var(--bg-canvas)] p-6 text-[var(--text-primary)]">
        <div className="surface-card animate-modal-enter grid w-full max-w-3xl grid-cols-1 gap-8 rounded-[24px] p-8 md:grid-cols-2">
          <div className="flex flex-col justify-between border-b border-[var(--border-subtle)] pb-6 md:border-r md:border-b-0 md:pr-8 md:pb-0">
            <div>
              <div className="mb-6 flex items-center gap-3.5">
                {settings.logoDataUrl ? (
                  <img
                    src={settings.logoDataUrl}
                    alt="Logo"
                    className="h-12 w-12 shrink-0 rounded-2xl border border-[var(--border-subtle)] bg-white object-cover"
                  />
                ) : (
                  <img
                    src="/app-icon.png"
                    alt="KasirKu"
                    className="h-12 w-12 shrink-0 rounded-2xl border border-[var(--border-subtle)] object-cover"
                  />
                )}
                <div>
                  <h1 className="text-xl font-bold">{settings.namaToko}</h1>
                  <p className="text-xs text-[var(--text-secondary)]">Pilih operator &amp; masukkan PIN 6-digit</p>
                </div>
              </div>
              <div className="space-y-2.5">
                {employees.map((e) => {
                  const selected = selectedEmpId === e.id;
                  return (
                    <button
                      key={e.id}
                      onClick={() => {
                        setSelectedEmpId(e.id);
                        setPin('');
                        setPinError('');
                      }}
                      className={`ui-btn flex min-h-[56px] w-full items-center justify-between rounded-2xl border px-4 py-3 text-left ${
                        selected
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-semibold">{e.nama}</div>
                        <div className="text-xs text-[var(--text-secondary)]">{e.role}</div>
                      </div>
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          selected ? 'bg-[var(--accent-primary)] ring-4 ring-teal-500/20' : 'bg-emerald-500/70'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="mt-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
              Gunakan keyboard (<strong className="font-mono-tabular text-[var(--text-primary)]">0-9</strong>, <strong className="font-mono-tabular text-[var(--text-primary)]">&uarr;/&darr;</strong>, <strong className="font-mono-tabular text-[var(--text-primary)]">Enter</strong>) atau klik tombol angka untuk login.
            </div>
          </div>

          <div className="flex flex-col items-center justify-center">
            <div className="mb-2 text-xs font-medium text-[var(--text-secondary)]">Masukkan PIN Keamanan</div>
            <div className="mb-4 flex gap-3.5 py-2">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className={`h-3.5 w-3.5 rounded-full border transition-[transform,background-color,border-color] duration-150 ${
                    i < pin.length
                      ? 'scale-110 border-[var(--accent-primary)] bg-[var(--accent-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                  }`}
                />
              ))}
            </div>
            {remainingLockSec > 0 ? (
              <div className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-center text-xs font-semibold text-rose-500">
                Akun dikunci sementara ({remainingLockSec} dtk)
              </div>
            ) : (
              pinError && <div className="mb-3 text-xs font-medium text-rose-500">{pinError}</div>
            )}
            <div className="grid w-full max-w-[264px] grid-cols-3 gap-2.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button
                  key={d}
                  onClick={() => handleDigit(d)}
                  className="ui-btn font-mono-tabular h-14 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xl font-semibold hover:border-[var(--accent-border)] hover:bg-[var(--bg-hover)]"
                >
                  {d}
                </button>
              ))}
              <button
                onClick={() => setPin('')}
                className="ui-btn h-14 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                Clear
              </button>
              <button
                onClick={() => handleDigit('0')}
                className="ui-btn font-mono-tabular h-14 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xl font-semibold hover:border-[var(--accent-border)] hover:bg-[var(--bg-hover)]"
              >
                0
              </button>
              <button
                onClick={() => setPin((p) => p.slice(0, -1))}
                className="ui-btn flex h-14 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-rose-500/40 hover:text-rose-500"
              >
                <Delete className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const allNavItems: { id: MainTab; label: string; icon: React.ComponentType<{ className?: string }>; roles: string[] }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['Master', 'Supervisor', 'Kasir', 'Gudang'] },
    { id: 'cashier', label: 'Kasir (F2)', icon: ShoppingCart, roles: ['Master', 'Supervisor', 'Kasir'] },
    { id: 'transactions', label: 'Transaksi', icon: ArrowLeftRight, roles: ['Master', 'Supervisor', 'Kasir', 'Gudang'] },
    { id: 'master', label: 'Master Data', icon: Database, roles: ['Master', 'Supervisor', 'Gudang'] },
    { id: 'reports', label: 'Laporan', icon: BarChart3, roles: ['Master', 'Supervisor'] },
    { id: 'settings', label: 'Pengaturan', icon: Settings, roles: ['Master', 'Supervisor', 'Gudang'] },
  ];
  const navItems = allNavItems.filter((n) => n.roles.includes(currentUser.role));

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Slim Collapsible Left Sidebar for Back-Office */}
      {tab !== 'cashier' && (
        <aside
          className={`flex shrink-0 flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-[width] duration-200 ease-out ${
            sidebarCollapsed ? 'w-[68px]' : 'w-[232px]'
          }`}
        >
          <div>
            <div className="flex h-[58px] items-center justify-between border-b border-[var(--border-subtle)] px-3.5">
              {!sidebarCollapsed && (
                <div className="flex items-center gap-2.5 overflow-hidden">
                  {settings.logoDataUrl ? (
                    <img
                      src={settings.logoDataUrl}
                      alt="Logo"
                      className="h-8 w-8 shrink-0 rounded-xl border border-[var(--border-subtle)] bg-white object-cover"
                    />
                  ) : (
                    <img
                      src="/app-icon.png"
                      alt="KasirKu"
                      className="h-8 w-8 shrink-0 rounded-xl border border-[var(--border-subtle)] object-cover"
                    />
                  )}
                  <span className="truncate text-sm font-bold tracking-tight">{settings.namaToko}</span>
                </div>
              )}
              <button
                onClick={() => setSidebarCollapsed((c) => !c)}
                className="ui-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                title={sidebarCollapsed ? 'Perlebar Sidebar' : 'Kecilkan Sidebar'}
              >
                {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
              </button>
            </div>

            <nav className="space-y-1 p-3">
              {navItems.map((n) => {
                const Icon = n.icon;
                const active = tab === n.id;
                return (
                  <button
                    key={n.id}
                    onClick={() => navigate(n.id)}
                    title={sidebarCollapsed ? n.label : undefined}
                    className={`ui-btn flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3 text-[13px] font-semibold ${
                      active
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] ring-1 ring-[var(--accent-border)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!sidebarCollapsed && <span className="truncate">{n.label}</span>}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="border-t border-[var(--border-subtle)] p-3 text-xs">
            {!sidebarCollapsed && (
              <div className="mb-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5">
                <div className="truncate font-semibold">{currentUser.nama}</div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-emerald-500">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Aktif · {currentUser.role}
                </div>
              </div>
            )}
            <button
              onClick={logout}
              className="ui-btn flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] text-amber-500 hover:border-amber-500/40 hover:bg-amber-500/10"
              title="Kunci Layar"
            >
              <Lock className="h-3.5 w-3.5" />
              {!sidebarCollapsed && <span className="font-semibold">Kunci Layar</span>}
            </button>
          </div>
        </aside>
      )}

      {/* Main Column */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {tab !== 'cashier' && (
          <header className="flex h-[58px] shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6">
            <div className="flex items-center gap-3">
              <span className="text-sm font-semibold text-[var(--text-primary)]">{TAB_LABELS[tab]}</span>
              <span className="h-4 w-px bg-[var(--border-subtle)]" />
              <button
                onClick={() => setShowCmd(true)}
                className="ui-btn flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--text-primary)]"
              >
                <Command className="h-3.5 w-3.5" />
                <span>Navigasi Cepat</span>
                <kbd className="font-mono-tabular rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px]">Ctrl+K</kbd>
              </button>
            </div>

            <div className="flex items-center gap-2">
              {currentUser.role !== 'Gudang' && (
                <button
                  onClick={() => setShowClosing(true)}
                  className="ui-btn hidden items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--text-primary)] sm:flex"
                  title="Tutup Kasir Harian (Z-Report)"
                >
                  <Calculator className="h-3.5 w-3.5" /> Tutup Kasir
                </button>
              )}
              <button
                onClick={() => setShowHelp(true)}
                className="ui-btn flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--text-primary)]"
                title="Panduan & Shortcut (?)"
              >
                <HelpCircle className="h-4 w-4" />
              </button>
              <span className="font-mono-tabular flex items-center gap-1.5 rounded-xl bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)]">
                <Clock className="h-3.5 w-3.5" /> {clock}
              </span>
              <button
                onClick={toggleTheme}
                className="ui-btn flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--text-primary)]"
                title="Ganti Tema (Light/Dark)"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </header>
        )}

        <main className="flex-1 overflow-hidden">
          {tab === 'dashboard' && <DashboardPage onNavigate={navigate} onOpenClosing={() => setShowClosing(true)} />}
          {tab === 'cashier' && <CashierPage onExit={() => navigate('dashboard')} />}
          {tab === 'transactions' && (
            <TransactionsPage key={subTab} initialSub={subTab} onOpenCashier={() => navigate('cashier')} />
          )}
          {tab === 'master' && <MasterPage key={subTab} initialSub={subTab} />}
          {tab === 'reports' && <ReportsPage />}
          {tab === 'settings' && <SettingsPage />}
        </main>
      </div>

      {/* Command Palette Ctrl+K */}
      {showCmd && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-24 backdrop-blur-sm"
          onClick={() => setShowCmd(false)}
        >
          <div
            className="surface-card animate-modal-enter w-full max-w-md rounded-2xl p-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-1.5 flex items-center justify-between px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              <span>Navigasi Cepat</span>
              <kbd className="font-mono-tabular rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px]">ESC</kbd>
            </div>
            <div className="space-y-0.5">
              {[
                { label: 'Buka Layar Kasir', hint: 'F2', action: () => navigate('cashier') },
                { label: 'Transaksi Penjualan', hint: '', action: () => navigate('transactions', 'penjualan') },
                { label: 'Transaksi Pembelian / Restok', hint: '', action: () => navigate('transactions', 'pembelian') },
                { label: 'Hutang & Piutang', hint: '', action: () => navigate('transactions', 'hutang') },
                { label: 'Master Barang & Kartu Stok', hint: '', action: () => navigate('master', 'barang') },
                { label: 'Laporan Keuangan & Komisi', hint: '', action: () => navigate('reports') },
                { label: 'Cetak Label Barcode', hint: '', action: () => navigate('settings') },
                { label: 'Kunci Layar', hint: '', action: () => logout() },
              ].map((item) => (
                <button
                  key={item.label}
                  onClick={() => {
                    item.action();
                    setShowCmd(false);
                  }}
                  className="ui-btn flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 text-left text-sm font-medium hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)]"
                >
                  <span>{item.label}</span>
                  {item.hint && (
                    <kbd className="font-mono-tabular rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                      {item.hint}
                    </kbd>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {showClosing && <DailyClosingModal onClose={() => setShowClosing(false)} />}
      {showHelp && <ShortcutHelpModal onClose={() => setShowHelp(false)} />}
      <ReceiptThermal />
      <UiFeedbackHost />
    </div>
  );
}

export default App;
