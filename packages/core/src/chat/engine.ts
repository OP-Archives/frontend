import type { ArchiveClient } from '../archive-client';
import type { Comment } from '../types';

export const MAX_CHAT_MESSAGES = 200;
/** When the viewer has scrolled up to read, keep more history so lines don't vanish under them. */
export const MAX_CHAT_MESSAGES_PINNED = 2000;
export const CHAT_LOOP_INTERVAL_MS = 1000;
export const CHAT_STATE_CHANGE_DELAY_MS = 300;
/** A time jump larger than this between ticks (beyond normal playback) counts as a seek. */
export const CHAT_SEEK_THRESHOLD_S = 5;

export interface ChatReplayOptions {
  client: ArchiveClient;
  tenant: string;
  vodId: string;
  /** Current VOD time in seconds, including any chat delay. Called every tick. */
  getTime: () => number;
  isPlaying: () => boolean;
  /** Return true to hide a message (word filter). Receives the plain text. */
  filter?: (text: string) => boolean;
  onMessages: (messages: Comment[]) => void;
  onLoadingChange?: (loading: boolean) => void;
  /** Comments found when (re)loading at a playback position (0 = no chat there). */
  onPage?: (count: number) => void;
  intervalMs?: number;
}

function isAbort(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { name?: string }).name === 'AbortError';
}

async function withRetry<T>(fn: () => Promise<T>, retries = 3, delayMs = 1000): Promise<T | null> {
  for (let i = 0; i < retries; i++) {
    try {
      return await fn();
    } catch (e) {
      if (isAbort(e)) throw e;
      if (i === retries - 1) {
        console.error('Chat fetch failed after retries:', e);
        return null;
      }
      await new Promise((r) => setTimeout(r, delayMs * (i + 1)));
    }
  }
  return null;
}

/**
 * Framework-free chat replay, shared by web and native.
 *
 * Holds one page of comments from the API, releases them as playback passes their
 * offsets, prefetches the next page by cursor, and refetches by offset after a seek.
 * Same algorithm as the web's useChatEngine, plus seek detection so players that
 * don't report seeks (e.g. native HLS) still resync.
 */
export class ChatReplayEngine {
  private opts: ChatReplayOptions;
  private comments: Comment[] = [];
  private cursor: string | null = null;
  private lastFetchedCursor: string | null = null;
  private stoppedAt = 0;
  private messages: Comment[] = [];
  private loop: ReturnType<typeof setInterval> | null = null;
  private resyncTimer: ReturnType<typeof setTimeout> | null = null;
  private fetchingNext = false;
  private generation = 0;
  private pinned = false;
  private lastTick: { time: number; wall: number } | null = null;
  private destroyed = false;

  constructor(opts: ChatReplayOptions) {
    this.opts = opts;
  }

  /** Swap callbacks (e.g. a new filter or delay) without losing state. */
  update(partial: Partial<Pick<ChatReplayOptions, 'getTime' | 'isPlaying' | 'filter'>>) {
    Object.assign(this.opts, partial);
  }

  /** Call when the viewer scrolls away from the newest message (true) or back (false). */
  setPinned(pinned: boolean) {
    this.pinned = pinned;
  }

  /** Call when playback starts or resumes, including after a seek. */
  play() {
    if (this.destroyed) return;
    if (this.resyncTimer) clearTimeout(this.resyncTimer);
    const time = this.opts.getTime();
    if (this.isOutsideBuffer(time)) {
      this.resyncTimer = setTimeout(() => this.resync(this.opts.getTime()), CHAT_STATE_CHANGE_DELAY_MS);
    } else {
      this.startLoop();
    }
  }

  /** Call when playback pauses, buffers or ends. */
  pause() {
    this.stopLoop();
    if (this.resyncTimer) clearTimeout(this.resyncTimer);
  }

  destroy() {
    this.destroyed = true;
    this.generation++;
    this.pause();
  }

