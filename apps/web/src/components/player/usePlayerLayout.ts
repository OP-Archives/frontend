import { CHAT_SETTINGS_KEY, parseChatSettings } from '@op/core';
import { useEffect, useState } from 'react';
import { safeLocalStorage } from '@/utils/safeLocalStorage';

export function usePlayerLayout(_vodId: string) {
  const [isPortrait, setIsPortrait] = useState(window.matchMedia('(orientation: portrait)').matches);
  const [chatOnLeft, setChatOnLeft] = useState(false);

  useEffect(() => {
    // Desktop: width-based breakpoints (stricter for portrait-oriented displays); touch devices: orientation-based
    const mql = window.matchMedia(
      `(pointer: fine) and (orientation: landscape) and (max-width: 1024px),
       (pointer: fine) and (orientation: portrait) and (max-width: 1440px),
       (pointer: coarse) and (orientation: portrait)`
    );
    setIsPortrait(mql.matches);
    const handler = (e: MediaQueryListEvent) => setIsPortrait(e.matches);
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    setChatOnLeft(parseChatSettings(safeLocalStorage.getItem(CHAT_SETTINGS_KEY)).chatOnLeft);
  }, []);

  return { isPortrait, chatOnLeft, setChatOnLeft };
}
