import { auth } from './firebase';
import { apiFetch, responseError } from './api';
import type {
  BacktestSimulationResult,
  DeepSignalResult,
  JournalEntryRecord,
  LlmProviderId,
  PublicRuntimeConfig,
} from '../types/trading';

const LOCAL_SIGNALS_KEY = 'kestrel_signals_v1';
const LOCAL_JOURNAL_KEY = 'kestrel_journal_v1';
const LOCAL_SETTINGS_KEY = 'kestrel_settings_v1';

export interface TraderSettings {
  llmProvider: LlmProviderId;
  accountBalance: number;
  riskPerTradePct: number;
  strictMode: boolean;
  webPushEnabled: boolean;
  mt5TerminalPath: string;
  mt5SymbolSuffix: string;
  mt5AccountServer: string;
}

export const DEFAULT_SETTINGS: TraderSettings = {
  llmProvider: 'gemini',
  accountBalance: 25_000,
  riskPerTradePct: 1,
  strictMode: true,
  webPushEnabled: false,
  mt5TerminalPath: 'C:\\Program Files\\MetaTrader 5\\terminal64.exe',
  mt5SymbolSuffix: '',
  mt5AccountServer: '',
};

function userCacheKey(key: string, userId = auth.currentUser?.uid): string | null {
  return userId ? `${key}_${encodeURIComponent(userId)}` : null;
}

function readUserCache<T>(key: string, userId?: string): T[] {
  const cacheKey = userCacheKey(key, userId);
  if (!cacheKey) return [];
  try {
    const raw = localStorage.getItem(cacheKey);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed as T[] : [];
  } catch (error) {
    console.warn('Unable to read the local record cache.', error);
    return [];
  }
}

function writeUserCache<T>(key: string, items: T[], userId = auth.currentUser?.uid): void {
  const cacheKey = userCacheKey(key, userId);
  if (!cacheKey) return;
  try {
    localStorage.setItem(cacheKey, JSON.stringify(items));
  } catch (error) {
    console.warn('Unable to update the local record cache.', error);
  }
}

function cleanId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
}

export function loadLocalSettings(): TraderSettings {
  try {
    const raw = localStorage.getItem(LOCAL_SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;

    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return DEFAULT_SETTINGS;
    }

    const saved = parsed as Record<string, unknown>;
    const safeSettings: Partial<TraderSettings> = {
      ...(typeof saved.llmProvider === 'string' ? { llmProvider: saved.llmProvider as LlmProviderId } : {}),
      ...(typeof saved.accountBalance === 'number' ? { accountBalance: saved.accountBalance } : {}),
      ...(typeof saved.riskPerTradePct === 'number' ? { riskPerTradePct: saved.riskPerTradePct } : {}),
      ...(typeof saved.strictMode === 'boolean' ? { strictMode: saved.strictMode } : {}),
      ...(typeof saved.webPushEnabled === 'boolean' ? { webPushEnabled: saved.webPushEnabled } : {}),
      ...(typeof saved.mt5TerminalPath === 'string' ? { mt5TerminalPath: saved.mt5TerminalPath } : {}),
      ...(typeof saved.mt5SymbolSuffix === 'string' ? { mt5SymbolSuffix: saved.mt5SymbolSuffix } : {}),
      ...(typeof saved.mt5AccountServer === 'string' ? { mt5AccountServer: saved.mt5AccountServer } : {}),
    };

    if ('telegramBotToken' in saved || 'telegramChatId' in saved || 'mt5BridgeUrl' in saved) {
      localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(safeSettings));
    }
    return { ...DEFAULT_SETTINGS, ...safeSettings };
  } catch (error) {
    console.warn('Unable to load saved desk settings.', error);
    return DEFAULT_SETTINGS;
  }
}

