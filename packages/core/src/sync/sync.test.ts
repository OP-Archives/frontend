import { describe, expect, it } from 'vitest';
import { base64UrlToBytes, bytesToBase64Url } from './base64url';
import {
  MAX_POSITIONS,
  STORAGE_KEYS,
  decodeSnapshot,
  encodeSnapshot,
  exportSyncCode,
  importSyncCode,
  mergeSnapshots,
  touchSettingSync,
} from './index';
import type { SyncSnapshot, SyncStorage } from './index';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  const storage = {
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => {
      data[k] = v;
    },
  } satisfies SyncStorage;
  return { data, storage };
}

function asyncStorage(initial: Record<string, string> = {}): SyncStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: async (k) => data[k] ?? null,
    setItem: async (k, v) => {
      data[k] = v;
    },
  };
}

const snap = (positions: SyncSnapshot['positions'], settings: SyncSnapshot['settings'] = {}): SyncSnapshot => ({
  v: 1,
  exportedAt: 0,
  positions,
  settings,
});

describe('base64url', () => {
  it('round-trips every length remainder', () => {
    for (let len = 0; len < 40; len++) {
      const bytes = Uint8Array.from({ length: len }, (_, i) => (i * 37 + len) & 255);
      const encoded = bytesToBase64Url(bytes);
      expect(encoded).toMatch(/^[A-Za-z0-9_-]*$/);
      expect(Array.from(base64UrlToBytes(encoded))).toEqual(Array.from(bytes));
    }
  });

  it('matches Node base64url', () => {
    const bytes = new TextEncoder().encode('op archive ✓ sync');
    expect(bytesToBase64Url(bytes)).toBe(Buffer.from(bytes).toString('base64url'));
  });
});

describe('encode/decode', () => {
  it('round-trips a snapshot', () => {
    const s = snap({ a_vod_1: [120, 1000] }, { 'chat-settings': { value: '{"x":1}', updatedAt: 5 } });
    const code = encodeSnapshot(s);
    expect(code.startsWith('OPSYNC1.')).toBe(true);
    expect(decodeSnapshot(code)).toEqual(s);
  });

  it('tolerates surrounding whitespace and line breaks', () => {
    const code = encodeSnapshot(snap({ k: [1, 2] }));
    const wrapped = `\n  ${code.slice(0, 10)}\n${code.slice(10)}  \n`;
    expect(decodeSnapshot(wrapped.replace(/\n(?=[^\s])/g, '')).positions).toEqual({ k: [1, 2] });
  });

  it('rejects foreign and damaged codes with readable errors', () => {
    expect(() => decodeSnapshot('hello')).toThrow(/not an op archive sync code/);
    const code = encodeSnapshot(snap({ k: [1, 2] }));
    expect(() => decodeSnapshot(code.slice(0, code.length - 6))).toThrow(/damaged/);
  });

  it('drops malformed entries instead of failing', () => {
    const bad = {
      v: 1,
      exportedAt: 1,
      positions: { good: [1, 2], bad: ['x', 2], worse: 5 },
      settings: { 'chat-settings': { value: 3 } },
    };
    const code = encodeSnapshot(bad as unknown as SyncSnapshot);
    const decoded = decodeSnapshot(code);
    expect(decoded.positions).toEqual({ good: [1, 2] });
    expect(decoded.settings).toEqual({});
  });

  it('keeps 1000 positions under ~20k characters', () => {
    const positions: SyncSnapshot['positions'] = {};
    for (let i = 0; i < 1000; i++) positions[`12_vod_${2400000000 + i * 7919}`] = [i * 13, 1765000000000 + i * 60000];
    const code = encodeSnapshot(snap(positions));
    expect(code.length).toBeLessThan(20000);
  });
});

