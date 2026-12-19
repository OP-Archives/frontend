import { createPositionStore, resumeKey } from '@op/core';
import { safeLocalStorage } from './safeLocalStorage';

/** Resume positions in localStorage, using the shared store (same format as the native app). */
export const positionStore = createPositionStore(safeLocalStorage);

export const getResumePosition = (id: string, prefix: string = 'vod_', tenantId: string): number | null => {
  if (!tenantId) throw new Error('tenantId is required for getResumePosition');
  return positionStore.get(resumeKey(tenantId, id, prefix));
};

export const saveResumePosition = (id: string, timestamp: number, prefix: string = 'vod_', tenantId: string): void => {
  if (!tenantId) throw new Error('tenantId is required for saveResumePosition');
  positionStore.save(resumeKey(tenantId, id, prefix), timestamp);
};

export const clearResumePosition = (id: string, prefix: string = 'vod_', tenantId: string): void => {
  if (!tenantId) throw new Error('tenantId is required for clearResumePosition');
  positionStore.clear(resumeKey(tenantId, id, prefix));
};
