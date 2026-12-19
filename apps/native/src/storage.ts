import AsyncStorage from '@react-native-async-storage/async-storage';
import { MAX_POSITIONS, STORAGE_KEYS, resumeKey } from '@op/core';
import type { SyncStorage } from '@op/core';

/** Same keys and formats as the website's localStorage, so sync codes move freely between them. */
export const syncStorage: SyncStorage = {
  getItem: (key) => AsyncStorage.getItem(key),
  setItem: (key, value) => AsyncStorage.setItem(key, value),
};

async function readMap(key: string): Promise<Record<string, number>> {
  try {
    return JSON.parse((await AsyncStorage.getItem(key)) || '{}');
  } catch {
    return {};
  }
}

export async function getResumePosition(tenant: string, id: string, prefix = 'vod_'): Promise<number | null> {
  const positions = await readMap(STORAGE_KEYS.positions);
  const value = positions[resumeKey(tenant, id, prefix)];
  return value !== undefined ? Number(value) : null;
}

export async function saveResumePosition(tenant: string, id: string, seconds: number, prefix = 'vod_') {
  const [positions, updatedAt] = await Promise.all([
    readMap(STORAGE_KEYS.positions),
    readMap(STORAGE_KEYS.positionsUpdatedAt),
  ]);
  const key = resumeKey(tenant, id, prefix);
  positions[key] = seconds;
  updatedAt[key] = Date.now();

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

  await AsyncStorage.multiSet([
    [STORAGE_KEYS.positions, JSON.stringify(positions)],
    [STORAGE_KEYS.positionsUpdatedAt, JSON.stringify(updatedAt)],
  ]);
}

export async function clearResumePosition(tenant: string, id: string, prefix = 'vod_') {
  const [positions, updatedAt] = await Promise.all([
    readMap(STORAGE_KEYS.positions),
    readMap(STORAGE_KEYS.positionsUpdatedAt),
  ]);
  const key = resumeKey(tenant, id, prefix);
  if (!(key in positions)) return;
  delete positions[key];
  delete updatedAt[key];
  await AsyncStorage.multiSet([
    [STORAGE_KEYS.positions, JSON.stringify(positions)],
    [STORAGE_KEYS.positionsUpdatedAt, JSON.stringify(updatedAt)],
  ]);
}
