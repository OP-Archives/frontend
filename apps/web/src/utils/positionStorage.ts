import { MAX_POSITIONS, STORAGE_KEYS, resumeKey } from '@op/core';
import { safeLocalStorage } from './safeLocalStorage';

const readMap = (key: string): Record<string, number> => {
  try {
    return JSON.parse(safeLocalStorage.getItem(key) || '{}');
  } catch (error) {
    console.error(`Error parsing ${key}:`, error);
    return {};
  }
};

export const getResumePosition = (id: string, prefix: string = 'vod_', tenantId: string): number | null => {
  if (!tenantId) throw new Error('tenantId is required for getResumePosition');
  const positions = readMap(STORAGE_KEYS.positions);
  const key = resumeKey(tenantId, id, prefix);
  return positions[key] !== undefined ? parseFloat(String(positions[key])) : null;
};

export const saveResumePosition = (id: string, timestamp: number, prefix: string = 'vod_', tenantId: string): void => {
  if (!tenantId) throw new Error('tenantId is required for saveResumePosition');
  const positions = readMap(STORAGE_KEYS.positions);
  const updatedAt = readMap(STORAGE_KEYS.positionsUpdatedAt);

  const key = resumeKey(tenantId, id, prefix);
  positions[key] = timestamp;
  updatedAt[key] = Date.now();

  const keys = Object.keys(positions);
  if (keys.length > MAX_POSITIONS) {
    // Drop the least recently watched entries (entries from before sync existed count as oldest).
    keys
      .sort((a, b) => (updatedAt[a] ?? 0) - (updatedAt[b] ?? 0))
      .slice(0, keys.length - MAX_POSITIONS)
      .forEach((k) => {
        delete positions[k];
        delete updatedAt[k];
      });
  }

  safeLocalStorage.setItem(STORAGE_KEYS.positions, JSON.stringify(positions));
  safeLocalStorage.setItem(STORAGE_KEYS.positionsUpdatedAt, JSON.stringify(updatedAt));
};

export const clearResumePosition = (id: string, prefix: string = 'vod_', tenantId: string): void => {
  if (!tenantId) throw new Error('tenantId is required for clearResumePosition');
  const positions = readMap(STORAGE_KEYS.positions);
  const updatedAt = readMap(STORAGE_KEYS.positionsUpdatedAt);
  const key = resumeKey(tenantId, id, prefix);
  if (!(key in positions)) return;
  delete positions[key];
  delete updatedAt[key];
  safeLocalStorage.setItem(STORAGE_KEYS.positions, JSON.stringify(positions));
  safeLocalStorage.setItem(STORAGE_KEYS.positionsUpdatedAt, JSON.stringify(updatedAt));
};
