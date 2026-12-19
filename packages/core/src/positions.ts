import { MAX_POSITIONS, STORAGE_KEYS } from './sync';

/**
 * Resume positions, stored the same way on every platform:
 *   lastPlayed   = { "<tenant>_<prefix><id>": seconds }
 *   lastPlayedAt = { key: epochMs }   (used for sync merging and pruning)
 */
export interface PositionMaps {
  positions: Record<string, number>;
  updatedAt: Record<string, number>;
}

export function resumeKey(tenant: string, id: string, prefix: string = 'vod_'): string {
  return `${tenant}_${prefix}${id}`;
}

function parseMap(raw: string | null): Record<string, number> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/** Write a position and drop the least recently watched entries beyond the limit. */
export function setPosition(maps: PositionMaps, key: string, seconds: number, now = Date.now()): PositionMaps {
  const positions = { ...maps.positions, [key]: seconds };
  const updatedAt = { ...maps.updatedAt, [key]: now };
  const keys = Object.keys(positions);
  if (keys.length > MAX_POSITIONS) {
    keys
      .sort((a, b) => (updatedAt[a] ?? 0) - (updatedAt[b] ?? 0))
      .slice(0, keys.length - MAX_POSITIONS)
      .forEach((k) => {
        delete positions[k];
        delete updatedAt[k];
      });
  }
  return { positions, updatedAt };
}

export function removePosition(maps: PositionMaps, key: string): PositionMaps {
  const positions = { ...maps.positions };
  const updatedAt = { ...maps.updatedAt };
  delete positions[key];
  delete updatedAt[key];
  return { positions, updatedAt };
}

interface SyncKV {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
interface AsyncKV {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

/** Position store over synchronous storage (browser localStorage). */
export function createPositionStore(storage: SyncKV) {
  const read = (): PositionMaps => ({
    positions: parseMap(storage.getItem(STORAGE_KEYS.positions)),
    updatedAt: parseMap(storage.getItem(STORAGE_KEYS.positionsUpdatedAt)),
  });
  const write = (m: PositionMaps) => {
    storage.setItem(STORAGE_KEYS.positions, JSON.stringify(m.positions));
    storage.setItem(STORAGE_KEYS.positionsUpdatedAt, JSON.stringify(m.updatedAt));
  };
  return {
    get(key: string): number | null {
      const v = read().positions[key];
      return v !== undefined ? Number(v) : null;
    },
    save(key: string, seconds: number) {
      write(setPosition(read(), key, seconds));
    },
    clear(key: string) {
      const m = read();
      if (key in m.positions) write(removePosition(m, key));
    },
  };
}

/** Position store over asynchronous storage (React Native AsyncStorage). */
export function createAsyncPositionStore(storage: AsyncKV) {
  const read = async (): Promise<PositionMaps> => {
    const [p, u] = await Promise.all([
      storage.getItem(STORAGE_KEYS.positions),
      storage.getItem(STORAGE_KEYS.positionsUpdatedAt),
    ]);
    return { positions: parseMap(p), updatedAt: parseMap(u) };
  };
  const write = async (m: PositionMaps) => {
    await storage.setItem(STORAGE_KEYS.positions, JSON.stringify(m.positions));
    await storage.setItem(STORAGE_KEYS.positionsUpdatedAt, JSON.stringify(m.updatedAt));
  };
  // Serialize writes so two quick saves can't interleave their read-modify-write.
  let queue: Promise<unknown> = Promise.resolve();
  const enqueue = <T>(fn: () => Promise<T>) => {
    const next = queue.then(fn, fn);
    queue = next.catch(() => {});
    return next;
  };
  return {
    async get(key: string): Promise<number | null> {
      const v = (await read()).positions[key];
      return v !== undefined ? Number(v) : null;
    },
    save: (key: string, seconds: number) => enqueue(async () => write(setPosition(await read(), key, seconds))),
    clear: (key: string) =>
      enqueue(async () => {
        const m = await read();
        if (key in m.positions) await write(removePosition(m, key));
      }),
  };
}
