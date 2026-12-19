import AsyncStorage from '@react-native-async-storage/async-storage';
import { CHAT_SETTINGS_KEY, DEFAULT_CHAT_SETTINGS, STORAGE_KEYS, parseChatSettings, patchChatSettings } from '@op/core';
import type { ChatSettings } from '@op/core';
import { useCallback, useEffect, useState } from 'react';

/** Chat settings in the shared 'chat-settings' format (see @op/core), so they travel in sync codes. */
export type NativeChatSettings = ChatSettings;

async function write(patch: Partial<ChatSettings>) {
  const [raw, metaRaw] = await Promise.all([
    AsyncStorage.getItem(CHAT_SETTINGS_KEY),
    AsyncStorage.getItem(STORAGE_KEYS.settingsUpdatedAt),
  ]);
  let meta: Record<string, number> = {};
  try {
    meta = JSON.parse(metaRaw || '{}');
  } catch {
    // start fresh
  }
  meta[CHAT_SETTINGS_KEY] = Date.now();
  await AsyncStorage.multiSet([
    [CHAT_SETTINGS_KEY, patchChatSettings(raw, patch)],
    [STORAGE_KEYS.settingsUpdatedAt, JSON.stringify(meta)],
  ]);
}

export function useChatSettings() {
  const [settings, setSettings] = useState<ChatSettings>(DEFAULT_CHAT_SETTINGS);

  useEffect(() => {
    AsyncStorage.getItem(CHAT_SETTINGS_KEY).then((raw) => setSettings(parseChatSettings(raw)));
  }, []);

  const update = useCallback((patch: Partial<ChatSettings>) => {
    setSettings((s) => ({ ...s, ...patch }));
    write(patch).catch(() => {});
  }, []);

  return [settings, update] as const;
}
