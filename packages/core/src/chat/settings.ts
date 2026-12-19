/**
 * Chat settings, stored as JSON under 'chat-settings' on every platform.
 * Each app uses the fields that make sense for it and leaves the rest untouched,
 * so sync codes carry them between web and native.
 */
export const CHAT_SETTINGS_KEY = 'chat-settings';

export interface ChatSettings {
  showTimestamp: boolean;
  filterWords: string[];
  messageFontSize: number;
  userChatDelay: number;
  /** Web only. */
  chatWidth?: number;
  fontFamily: string;
  chatOnLeft: boolean;
  /** Native only: whether the chat panel is open. */
  showChat: boolean;
}

export const DEFAULT_CHAT_SETTINGS: ChatSettings = {
  showTimestamp: false,
  filterWords: [],
  messageFontSize: 14,
  userChatDelay: 0,
  chatWidth: undefined,
  fontFamily: 'ui-sans-serif, system-ui, -apple-system, sans-serif',
  chatOnLeft: false,
  showChat: true,
};

/** Parse stored settings; anything missing or of the wrong type falls back to the default. */
export function parseChatSettings(raw: string | null): ChatSettings & { hasChatWidth: boolean } {
  let s: Record<string, unknown> = {};
  try {
    const parsed = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === 'object') s = parsed;
  } catch {
    // keep defaults
  }
  const d = DEFAULT_CHAT_SETTINGS;
  return {
    showTimestamp: s.showTimestamp !== undefined ? Boolean(s.showTimestamp) : d.showTimestamp,
    filterWords: Array.isArray(s.filterWords) ? s.filterWords.filter((w): w is string => typeof w === 'string') : [],
    messageFontSize:
      typeof s.messageFontSize === 'number' && s.messageFontSize > 0 ? s.messageFontSize : d.messageFontSize,
    userChatDelay: typeof s.userChatDelay === 'number' ? s.userChatDelay : d.userChatDelay,
    chatWidth: typeof s.chatWidth === 'number' ? s.chatWidth : undefined,
    hasChatWidth: typeof s.chatWidth === 'number',
    fontFamily: typeof s.fontFamily === 'string' && s.fontFamily ? s.fontFamily : d.fontFamily,
    chatOnLeft: s.chatOnLeft !== undefined ? Boolean(s.chatOnLeft) : d.chatOnLeft,
    showChat: typeof s.showChat === 'boolean' ? s.showChat : d.showChat,
  };
}

/** Merge a change into the stored JSON, keeping fields this app doesn't know about. */
export function patchChatSettings(raw: string | null, patch: Record<string, unknown>): string {
  let s: Record<string, unknown> = {};
  try {
    const parsed = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === 'object') s = parsed;
  } catch {
    // start fresh
  }
  return JSON.stringify({ ...s, ...patch });
}
