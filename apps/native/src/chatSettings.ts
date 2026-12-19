import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '@op/core';
import { useCallback, useEffect, useState } from 'react';

/**
 * Chat settings live under the same 'chat-settings' key and JSON shape as the website,
 * so they travel in sync codes. Fields the app doesn't use (chatWidth, fontFamily, ...)
 * are kept untouched.
 */
export interface NativeChatSettings {
  showTimestamp: boolean;
  messageFontSize: number;
  userChatDelay: number;
  filterWords: string[];
  showChat: boolean;
}

const KEY = 'chat-settings';
const DEFAULTS: NativeChatSettings = {
  showTimestamp: false,
  messageFontSize: 14,
  userChatDelay: 0,
  filterWords: [],
  showChat: true,
};

async function readRaw(): Promise<Record<string, unknown>> {
  try {
    return JSON.parse((await AsyncStorage.getItem(KEY)) || '{}');
  } catch {
    return {};
  }
}

async function write(patch: Partial<NativeChatSettings>) {
  const current = await readRaw();
  const meta = JSON.parse((await AsyncStorage.getItem(STORAGE_KEYS.settingsUpdatedAt)) || '{}');
  meta[KEY] = Date.now();
  await AsyncStorage.multiSet([
    [KEY, JSON.stringify({ ...current, ...patch })],
    [STORAGE_KEYS.settingsUpdatedAt, JSON.stringify(meta)],
  ]);
}

export function useChatSettings() {
  const [settings, setSettings] = useState<NativeChatSettings>(DEFAULTS);

  useEffect(() => {
    readRaw().then((raw) =>
      setSettings({
        showTimestamp: typeof raw.showTimestamp === 'boolean' ? raw.showTimestamp : DEFAULTS.showTimestamp,
        messageFontSize: typeof raw.messageFontSize === 'number' ? raw.messageFontSize : DEFAULTS.messageFontSize,
        userChatDelay: typeof raw.userChatDelay === 'number' ? raw.userChatDelay : DEFAULTS.userChatDelay,
        filterWords: Array.isArray(raw.filterWords) ? (raw.filterWords as string[]) : DEFAULTS.filterWords,
        showChat: typeof raw.showChat === 'boolean' ? raw.showChat : DEFAULTS.showChat,
      })
    );
  }, []);

  const update = useCallback((patch: Partial<NativeChatSettings>) => {
    setSettings((s) => ({ ...s, ...patch }));
    write(patch).catch(() => {});
  }, []);

  return [settings, update] as const;
}
