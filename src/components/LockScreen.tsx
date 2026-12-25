import React, { useEffect, useState } from 'react';
import { Lock, Delete, ArrowRight, Wallet } from 'lucide-react';
import { api } from '../lib/api';
import { formatRp, soundBeep, soundError, soundSuccess } from '../lib/audio';
import { usePosStore } from '../store/usePosStore';
import type { User } from '../types';

export const LockScreen: React.FC = () => {
  const { setUser, setShift } = usePosStore();
  const [users, setUsers] = useState<User[]>([]);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [step, setStep] = useState<'pin' | 'shift'>('pin');
  const [openingCash, setOpeningCash] = useState('200000');
  const [pendingUser, setPendingUser] = useState<User | null>(null);

  useEffect(() => {
    api.listUsers().then((list) => {
      setUsers(list);
      if (list.length > 0) setSelectedUser(list[0]);
    });
  }, []);

  const handleDigit = (d: string) => {
    if (pin.length >= 6) return;
    soundBeep();
    const next = pin + d;
    setPin(next);
    setError('');
    if (next.length === 6 && selectedUser) {
      verifyPin(selectedUser.id, next);
    }
  };

  const verifyPin = async (userId: string, code: string) => {
    try {
      const user = await api.loginWithPin(userId, code);
      soundSuccess();
      const activeShift = await api.getActiveShift();
      if (activeShift) {
        setShift(activeShift);
        setUser(user);
      } else {
        setPendingUser(user);
        setStep('shift');
      }
    } catch {
      soundError();
      setError('PIN salah. Coba lagi.');
      setPin('');
    }
  };

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingUser) return;
    const cash = parseInt(openingCash.replace(/\D/g, ''), 10) || 0;
    const shift = await api.openShift(pendingUser.id, cash);
    soundSuccess();
    setShift(shift);
    setUser(pendingUser);
  };

  if (step === 'shift' && pendingUser) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-canvas)] p-6">
        <form
          onSubmit={handleOpenShift}
          className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl"
        >
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
              <Wallet className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-semibold">Buka Shift Baru</h2>
              <p className="text-xs text-[var(--text-secondary)]">Kasir: {pendingUser.name}</p>
            </div>
          </div>

          <label className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
            Modal Awal Laci Kasir (Rp)
          </label>
          <input
            type="number"
            value={openingCash}
            onChange={(e) => setOpeningCash(e.target.value)}
            className="font-mono-tabular mb-4 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 text-xl font-bold outline-none focus:border-indigo-500"
            autoFocus
          />

          <div className="mb-5 flex gap-2">
            {[100000, 200000, 500000].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setOpeningCash(String(v))}
                className="font-mono-tabular flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2 text-xs font-medium hover:border-indigo-500"
              >
                {formatRp(v)}
              </button>
            ))}
          </div>

          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] py-3.5 font-semibold text-white hover:opacity-95"
          >
            Mulai Shift & Buka Kasir <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-canvas)] p-6">
      <div className="grid w-full max-w-3xl grid-cols-1 gap-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl md:grid-cols-2">
        <div className="flex flex-col justify-between border-b border-[var(--border-subtle)] pb-6 md:border-r md:border-b-0 md:pr-6 md:pb-0">
          <div>
            <div className="mb-4 flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-primary)] text-white">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold">POS Kasir Modern</h1>
                <p className="text-xs text-[var(--text-secondary)]">Pilih profil & masukkan PIN 6-digit</p>
              </div>
            </div>

            <div className="space-y-2">
              {users.map((u) => (
                <button
                  key={u.id}
                  onClick={() => {
                    setSelectedUser(u);
                    setPin('');
                    setError('');
                  }}
                  className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                    selectedUser?.id === u.id
                      ? 'border-[var(--accent-primary)] bg-indigo-500/10'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-indigo-500/50'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold">{u.name}</div>
                    <div className="text-xs text-[var(--text-secondary)]">{u.role}</div>
                  </div>
                  <div className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 rounded-xl bg-[var(--bg-elevated)] p-3 text-xs text-[var(--text-secondary)]">
            <div>PIN Default:</div>
            <div className="font-mono-tabular mt-1">Admin: 123456 | SPV: 111111 | Kasir: 000000</div>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center">
          <div className="mb-2 text-sm font-medium text-[var(--text-secondary)]">
            {selectedUser ? `PIN untuk ${selectedUser.name}` : 'Pilih Kasir'}
          </div>
          <div className="mb-4 flex gap-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className={`h-4 w-4 rounded-full border transition ${
                  i < pin.length
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] scale-110'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                }`}
              />
            ))}
          </div>
          {error && <div className="mb-3 text-xs font-medium text-[var(--status-danger)]">{error}</div>}

          <div className="grid w-full max-w-[260px] grid-cols-3 gap-2.5">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button
                key={d}
                onClick={() => handleDigit(d)}
                className="font-mono-tabular h-14 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xl font-semibold hover:border-[var(--accent-primary)] active:scale-95"
              >
                {d}
              </button>
            ))}
            <button
              onClick={() => setPin('')}
              className="h-14 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Clear
            </button>
            <button
              onClick={() => handleDigit('0')}
              className="font-mono-tabular h-14 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xl font-semibold hover:border-[var(--accent-primary)] active:scale-95"
            >
              0
            </button>
            <button
              onClick={() => setPin((p) => p.slice(0, -1))}
              className="flex h-14 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--status-danger)]"
            >
              <Delete className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