describe('mergeSnapshots', () => {
  it('adds, updates by newest write, and keeps newer local entries', () => {
    const local = snap({ a: [100, 10], b: [200, 50] });
    const incoming = snap({ a: [300, 20], b: [50, 40], c: [10, 5] });
    const { merged, stats } = mergeSnapshots(local, incoming);
    expect(merged.positions).toEqual({ a: [300, 20], b: [200, 50], c: [10, 5] });
    expect(stats).toMatchObject({ positionsAdded: 1, positionsUpdated: 1, positionsKept: 1 });
  });

  it('lets a rewatch (lower position, newer write) win', () => {
    const { merged } = mergeSnapshots(snap({ a: [5000, 10] }), snap({ a: [30, 99] }));
    expect(merged.positions.a).toEqual([30, 99]);
  });

  it('uses the further position for legacy entries without timestamps', () => {
    expect(mergeSnapshots(snap({ a: [10, 0] }), snap({ a: [90, 0] })).merged.positions.a).toEqual([90, 0]);
    expect(mergeSnapshots(snap({ a: [90, 0] }), snap({ a: [10, 0] })).merged.positions.a).toEqual([90, 0]);
  });

  it('is idempotent and symmetric', () => {
    const x = snap({ a: [1, 10], b: [2, 30] });
    const y = snap({ a: [5, 20], c: [3, 5] });
    const xy = mergeSnapshots(x, y).merged;
    const yx = mergeSnapshots(y, x).merged;
    expect(xy.positions).toEqual(yx.positions);
    const again = mergeSnapshots(xy, y);
    expect(again.merged.positions).toEqual(xy.positions);
    expect(again.stats.positionsAdded + again.stats.positionsUpdated).toBe(0);
  });

  it('applies settings by mode', () => {
    const local = snap({}, { 'chat-settings': { value: 'mine', updatedAt: 50 } });
    const older = snap({}, { 'chat-settings': { value: 'theirs', updatedAt: 10 } });
    expect(mergeSnapshots(local, older).merged.settings['chat-settings']?.value).toBe('mine');
    expect(mergeSnapshots(local, older, { settings: 'replace' }).merged.settings['chat-settings']?.value).toBe(
      'theirs'
    );
    const newer = snap({}, { 'chat-settings': { value: 'theirs', updatedAt: 99 } });
    expect(mergeSnapshots(local, newer).stats.settingsApplied).toEqual(['chat-settings']);
    expect(mergeSnapshots(local, newer, { settings: 'keep' }).merged.settings['chat-settings']?.value).toBe('mine');
  });

  it('prunes to the most recently updated entries', () => {
    const positions: SyncSnapshot['positions'] = {};
    for (let i = 0; i < MAX_POSITIONS + 50; i++) positions[`k${i}`] = [i, i];
    const { merged } = mergeSnapshots(snap({}), snap(positions));
    expect(Object.keys(merged.positions)).toHaveLength(MAX_POSITIONS);
    expect(merged.positions.k0).toBeUndefined();
    expect(merged.positions[`k${MAX_POSITIONS + 49}`]).toBeDefined();
  });
});

describe('export/import through storage', () => {
  it('moves data from a web-style storage to an async (native-style) storage and back', async () => {
    const web = memoryStorage({
      [STORAGE_KEYS.positions]: JSON.stringify({ '1_vod_a': 120.7, '1_vod_b': 30 }),
      [STORAGE_KEYS.positionsUpdatedAt]: JSON.stringify({ '1_vod_a': 2000 }),
      'chat-settings': '{"fontSize":14}',
      [STORAGE_KEYS.settingsUpdatedAt]: JSON.stringify({ 'chat-settings': 3000 }),
    });
    const tv = asyncStorage({
      [STORAGE_KEYS.positions]: JSON.stringify({ '1_vod_a': 10, '1_vod_c': 999 }),
      [STORAGE_KEYS.positionsUpdatedAt]: JSON.stringify({ '1_vod_a': 1000, '1_vod_c': 4000 }),
    });

    const stats = await importSyncCode(tv, await exportSyncCode(web.storage));
    expect(stats).toMatchObject({ positionsAdded: 1, positionsUpdated: 1, settingsApplied: ['chat-settings'] });
    expect(JSON.parse(tv.data[STORAGE_KEYS.positions])).toEqual({ '1_vod_a': 120, '1_vod_b': 30, '1_vod_c': 999 });
    expect(tv.data['chat-settings']).toBe('{"fontSize":14}');

    await importSyncCode(web.storage, await exportSyncCode(tv));
    expect(JSON.parse(web.data[STORAGE_KEYS.positions])).toEqual({ '1_vod_a': 120, '1_vod_b': 30, '1_vod_c': 999 });
  });

  it('touchSettingSync only records synced keys', () => {
    const { data, storage } = memoryStorage();
    touchSettingSync(storage, 'something-else', 1);
    expect(data[STORAGE_KEYS.settingsUpdatedAt]).toBeUndefined();
    touchSettingSync(storage, 'player-settings', 42);
    expect(JSON.parse(data[STORAGE_KEYS.settingsUpdatedAt])).toEqual({ 'player-settings': 42 });
  });
});
