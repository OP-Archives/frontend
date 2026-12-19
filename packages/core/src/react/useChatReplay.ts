import { useEffect, useMemo, useRef, useState } from 'react';
import { buildEmoteLookup, loadChatBadges, loadChatEmotes } from '../chat/emotes';
import type { ChatBadges, EmoteLookup } from '../chat/emotes';
import { ChatReplayEngine } from '../chat/engine';
import type { Comment } from '../types';
import { useArchive } from './context';

export interface UseChatReplayOptions {
  tenant: string;
  vodId: string;
  platform: string;
  twitchId?: number;
  /** Whole-VOD seconds including chat delay. Read every tick. */
  getTime: () => number;
  isPlaying: () => boolean;
  filter?: (text: string) => boolean;
}

export interface ChatReplay {
  messages: Comment[];
  loading: boolean;
  /** Comments in the currently loaded page (0 = nothing for this point in the VOD). */
  pageSize: number;
  lookup: EmoteLookup;
  badges?: ChatBadges;
  /** Playback started/resumed (also after seeks). */
  play: () => void;
  pause: () => void;
  /** The viewer scrolled away from the newest message (keeps more history). */
  setPinned: (pinned: boolean) => void;
}

/** Chat replay for any player: shared engine plus emote and badge loading. */
export function useChatReplay({
  tenant,
  vodId,
  platform,
  twitchId,
  getTime,
  isPlaying,
  filter,
}: UseChatReplayOptions): ChatReplay {
  const { client } = useArchive();
  const [messages, setMessages] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageSize, setPageSize] = useState(0);
  const [lookup, setLookup] = useState<EmoteLookup>(() => new Map());
  const [badges, setBadges] = useState<ChatBadges>();

  // Latest callbacks without recreating the engine.
  const getTimeRef = useRef(getTime);
  const isPlayingRef = useRef(isPlaying);
  useEffect(() => {
    getTimeRef.current = getTime;
    isPlayingRef.current = isPlaying;
  });

  const engine = useMemo(
    () =>
      new ChatReplayEngine({
        client,
        tenant,
        vodId,
        getTime: () => getTimeRef.current(),
        isPlaying: () => isPlayingRef.current(),
        onMessages: (m) => setMessages(m.slice()),
        onLoadingChange: setLoading,
        onPage: setPageSize,
      }),
    [client, tenant, vodId]
  );

  useEffect(() => () => engine.destroy(), [engine]);
  useEffect(() => engine.update({ filter }), [engine, filter]);

  useEffect(() => {
    const controller = new AbortController();
    loadChatEmotes({ client, tenant, vodId, twitchId, signal: controller.signal })
      .then((e) => setLookup(buildEmoteLookup(e)))
      .catch(() => {});
    loadChatBadges(client, tenant, platform).then((b) => {
      if (!controller.signal.aborted) setBadges(b);
    });
    return () => controller.abort();
  }, [client, tenant, vodId, twitchId, platform]);

  return useMemo(
    () => ({
      messages,
      loading,
      pageSize,
      lookup,
      badges,
      play: () => engine.play(),
      pause: () => engine.pause(),
      setPinned: (p: boolean) => engine.setPinned(p),
    }),
    [messages, loading, pageSize, lookup, badges, engine]
  );
}
