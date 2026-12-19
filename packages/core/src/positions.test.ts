import { describe, expect, it, vi } from 'vitest';
import { createAsyncPositionStore, createPositionStore, resumeKey, setPosition } from './positions';
import { ResumeTracker } from './resume';
import { MAX_POSITIONS, STORAGE_KEYS } from './sync';

function mem() {
  const data: Record<string, string> = {};
  return {
    data,
    sync: { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) },
    async: {
      getItem: async (k: string) => data[k] ?? null,
      setItem: async (k: string, v: string) => void (data[k] = v),
    },
  };
}

describe('position stores', () => {
  it('sync and async stores read and write the same format', async () => {
    const m = mem();
    const web = createPositionStore(m.sync);
    const app = createAsyncPositionStore(m.async);
    web.save(resumeKey('op', '1'), 120);
    expect(await app.get('op_vod_1')).toBe(120);
    await app.save('op_vod_2', 50);
    expect(web.get('op_vod_2')).toBe(50);
    expect(Object.keys(JSON.parse(m.data[STORAGE_KEYS.positionsUpdatedAt]))).toEqual(['op_vod_1', 'op_vod_2']);
    web.clear('op_vod_1');
    expect(await app.get('op_vod_1')).toBeNull();
  });

  it('async saves fired together do not lose each other', async () => {
    const app = createAsyncPositionStore(mem().async);
    await Promise.all([app.save('a', 1), app.save('b', 2), app.save('c', 3)]);
    expect([await app.get('a'), await app.get('b'), await app.get('c')]).toEqual([1, 2, 3]);
  });

  it('prunes the least recently watched', () => {
    let maps = { positions: {}, updatedAt: {} };
    for (let i = 0; i <= MAX_POSITIONS; i++) maps = setPosition(maps, `k${i}`, i, 1000 + i);
    expect(Object.keys(maps.positions)).toHaveLength(MAX_POSITIONS);
    expect('k0' in maps.positions).toBe(false);
  });
});

describe('ResumeTracker', () => {
  it('saves on start, every interval while playing, on pause, and clears at the end', () => {
    const save = vi.fn();
    const clear = vi.fn();
    const t = new ResumeTracker({ save, clear }, 10_000);
    t.started(5, 0);
    t.playing(6, 1_000);
    t.playing(15, 10_000);
    t.paused(20);
    t.ended(false);
    expect(clear).not.toHaveBeenCalled();
    t.ended(true);
    expect(save.mock.calls.map((c) => c[0])).toEqual([5, 15, 20]);
    expect(clear).toHaveBeenCalledOnce();
  });
});
