import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import { base64UrlToBytes, bytesToBase64Url } from './base64url';

/**
 * Backend-free cross-device sync.
 *
 * One device exports a snapshot of its local data as a text code; another device
 * imports it and merges it into its own storage. Nothing is sent to any server.
 * Merging is per entry, newest write wins, so importing in either direction is safe
 * and importing the same code twice changes nothing.
 */

/** Storage keys shared by web (localStorage) and native (AsyncStorage/MMKV). */
export const STORAGE_KEYS = {
  /** Resume positions: { "<tenantId>_<prefix><id>": seconds } */
  positions: 'lastPlayed',
  /** When each resume position was last written: { key: epochMs } */
  positionsUpdatedAt: 'lastPlayedAt',
  /** When each synced setting was last written: { storageKey: epochMs } */
  settingsUpdatedAt: 'sync-meta',
} as const;

/** Settings blobs that travel with a sync code. Values are stored as JSON strings. */
export const SYNCED_SETTINGS_KEYS = ['chat-settings', 'player-settings'] as const;
export type SyncedSettingsKey = (typeof SYNCED_SETTINGS_KEYS)[number];

export const MAX_POSITIONS = 1000;
export const SYNC_CODE_PREFIX = 'OPSYNC1.';

/** Minimal key-value storage. Sync or async, so localStorage and AsyncStorage both fit. */
export interface SyncStorage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
}

/** [positionSeconds, updatedAtMs] */
export type PositionEntry = [number, number];

export interface SyncSnapshot {
  v: 1;
  exportedAt: number;
  positions: Record<string, PositionEntry>;
  settings: Partial<Record<SyncedSettingsKey, { value: string; updatedAt: number }>>;
}

export type SettingsMode = 'newest' | 'replace' | 'keep';

export interface MergeStats {
  positionsAdded: number;
  positionsUpdated: number;
  positionsKept: number;
  settingsApplied: SyncedSettingsKey[];
}

function parseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Read everything that syncs from storage. */
export async function collectSnapshot(storage: SyncStorage, now = Date.now()): Promise<SyncSnapshot> {
  const positionsRaw = parseJson<Record<string, unknown>>(await storage.getItem(STORAGE_KEYS.positions), {});
  const positionsAt = parseJson<Record<string, number>>(await storage.getItem(STORAGE_KEYS.positionsUpdatedAt), {});
  const settingsAt = parseJson<Record<string, number>>(await storage.getItem(STORAGE_KEYS.settingsUpdatedAt), {});

  const positions: Record<string, PositionEntry> = {};
  for (const [key, value] of Object.entries(positionsRaw)) {
    const seconds = typeof value === 'number' ? value : parseFloat(String(value));
    if (!Number.isFinite(seconds)) continue;
    // Whole seconds keep the code short; resume precision below 1s doesn't matter.
    positions[key] = [Math.floor(seconds), positionsAt[key] ?? 0];
  }

  const settings: SyncSnapshot['settings'] = {};
  for (const key of SYNCED_SETTINGS_KEYS) {
    const value = await storage.getItem(key);
    if (value != null) settings[key] = { value, updatedAt: settingsAt[key] ?? 0 };
  }

  return { v: 1, exportedAt: now, positions, settings };
}

/** Keep the most recently updated positions, at most `max`. */
export function prunePositions(positions: Record<string, PositionEntry>, max = MAX_POSITIONS) {
  const entries = Object.entries(positions);
  if (entries.length <= max) return positions;
  entries.sort((a, b) => b[1][1] - a[1][1]);
  return Object.fromEntries(entries.slice(0, max));
}

/** Pure merge of an incoming snapshot into a local one. */
export function mergeSnapshots(
  local: SyncSnapshot,
  incoming: SyncSnapshot,
  options: { settings?: SettingsMode } = {}
): { merged: SyncSnapshot; stats: MergeStats } {
  const mode = options.settings ?? 'newest';
  const stats: MergeStats = { positionsAdded: 0, positionsUpdated: 0, positionsKept: 0, settingsApplied: [] };
  const positions: Record<string, PositionEntry> = { ...local.positions };

  for (const [key, theirs] of Object.entries(incoming.positions)) {
    const mine = positions[key];
    if (!mine) {
      positions[key] = theirs;
      stats.positionsAdded++;
      continue;
    }
    const [mySec, myAt] = mine;
    const [theirSec, theirAt] = theirs;
    // Newest write wins. Entries written before sync existed have no timestamp (0):
    // between two of those, keep whichever got further.
    const takeTheirs = theirAt > myAt || (theirAt === myAt && myAt === 0 && theirSec > mySec);
    if (takeTheirs && (theirSec !== mySec || theirAt !== myAt)) {
      positions[key] = theirs;
      stats.positionsUpdated++;
    } else {
      stats.positionsKept++;
    }
  }

  const settings: SyncSnapshot['settings'] = { ...local.settings };
  if (mode !== 'keep') {
    for (const key of SYNCED_SETTINGS_KEYS) {
      const theirs = incoming.settings[key];
      if (!theirs) continue;
      const mine = settings[key];
      const apply = mode === 'replace' || !mine || theirs.updatedAt > mine.updatedAt;
      if (apply && theirs.value !== mine?.value) {
        settings[key] = theirs;
        stats.settingsApplied.push(key);
      }
    }
  }

  return {
    merged: { v: 1, exportedAt: local.exportedAt, positions: prunePositions(positions), settings },
    stats,
  };
}

