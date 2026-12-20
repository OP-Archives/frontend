import { touchSettingSync } from '@op/core';
import type { SyncStorage } from '@op/core';

const rawStorage = {
  getItem(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch (error) {
      console.warn('localStorage read failed:', error);
      return null;
    }
  },
  setItem(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch (error) {
      console.warn('localStorage write failed:', error);
    }
  },
};

export const safeLocalStorage = {
  getItem: rawStorage.getItem,
  /** Writes the value and, for settings that sync across devices, records when it changed. */
  setItem(key: string, value: string) {
    rawStorage.setItem(key, value);
    touchSettingSync(rawStorage, key);
  },
  removeItem(key: string) {
    try {
      localStorage.removeItem(key);
    } catch (error) {
      console.warn('localStorage remove failed:', error);
    }
  },
};

/** Storage for import/export: plain reads and writes, without touching sync timestamps. */
export const syncStorage: SyncStorage = rawStorage;
