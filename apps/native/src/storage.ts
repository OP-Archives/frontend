import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncPositionStore, resumeKey } from '@op/core';
import type { SyncStorage } from '@op/core';

/** Same keys and formats as the website's localStorage, so sync codes move freely between them. */
export const syncStorage: SyncStorage = {
  getItem: (key) => AsyncStorage.getItem(key),
  setItem: (key, value) => AsyncStorage.setItem(key, value),
};

const positions = createAsyncPositionStore({
  getItem: (key) => AsyncStorage.getItem(key),
  setItem: (key, value) => AsyncStorage.setItem(key, value),
});

export const getResumePosition = (tenant: string, id: string, prefix = 'vod_') =>
  positions.get(resumeKey(tenant, id, prefix));

export const saveResumePosition = (tenant: string, id: string, seconds: number, prefix = 'vod_') =>
  positions.save(resumeKey(tenant, id, prefix), seconds);

export const clearResumePosition = (tenant: string, id: string, prefix = 'vod_') =>
  positions.clear(resumeKey(tenant, id, prefix));
