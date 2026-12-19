import { ChatReplayEngine, buildEmoteLookup, loadChatBadges, loadChatEmotes } from '@op/core';
import type { ChatBadges, Comment, EmoteLookup } from '@op/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { archiveClient } from './api';

interface Options {
  tenant: string;
  vodId: string;
  platform: string;
  twitchId?: number;
  /** Whole-VOD seconds including chat delay. */
  getTime: () => number;
  isPlaying: () => boolean;
  filter?: (text: string) => boolean;
}

export interface ChatReplay {
  messages: Comment[];
  loading: boolean;
  lookup: EmoteLookup;
  badges?: ChatBadges;
  /** Tell the engine playback started/resumed (also after seeks). */
  play: () => void;
  pause: () => void;
  setPinned: (pinned: boolean) => void;
}

/** React wrapper around the shared ChatReplayEngine plus emote/badge loading. */
export function useChatReplay({ tenant, vodId, platform, twitchId, getTime, isPlaying, filter }: Options): ChatReplay {
  const [messages, setMessages] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [lookup, setLookup] = useState<EmoteLookup>(() => new Map());
  const [badges, setBadges] = useState<ChatBadges>();

  // Latest callbacks without recreating the engine.
  const getTimeRef = useRef(getTime);
  const isPlayingRef = useRef(isPlaying);
  getTimeRef.current = getTime;
  isPlayingRef.current = isPlaying;

  const engine = useMemo(
    () =>
      new ChatReplayEngine({
        client: archiveClient,
        tenant,
        vodId,
        getTime: () => getTimeRef.current(),
        isPlaying: () => isPlayingRef.current(),
        onMessages: (m) => setMessages(m.slice()),
        onLoadingChange: setLoading,
      }),
    [tenant, vodId]
  );

  useEffect(() => () => engine.destroy(), [engine]);
  useEffect(() => engine.update({ filter }), [engine, filter]);

  useEffect(() => {
    const controller = new AbortController();
    loadChatEmotes({ client: archiveClient, tenant, vodId, twitchId, signal: controller.signal })
      .then((e) => setLookup(buildEmoteLookup(e)))
      .catch(() => {});
    loadChatBadges(archiveClient, tenant, platform).then(setBadges);
    return () => controller.abort();
  }, [tenant, vodId, twitchId, platform]);

  return useMemo(
    () => ({
      messages,
      loading,
      lookup,
      badges,
      play: () => engine.play(),
      pause: () => engine.pause(),
      setPinned: (p: boolean) => engine.setPinned(p),
    }),
    [messages, loading, lookup, badges, engine]
  );
}
