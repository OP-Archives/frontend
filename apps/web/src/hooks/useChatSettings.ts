import {
  CHAT_SETTINGS_KEY,
  DEFAULT_CHAT_SETTINGS,
  buildChatFilter,
  parseChatSettings,
  patchChatSettings,
} from '@op/core';
import { useState, useEffect, useCallback } from 'react';
import { useDebouncedCallback } from '@/hooks/debounceHelper';
import { DEFAULT_CHAT_WIDTH_MOBILE, DEFAULT_CHAT_WIDTH_TABLET, DEFAULT_CHAT_WIDTH_DESKTOP } from '@/utils/constants';
import { safeLocalStorage } from '@/utils/safeLocalStorage';

const DEFAULT_SETTINGS = DEFAULT_CHAT_SETTINGS;

function getResponsiveDefaultWidth(): number | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window.innerWidth;
  if (w <= 600) return DEFAULT_CHAT_WIDTH_MOBILE;
  if (w <= 900) return DEFAULT_CHAT_WIDTH_TABLET;
  return DEFAULT_CHAT_WIDTH_DESKTOP;
}

export interface UseChatSettingsReturn {
  showTimestamp: boolean;
  setShowTimestamp: (v: boolean) => void;
  chatWidth: number | undefined;
  setChatWidth: (v: number | undefined) => void;
  fontFamily: string;
  setFontFamily: (v: string) => void;
  messageFontSize: number;
  setMessageFontSize: (v: number) => void;
  chatOnLeft: boolean;
  setChatOnLeft: (v: boolean) => void;
  /** Word filter from the saved filterWords (shared with the app). */
  chatFilter: ((text: string) => boolean) | undefined;
  userChatDelay: number;
  setUserChatDelay: (v: number) => void;
  resetAll: () => void;
  saveSetting: (key: string, value: unknown) => void;
}

export function useChatSettings(): UseChatSettingsReturn {
  const [showTimestamp, setShowTimestamp] = useState(DEFAULT_SETTINGS.showTimestamp);
  const [chatWidth, setChatWidth] = useState<number | undefined>(DEFAULT_SETTINGS.chatWidth);
  const [fontFamily, setFontFamily] = useState(DEFAULT_SETTINGS.fontFamily);
  const [messageFontSize, setMessageFontSize] = useState(DEFAULT_SETTINGS.messageFontSize);
  const [chatOnLeft, setChatOnLeft] = useState(DEFAULT_SETTINGS.chatOnLeft);
  const [chatFilter, setChatFilter] = useState<((text: string) => boolean) | undefined>(undefined);
  const [userChatDelay, setUserChatDelay] = useState(DEFAULT_SETTINGS.userChatDelay);
  const loadSettings = useCallback(() => {
    const settings = parseChatSettings(safeLocalStorage.getItem(CHAT_SETTINGS_KEY));
    if (settings.hasChatWidth) setChatWidth(settings.chatWidth);
    setShowTimestamp(settings.showTimestamp);
    setFontFamily(settings.fontFamily);
    setMessageFontSize(settings.messageFontSize);
    setChatOnLeft(settings.chatOnLeft);
    setChatFilter(() => buildChatFilter(settings.filterWords));

    if (!settings.hasChatWidth) {
      const responsiveDefault = getResponsiveDefaultWidth();
      if (responsiveDefault !== undefined) setChatWidth(responsiveDefault);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    document.documentElement.style.setProperty('--chat-font-family', fontFamily);
  }, [fontFamily]);

  useEffect(() => {
    document.documentElement.style.setProperty('--chat-font-size-message', `${messageFontSize}px`);
    document.documentElement.style.setProperty(
      '--chat-font-size-timestamp',
      `${Math.round(messageFontSize * 0.857)}px`
    );
  }, [messageFontSize]);

  useEffect(() => {
    const reloadFilter = () =>
      setChatFilter(() => buildChatFilter(parseChatSettings(safeLocalStorage.getItem(CHAT_SETTINGS_KEY)).filterWords));
    window.addEventListener('chat-settings-updated', reloadFilter);
    return () => window.removeEventListener('chat-settings-updated', reloadFilter);
  }, []);

  const saveSetting = useCallback((key: string, value: unknown) => {
    safeLocalStorage.setItem(
      CHAT_SETTINGS_KEY,
      patchChatSettings(safeLocalStorage.getItem(CHAT_SETTINGS_KEY), { [key]: value })
    );
    if (key === 'filterWords') {
      window.dispatchEvent(new Event('chat-settings-updated'));
    }
  }, []);

  const debouncedDelayChange = useDebouncedCallback((value: unknown) => {
    if (!isNaN(Number(value))) {
      setUserChatDelay(Number(value));
    }
  }, 300);

  const resetAll = useCallback(() => {
    safeLocalStorage.setItem(CHAT_SETTINGS_KEY, '{}');
    setChatWidth(DEFAULT_SETTINGS.chatWidth);
    setShowTimestamp(DEFAULT_SETTINGS.showTimestamp);
    setFontFamily(DEFAULT_SETTINGS.fontFamily);
    setMessageFontSize(DEFAULT_SETTINGS.messageFontSize);
    setChatOnLeft(DEFAULT_SETTINGS.chatOnLeft);
    setUserChatDelay(DEFAULT_SETTINGS.userChatDelay);
    setChatFilter(undefined);
    document.documentElement.style.removeProperty('--chat-font-family');
    document.documentElement.style.removeProperty('--chat-font-size-message');
    document.documentElement.style.removeProperty('--chat-font-size-timestamp');
  }, []);

  return {
    showTimestamp,
    setShowTimestamp,
    chatWidth,
    setChatWidth,
    fontFamily,
    setFontFamily,
    messageFontSize,
    setMessageFontSize,
    chatOnLeft,
    setChatOnLeft,
    chatFilter,
    userChatDelay,
    setUserChatDelay: debouncedDelayChange,
    resetAll,
    saveSetting,
  };
}
