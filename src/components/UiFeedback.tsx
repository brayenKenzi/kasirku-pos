import React, { useEffect, useState } from 'react';
import { create } from 'zustand';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { soundError, soundSuccess } from '../lib/format';

interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  danger?: boolean;
}

interface PromptOptions {
  title: string;
  label?: string;
  defaultValue?: string;
  type?: 'text' | 'number';
  placeholder?: string;
}

interface UiState {
  toasts: ToastItem[];
  confirmState: (ConfirmOptions & { resolve: (val: boolean) => void }) | null;
  promptState: (PromptOptions & { resolve: (val: string | null) => void }) | null;
  pinState: { actionLabel: string; resolve: (ok: boolean) => void } | null;

  toast: (message: string, type?: ToastItem['type']) => void;
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  prompt: (opts: PromptOptions) => Promise<string | null>;
  requireSupervisorPin: (actionLabel: string) => Promise<boolean>;
  closeConfirm: (val: boolean) => void;
  closePrompt: (val: string | null) => void;
  closePin: (ok: boolean) => void;
}

export const useUiStore = create<UiState>((set, get) => ({
  toasts: [],
  confirmState: null,
  promptState: null,
  pinState: null,

  toast: (message, type = 'success') => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    set((s) => ({ toasts: [...s.toasts, { id, type, message }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 2800);
  },

  confirm: (opts) =>
    new Promise<boolean>((resolve) => {
      set({ confirmState: { ...opts, resolve } });
    }),

  prompt: (opts) =>
    new Promise<string | null>((resolve) => {
      set({ promptState: { ...opts, resolve } });
    }),

  requireSupervisorPin: (actionLabel) =>
    new Promise<boolean>((resolve) => {
      set({ pinState: { actionLabel, resolve } });
    }),

  closeConfirm: (val) => {
    const cur = get().confirmState;
    if (cur) cur.resolve(val);
    set({ confirmState: null });
  },

  closePrompt: (val) => {
    const cur = get().promptState;
    if (cur) cur.resolve(val);
    set({ promptState: null });
  },

  closePin: (ok) => {
    const cur = get().pinState;
    if (cur) cur.resolve(ok);
    set({ pinState: null });
  },
}));

export const UiFeedbackHost: React.FC = () => {
  const { toasts, confirmState, promptState, pinState, closeConfirm, closePrompt, closePin } = useUiStore();
  const verifySupervisorPin = useAppStore((s) => s.verifySupervisorPin);

  const [promptVal, setPromptVal] = useState('');
  const [pinVal, setPinVal] = useState('');
  const [pinErr, setPinErr] = useState('');

  useEffect(() => {
    if (promptState) setPromptVal(promptState.defaultValue ?? '');
  }, [promptState]);

  useEffect(() => {
    if (pinState) {
      setPinVal('');
      setPinErr('');
    }
  }, [pinState]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pinState) closePin(false);
        else if (promptState) closePrompt(null);
        else if (confirmState) closeConfirm(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pinState, promptState, confirmState, closePin, closePrompt, closeConfirm]);

  return (
    <>
      {/* Toast Stack */}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[90] flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-semibold shadow-2xl backdrop-blur-md ${
              t.type === 'error'
                ? 'border-rose-500/40 bg-rose-950/90 text-rose-100'
                : t.type === 'info'
                  ? 'border-[var(--accent-border)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  : 'border-emerald-500/40 bg-emerald-950/90 text-emerald-100'
            }`}
          >
            {t.type === 'error' ? (
              <AlertTriangle className="h-4 w-4 text-rose-400" />
            ) : t.type === 'info' ? (
              <Info className="h-4 w-4 text-[var(--accent-primary)]" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            )}
            <span>{t.message}</span>
          </div>
        ))}
      </div>

      {/* Confirm Modal */}
      {confirmState && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="surface-card animate-modal-enter w-full max-w-sm rounded-2xl p-5">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-base font-bold">{confirmState.title}</h3>
              <button onClick={() => closeConfirm(false)}>
                <X className="h-4 w-4 text-[var(--text-secondary)]" />
              </button>
            </div>
            <p className="mb-5 text-xs text-[var(--text-secondary)]">{confirmState.message}</p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => closeConfirm(false)}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold"
              >
                Batal (Esc)
              </button>
              <button
                onClick={() => closeConfirm(true)}
                className={`rounded-xl px-4 py-2 text-xs font-semibold text-white ${
                  confirmState.danger ? 'bg-rose-600 hover:bg-rose-500' : 'bg-[var(--accent-primary)]'
                }`}
                autoFocus
              >
                {confirmState.confirmText || 'Ya, Lanjutkan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Prompt Modal */}
      {promptState && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              closePrompt(promptVal);
            }}
            className="surface-card animate-modal-enter w-full max-w-sm rounded-2xl p-5"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold">{promptState.title}</h3>
              <button type="button" onClick={() => closePrompt(null)}>
                <X className="h-4 w-4 text-[var(--text-secondary)]" />
              </button>
            </div>
            {promptState.label && (
              <label className="mb-1.5 block text-xs text-[var(--text-secondary)]">{promptState.label}</label>
            )}
            <input
              type={promptState.type || 'text'}
              value={promptVal}
              onChange={(e) => setPromptVal(e.target.value)}
              placeholder={promptState.placeholder}
              className="font-mono-tabular mb-4 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--accent-primary)]"
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => closePrompt(null)}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold"
              >
                Batal
              </button>
              <button type="submit" className="rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-white">
                Simpan (Enter)
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Supervisor PIN Authorization Modal */}
      {pinState && (
        <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const spv = verifySupervisorPin(pinVal);
              if (spv) {
                soundSuccess();
                closePin(true);
              } else {
                soundError();
                setPinErr('PIN Supervisor / Master salah!');
                setPinVal('');
              }
            }}
            className="surface-card animate-modal-enter w-full max-w-sm rounded-2xl border-amber-500/30 p-6"
          >
            <div className="mb-3 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold">Otorisasi Supervisor</h3>
                <p className="text-xs text-[var(--text-secondary)]">{pinState.actionLabel}</p>
              </div>
            </div>
            <input
              type="password"
              maxLength={6}
              value={pinVal}
              onChange={(e) => {
                setPinVal(e.target.value);
                setPinErr('');
              }}
              placeholder="Masukkan PIN Supervisor / Master"
              className="font-mono-tabular mb-2 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 text-center text-lg tracking-[0.4em] outline-none focus:border-amber-500"
              autoFocus
            />
            {pinErr && <p className="mb-2 text-center text-xs text-rose-400">{pinErr}</p>}
            <p className="mb-4 text-center text-[11px] text-[var(--text-secondary)]">
              PIN Master: 123456 • Supervisor: 111111
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => closePin(false)}
                className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2.5 text-xs font-semibold"
              >
                Batal
              </button>
              <button type="submit" className="flex-1 rounded-xl bg-amber-600 py-2.5 text-xs font-bold text-white hover:bg-amber-500">
                Verifikasi PIN
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};
