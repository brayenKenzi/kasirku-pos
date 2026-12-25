import { invoke } from '@tauri-apps/api/core';
import type { StateStorage } from 'zustand/middleware';

export const isTauriDesktop = (): boolean =>
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export interface DiskBackupFile {
  filename: string;
  path: string;
  size_kb: number;
  modified: string;
}

export interface StorageInfo {
  db_path: string;
  db_size_kb: number;
  backup_dir: string;
  backup_files: DiskBackupFile[];
}

export const hybridStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    if (isTauriDesktop()) {
      try {
        const fromSql = await invoke<string | null>('kv_get', { key: name });
        if (fromSql !== null && fromSql !== undefined) {
          return fromSql;
        }
        // Auto-migrate existing localStorage data to SQLite on first desktop run
        const fromLocal = localStorage.getItem(name);
        if (fromLocal) {
          await invoke('kv_set', { key: name, value: fromLocal });
          return fromLocal;
        }
        return null;
      } catch {
        return localStorage.getItem(name);
      }
    }
    try {
      return localStorage.getItem(name);
    } catch {
      return null;
    }
  },

  setItem: async (name: string, value: string): Promise<void> => {
    try {
      localStorage.setItem(name, value);
    } catch {
      // Ignore quota errors on localStorage fallback
    }
    if (isTauriDesktop()) {
      try {
        await invoke('kv_set', { key: name, value });
      } catch {
        // Keep localStorage copy even if SQLite write transiently fails
      }
    }
  },

  removeItem: async (name: string): Promise<void> => {
    try {
      localStorage.removeItem(name);
    } catch {
      // Ignore
    }
    if (isTauriDesktop()) {
      try {
        await invoke('kv_remove', { key: name });
      } catch {
        // Ignore
      }
    }
  },
};

export async function getDesktopStorageInfo(customDir?: string): Promise<StorageInfo | null> {
  if (!isTauriDesktop()) return null;
  try {
    return await invoke<StorageInfo>('get_storage_info', {
      customDir: customDir?.trim() || null,
    });
  } catch {
    return null;
  }
}

export async function writeDesktopBackupFile(
  filename: string,
  content: string,
  customDir?: string
): Promise<string> {
  return invoke<string>('write_backup_file', {
    filename,
    content,
    customDir: customDir?.trim() || null,
  });
}

export async function readDesktopBackupFile(path: string): Promise<string> {
  return invoke<string>('read_backup_file', { path });
}
