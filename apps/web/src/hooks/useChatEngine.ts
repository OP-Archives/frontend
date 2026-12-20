import type { ChatBadges, Comment, EmoteLookup } from '@op/core';
import { useChatReplay } from '@op/core/react';
import { useState, useRef, useCallback, useEffect } from 'react';

interface UseChatEngineOptions {
  channel: string;
  vodId: string;
  platform: string;
  twitchId?: number;
  getCurrentTime: () => number;
  isPlaying: () => boolean;
  filter?: (text: string) => boolean;
  playerState?: number;
}

interface UseChatEngineReturn {
  messages: Comment[];
  scrolling: boolean;
  isLoading: boolean;
  commentsCount: number;
  lookup: EmoteLookup;
  badges?: ChatBadges;
  chatRef: React.RefObject<HTMLElement | null>;
  bottomAnchorRef: React.RefObject<HTMLDivElement | null>;
  handleScroll: () => void;
  scrollToBottom: () => void;
}

/**
 * Website chat: the shared replay engine (@op/core) drives which messages show;
 * this hook only adds browser scrolling (stick to bottom, pause when reading back).
 */
export function useChatEngine({
  channel,
  vodId,
  platform,
  twitchId,
  getCurrentTime,
  isPlaying,
  filter,
  playerState,
}: UseChatEngineOptions): UseChatEngineReturn {
  const chat = useChatReplay({
    tenant: channel,
    vodId,
    platform,
    twitchId,
    getTime: getCurrentTime,
    isPlaying,
    filter,
  });
  const { messages, play, pause, setPinned } = chat;

  const [scrolling, setScrolling] = useState(false);
  const chatRef = useRef<HTMLElement | null>(null);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);
  const isAutoScrollingRef = useRef(false);
  const isAtBottomRef = useRef(true);
  const lastScrollTopRef = useRef(0);
  const scrollRAFRef = useRef<number | null>(null);
  const scrollingRef = useRef(scrolling);

  useEffect(() => {
    scrollingRef.current = scrolling;
  }, [scrolling]);

  // Player state → engine (1 = playing; anything else pauses the release loop).
  useEffect(() => {
    if (playerState === undefined || playerState === -1) return;
    if (playerState === 1) play();
    else pause();
  }, [playerState, play, pause]);

  const setAtBottom = useCallback(
    (atBottom: boolean) => {
      isAtBottomRef.current = atBottom;
      setPinned(!atBottom);
    },
    [setPinned]
  );

  const scrollToBottom = useCallback(() => {
    if (!chatRef.current) return;
    setScrolling(false);
    scrollingRef.current = false;
    setAtBottom(true);
    isAutoScrollingRef.current = true;

    if (scrollingRef.current || !isAtBottomRef.current) {
      isAutoScrollingRef.current = false;
      return;
    }
    chatRef.current.scrollTop = chatRef.current.scrollHeight;
    setTimeout(() => {
      isAutoScrollingRef.current = false;
    }, 150);
  }, [setAtBottom]);

  const handleScroll = useCallback(() => {
    if (!chatRef.current || isAutoScrollingRef.current) return;
    if (scrollRAFRef.current) cancelAnimationFrame(scrollRAFRef.current);

    scrollRAFRef.current = requestAnimationFrame(() => {
      if (!chatRef.current) return;
      const { scrollTop, scrollHeight, clientHeight } = chatRef.current;
      const distanceFromBottom = scrollHeight - (scrollTop + clientHeight);

      if (distanceFromBottom <= 50) {
        setAtBottom(true);
        setScrolling(false);
        scrollingRef.current = false;
      } else if (scrollTop < lastScrollTopRef.current - 25) {
        setAtBottom(false);
        setScrolling(true);
        scrollingRef.current = true;
      }
      lastScrollTopRef.current = scrollTop;
    });
  }, [setAtBottom]);

  useEffect(() => {
    if (scrolling || !isAtBottomRef.current || messages.length === 0) return;
    scrollToBottom();
  }, [messages, scrolling, scrollToBottom]);

  useEffect(() => {
    const inner = chatRef.current?.firstElementChild;
    if (!inner) return;
    const resizeObserver = new ResizeObserver(() => {
      if (isAtBottomRef.current && !scrollingRef.current && chatRef.current) {
        chatRef.current.scrollTop = chatRef.current.scrollHeight;
        lastScrollTopRef.current = chatRef.current.scrollTop;
      }
    });
    resizeObserver.observe(inner);
    return () => resizeObserver.disconnect();
  }, []);

  useEffect(() => {
    const anchor = bottomAnchorRef.current;
    if (!anchor || !chatRef.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !isAutoScrollingRef.current) {
          setAtBottom(true);
          setScrolling(false);
          scrollingRef.current = false;
        }
      },
      { root: chatRef.current, rootMargin: '0px 0px 100px 0px', threshold: 0 }
    );
    observer.observe(anchor);
    return () => {
      observer.disconnect();
      if (scrollRAFRef.current) cancelAnimationFrame(scrollRAFRef.current);
    };
  }, [setAtBottom]);

  return {
    messages,
    scrolling,
    isLoading: chat.loading,
    commentsCount: chat.pageSize,
    lookup: chat.lookup,
    badges: chat.badges,
    chatRef,
    bottomAnchorRef,
    handleScroll,
    scrollToBottom,
  };
}