export function applyEnvDefaultsIfUnset(
  current: TraderSettings,
  runtime: PublicRuntimeConfig
): TraderSettings {
  const hasSaved = Boolean(localStorage.getItem(LOCAL_SETTINGS_KEY));
  if (hasSaved) {
    return {
      ...current,
      mt5TerminalPath: current.mt5TerminalPath || runtime.mt5Defaults.terminalPath,
      mt5AccountServer: current.mt5AccountServer || runtime.mt5Defaults.accountServer,
      mt5SymbolSuffix: current.mt5SymbolSuffix || runtime.mt5Defaults.symbolSuffix,
    };
  }
  return {
    ...current,
    llmProvider: runtime.defaultProvider,
    strictMode: runtime.deskDefaults.strictMode,
    accountBalance: runtime.deskDefaults.accountBalance,
    riskPerTradePct: runtime.deskDefaults.riskPerTradePct,
    mt5TerminalPath: runtime.mt5Defaults.terminalPath || current.mt5TerminalPath,
    mt5AccountServer: runtime.mt5Defaults.accountServer,
    mt5SymbolSuffix: runtime.mt5Defaults.symbolSuffix,
  };
}

export function saveLocalSettings(settings: TraderSettings): void {
  try {
    localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(settings));
  } catch (error) {
    console.warn('Unable to save desk settings locally.', error);
  }
}

export function loadLocalSignals(userId?: string): DeepSignalResult[] {
  return readUserCache<DeepSignalResult>(LOCAL_SIGNALS_KEY, userId);
}

export async function persistSignal(signal: DeepSignalResult): Promise<void> {
  const response = await apiFetch('/api/db/signals', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(signal),
  });
  if (!response.ok) throw await responseError(response, 'Failed to save signal to Neon.');

  const existing = loadLocalSignals();
  writeUserCache(
    LOCAL_SIGNALS_KEY,
    [signal, ...existing.filter((item) => item.id !== signal.id)].slice(0, 25)
  );
}

export async function loadSignalsFromNeon(): Promise<DeepSignalResult[]> {
  const response = await apiFetch('/api/db/signals');
  if (!response.ok) throw await responseError(response, 'Failed to load Neon signals.');
  const data: unknown = await response.json();
  if (
    typeof data !== 'object' ||
    data === null ||
    !('items' in data) ||
    !Array.isArray(data.items)
  ) {
    throw new Error('Neon returned an invalid signal list.');
  }
  const signals = data.items as DeepSignalResult[];
  writeUserCache(LOCAL_SIGNALS_KEY, signals);
  return signals;
}

export async function loadJournalEntries(): Promise<JournalEntryRecord[]> {
  const response = await apiFetch('/api/db/journal');
  if (!response.ok) throw await responseError(response, 'Failed to load Neon journal entries.');
  const data: unknown = await response.json();
  if (
    typeof data !== 'object' ||
    data === null ||
    !('items' in data) ||
    !Array.isArray(data.items)
  ) {
    throw new Error('Neon returned an invalid journal list.');
  }
  const entries = data.items as JournalEntryRecord[];
  writeUserCache(LOCAL_JOURNAL_KEY, entries);
  return entries;
}

export async function saveJournalEntry(entry: JournalEntryRecord): Promise<JournalEntryRecord> {
  const normalized: JournalEntryRecord = { ...entry, id: cleanId(entry.id) };
  const response = await apiFetch('/api/db/journal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(normalized),
  });
  if (!response.ok) throw await responseError(response, 'Failed to save Neon journal entry.');

  const existing = loadLocalJournalEntries();
  writeUserCache(
    LOCAL_JOURNAL_KEY,
    [normalized, ...existing.filter((item) => item.id !== normalized.id)].slice(0, 100)
  );
  return normalized;
}

function loadLocalJournalEntries(): JournalEntryRecord[] {
  return readUserCache<JournalEntryRecord>(LOCAL_JOURNAL_KEY);
}

export async function removeJournalEntry(id: string): Promise<void> {
  const response = await apiFetch(`/api/db/journal/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!response.ok) throw await responseError(response, 'Failed to delete Neon journal entry.');

  writeUserCache(
    LOCAL_JOURNAL_KEY,
    loadLocalJournalEntries().filter((entry) => entry.id !== id)
  );
}

export async function persistBacktestRun(run: BacktestSimulationResult): Promise<void> {
  const response = await apiFetch('/api/db/backtests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(run),
  });
  if (!response.ok) throw await responseError(response, 'Failed to save Neon backtest.');
}
