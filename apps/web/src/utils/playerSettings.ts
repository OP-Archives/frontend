import type { PlayerSettings } from '@op/core';
import { safeLocalStorage } from './safeLocalStorage';

const PLAYER_SETTINGS_KEY = 'player-settings';

export const loadPlayerSettings = (): PlayerSettings => {
  try {
    const settings = safeLocalStorage.getItem(PLAYER_SETTINGS_KEY);
    return settings ? JSON.parse(settings) : { volume: 100, muted: false };
  } catch {
    return { volume: 100, muted: false };
  }
};

export const savePlayerSettings = (settings: PlayerSettings): void => {
  safeLocalStorage.setItem(PLAYER_SETTINGS_KEY, JSON.stringify(settings));
};
