import { type UserState } from '../types';

const DB_NAME = 'fluent_lab_db';
const DB_VERSION = 1;
const STORE_STATE = 'user_state';
const STATE_KEY = 'primary_profile';
const LEGACY_LS_KEY = 'fluent_lab_state_v1';

export interface FluentLabBackup {
  app: 'Fluent Lab';
  formatVersion: 1;
  exportedAt: string;
  state: UserState;
}

function isIndexedDBAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_STATE)) {
        db.createObjectStore(STORE_STATE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB failed to open'));
  });
}

export async function idbGetUserState(): Promise<Partial<UserState> | null> {
  if (!isIndexedDBAvailable()) return null;
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_STATE, 'readonly');
      const store = tx.objectStore(STORE_STATE);
      const req = store.get(STATE_KEY);
      req.onsuccess = () => resolve((req.result as Partial<UserState>) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function idbSetUserState(state: UserState): Promise<boolean> {
  if (!isIndexedDBAvailable()) return false;
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_STATE, 'readwrite');
      const store = tx.objectStore(STORE_STATE);
      const req = store.put(state, STATE_KEY);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return false;
  }
}

export async function idbClearUserState(): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_STATE, 'readwrite');
      const req = tx.objectStore(STORE_STATE).delete(STATE_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore storage clear failure
  }
}

export function getLegacyLocalStorageState(): Partial<UserState> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LEGACY_LS_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<UserState>;
  } catch {
    return null;
  }
}

export function buildBackupPayload(state: UserState): FluentLabBackup {
  return {
    app: 'Fluent Lab',
    formatVersion: 1,
    exportedAt: new Date().toISOString(),
    state,
  };
}

export function downloadBackupJson(state: UserState): void {
  const payload = buildBackupPayload(state);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().slice(0, 10);
  const link = document.createElement('a');
  link.href = url;
  link.download = `fluent-lab-backup-${stamp}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseAndValidateBackup(rawJson: string): {
  ok: true;
  state: Partial<UserState>;
  summary: { vocab: number; history: number; mistakes: number; completedDays: number; exportedAt?: string };
} | {
  ok: false;
  error: string;
} {
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Invalid JSON file format.' };
    }
    const candidate = (
      parsed.app === 'Fluent Lab' && parsed.state && typeof parsed.state === 'object'
        ? parsed.state
        : parsed
    ) as Partial<UserState>;

    if (!candidate.skills || typeof candidate.skills.speaking !== 'number') {
      return { ok: false, error: 'This JSON does not look like a Fluent Lab backup.' };
    }

    return {
      ok: true,
      state: candidate,
      summary: {
        vocab: Array.isArray(candidate.vocab) ? candidate.vocab.length : 0,
        history: Array.isArray(candidate.history) ? candidate.history.length : 0,
        mistakes: Array.isArray(candidate.recurringMistakes) ? candidate.recurringMistakes.length : 0,
        completedDays: Array.isArray(candidate.completedDays) ? candidate.completedDays.length : 0,
        exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : undefined,
      },
    };
  } catch {
    return { ok: false, error: 'Could not read JSON file. Please check it is valid UTF-8 JSON.' };
  }
}

export async function estimateStorageUsage(): Promise<{ usedMB: number | null; supported: boolean }> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) {
    return { usedMB: null, supported: isIndexedDBAvailable() };
  }
  try {
    const est = await navigator.storage.estimate();
    const usedMB = typeof est.usage === 'number' ? Number((est.usage / (1024 * 1024)).toFixed(2)) : null;
    return { usedMB, supported: isIndexedDBAvailable() };
  } catch {
    return { usedMB: null, supported: isIndexedDBAvailable() };
  }
}