  /** Exposed for tests: run one release step now. */
  tick() {
    if (this.destroyed || !this.opts.isPlaying()) {
      this.lastTick = null;
      return;
    }
    const time = this.opts.getTime();
    const now = Date.now();

    if (this.lastTick) {
      const expected = (now - this.lastTick.wall) / 1000;
      const actual = time - this.lastTick.time;
      // Allow for up to 2x playback speed before calling it a seek.
      if (actual < -CHAT_SEEK_THRESHOLD_S || actual > expected * 2 + CHAT_SEEK_THRESHOLD_S) {
        this.lastTick = { time, wall: now };
        if (this.isOutsideBuffer(time)) {
          this.resync(time);
          return;
        }
      }
    }
    this.lastTick = { time, wall: now };

    if (this.comments.length === 0) return;

    const prev = this.comments[this.stoppedAt - 1];
    if (this.stoppedAt > 0 && prev && prev.content_offset_seconds > time) {
      // Went backwards inside the current page.
      this.messages = [];
      this.stoppedAt = 0;
      this.emit();
    }

    let lastIndex = this.comments.length;
    for (let i = this.stoppedAt; i < this.comments.length; i++) {
      if (this.comments[i].content_offset_seconds > time) {
        lastIndex = i;
        break;
      }
    }
    if (this.stoppedAt === lastIndex && this.stoppedAt !== 0) return;

    const fresh: Comment[] = [];
    for (let i = this.stoppedAt; i < lastIndex; i++) {
      const c = this.comments[i];
      if (!c.message) continue;
      if (this.opts.filter?.(c.message.map((f) => f.text).join(' '))) continue;
      fresh.push(c);
    }

    if (fresh.length > 0) {
      const existing = new Set(this.messages.map((m) => m.id));
      const merged = this.messages.concat(fresh.filter((m) => !existing.has(m.id)));
      const max = this.pinned ? MAX_CHAT_MESSAGES_PINNED : MAX_CHAT_MESSAGES;
      if (merged.length > max) merged.splice(0, merged.length - max);
      this.messages = merged;
      this.stoppedAt = lastIndex;
      this.emit();
      if (!this.fetchingNext && this.comments.length === lastIndex) this.fetchNext();
    }
  }

  private emit() {
    this.opts.onMessages(this.messages);
  }

  private isOutsideBuffer(time: number): boolean {
    const c = this.comments;
    return c.length === 0 || time < c[0].content_offset_seconds || time > c[c.length - 1].content_offset_seconds;
  }

  private startLoop() {
    this.stopLoop();
    this.tick();
    this.loop = setInterval(() => this.tick(), this.opts.intervalMs ?? CHAT_LOOP_INTERVAL_MS);
  }

  private stopLoop() {
    if (this.loop) clearInterval(this.loop);
    this.loop = null;
    this.lastTick = null;
  }

  private async resync(time: number) {
    const gen = ++this.generation;
    this.stopLoop();
    this.stoppedAt = 0;
    this.comments = [];
    this.cursor = null;
    this.lastFetchedCursor = null;
    this.messages = [];
    this.emit();
    this.opts.onLoadingChange?.(true);

    const { client, tenant, vodId } = this.opts;
    const data = await withRetry(() =>
      client.vods
        .comments(tenant, vodId, { content_offset_seconds: String(Math.max(0, Math.floor(time))) })
        .then((r) => {
          if (!r.success) throw r;
          return r.data;
        })
    ).catch(() => null);

    if (gen !== this.generation || this.destroyed) return;
    if (data) {
      this.comments = data.comments;
      this.cursor = data.cursor;
    }
    this.opts.onPage?.(this.comments.length);
    this.opts.onLoadingChange?.(false);
    if (this.opts.isPlaying()) this.startLoop();
  }

  private fetchNext() {
    // No cursor means this was the last page.
    if (this.fetchingNext || !this.cursor || this.cursor === this.lastFetchedCursor) return;
    this.fetchingNext = true;
    this.lastFetchedCursor = this.cursor;
    const gen = this.generation;
    const { client, tenant, vodId } = this.opts;

    withRetry(() =>
      client.vods.comments(tenant, vodId, { cursor: this.cursor ?? '' }).then((r) => {
        if (!r.success) throw r;
        return r.data;
      })
    )
      .then((data) => {
        if (!data || gen !== this.generation) return;
        this.stoppedAt = 0;
        this.comments = data.comments;
        this.cursor = data.cursor;
      })
      .catch(() => {})
      .finally(() => {
        this.fetchingNext = false;
      });
  }
}

/** Same word filter the website builds from chat settings. */
export function buildChatFilter(words: string[] | undefined): ((text: string) => boolean) | undefined {
  const clean = (words ?? []).map((w) => w.trim()).filter(Boolean);
  if (clean.length === 0) return undefined;
  const escaped = clean.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`\\b(${escaped.join('|')})\\b`, 'i');
  return (text) => regex.test(text);
}