/** Write a snapshot back to storage, replacing the synced keys. */
export async function applySnapshot(storage: SyncStorage, snapshot: SyncSnapshot): Promise<void> {
  const positions: Record<string, number> = {};
  const positionsAt: Record<string, number> = {};
  for (const [key, [seconds, updatedAt]] of Object.entries(snapshot.positions)) {
    positions[key] = seconds;
    if (updatedAt) positionsAt[key] = updatedAt;
  }
  await storage.setItem(STORAGE_KEYS.positions, JSON.stringify(positions));
  await storage.setItem(STORAGE_KEYS.positionsUpdatedAt, JSON.stringify(positionsAt));

  const settingsAt = parseJson<Record<string, number>>(await storage.getItem(STORAGE_KEYS.settingsUpdatedAt), {});
  for (const key of SYNCED_SETTINGS_KEYS) {
    const entry = snapshot.settings[key];
    if (!entry) continue;
    await storage.setItem(key, entry.value);
    if (entry.updatedAt) settingsAt[key] = entry.updatedAt;
  }
  await storage.setItem(STORAGE_KEYS.settingsUpdatedAt, JSON.stringify(settingsAt));
}

/** Snapshot → compact, copy-pasteable text code. */
export function encodeSnapshot(snapshot: SyncSnapshot): string {
  const bytes = deflateSync(strToU8(JSON.stringify(snapshot)), { level: 9 });
  return SYNC_CODE_PREFIX + bytesToBase64Url(bytes);
}

function isPositionEntry(v: unknown): v is PositionEntry {
  return Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}

/** Text code → validated snapshot. Throws a readable error for bad or foreign codes. */
export function decodeSnapshot(code: string): SyncSnapshot {
  const trimmed = code.trim();
  if (!trimmed.startsWith(SYNC_CODE_PREFIX)) throw new Error('This is not an op archive sync code.');

  let data: unknown;
  try {
    data = JSON.parse(strFromU8(inflateSync(base64UrlToBytes(trimmed.slice(SYNC_CODE_PREFIX.length)))));
  } catch {
    throw new Error('This sync code is damaged or incomplete. Copy it again.');
  }

  const s = data as Partial<SyncSnapshot>;
  if (!s || s.v !== 1 || typeof s.positions !== 'object' || typeof s.settings !== 'object') {
    throw new Error('This sync code is from an unsupported version.');
  }

  const positions: Record<string, PositionEntry> = {};
  for (const [key, value] of Object.entries(s.positions ?? {})) {
    if (isPositionEntry(value)) positions[key] = value;
  }
  const settings: SyncSnapshot['settings'] = {};
  for (const key of SYNCED_SETTINGS_KEYS) {
    const entry = s.settings?.[key];
    if (entry && typeof entry.value === 'string' && typeof entry.updatedAt === 'number') settings[key] = entry;
  }
  return { v: 1, exportedAt: typeof s.exportedAt === 'number' ? s.exportedAt : 0, positions, settings };
}

/** Read local data and return a sync code to copy to another device. */
export async function exportSyncCode(storage: SyncStorage): Promise<string> {
  return encodeSnapshot(await collectSnapshot(storage));
}

/** Merge a sync code from another device into local storage. */
export async function importSyncCode(
  storage: SyncStorage,
  code: string,
  options: { settings?: SettingsMode } = {}
): Promise<MergeStats> {
  const incoming = decodeSnapshot(code);
  const local = await collectSnapshot(storage);
  const { merged, stats } = mergeSnapshots(local, incoming, options);
  await applySnapshot(storage, merged);
  return stats;
}

/** Record when a synced setting changed. Call after writing one of SYNCED_SETTINGS_KEYS. */
export function touchSettingSync(
  storage: { getItem(k: string): string | null; setItem(k: string, v: string): void },
  key: string,
  now = Date.now()
) {
  if (!(SYNCED_SETTINGS_KEYS as readonly string[]).includes(key)) return;
  const meta = parseJson<Record<string, number>>(storage.getItem(STORAGE_KEYS.settingsUpdatedAt), {});
  meta[key] = now;
  storage.setItem(STORAGE_KEYS.settingsUpdatedAt, JSON.stringify(meta));
}
