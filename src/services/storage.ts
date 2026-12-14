export const STORAGE_KEYS = {
  positions: 'pengawakan-positions',
  imports: 'pengawakan-imports',
  formations: 'pengawakan-sheet-v1',
} as const;

export const AUTH_STORAGE_KEY = 'pengawakan-auth-v1';
export const EMPLOYEES_STORAGE_KEY = 'pengawakan-employees-v1';
export const EXTERNAL_POSITIONS_STORAGE_KEY = 'pengawakan-external-v1';
export const LEGACY_NOTICE_DISMISSED_KEY = 'pengawakan-legacy-backup-ack-v1';

const LEGACY_DATA_KEYS = [
  STORAGE_KEYS.positions,
  STORAGE_KEYS.imports,
  STORAGE_KEYS.formations,
  EMPLOYEES_STORAGE_KEY,
  EXTERNAL_POSITIONS_STORAGE_KEY,
] as const;

export const storage = {
  read<T>(key: string, fallback: T): T {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
      return fallback;
    }
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  },
  write(key: string, value: unknown): void {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
      return;
    }
    localStorage.setItem(key, JSON.stringify(value));
  },
  remove(key: string): void {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
      return;
    }
    localStorage.removeItem(key);
  },
};

export interface LegacyLocalSummary {
  hasLegacyData: boolean;
  keysPresent: string[];
  dismissed: boolean;
}

export function detectLegacyLocalStorageData(): LegacyLocalSummary {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return { hasLegacyData: false, keysPresent: [], dismissed: false };
  }
  const keysPresent = LEGACY_DATA_KEYS.filter((key) => localStorage.getItem(key) !== null);
  const dismissed = localStorage.getItem(LEGACY_NOTICE_DISMISSED_KEY) === '1';
  return {
    hasLegacyData: keysPresent.length > 0,
    keysPresent,
    dismissed,
  };
}

export function buildLegacyLocalStorageExportPayload(): Record<string, unknown> {
  const dump: Record<string, unknown> = {
    exportedAt: new Date().toISOString(),
    source: 'browser-localStorage',
    data: {},
  };
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return dump;
  }
  const dataMap: Record<string, unknown> = {};
  for (const key of LEGACY_DATA_KEYS) {
    const raw = localStorage.getItem(key);
    if (raw !== null) {
      try {
        dataMap[key] = JSON.parse(raw);
      } catch {
        dataMap[key] = raw;
      }
    }
  }
  dump.data = dataMap;
  return dump;
}

export function dismissLegacyBackupNotice(): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return;
  }
  localStorage.setItem(LEGACY_NOTICE_DISMISSED_KEY, '1');
}
