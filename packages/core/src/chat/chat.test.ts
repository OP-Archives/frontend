import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ArchiveClient } from '../archive-client';
import type { Comment, VODUpload } from '../types';
import { ChatReplayEngine, buildChatFilter } from './engine';
import { adjustUsernameColor, buildEmoteLookup, resolveBadges, tokenizeMessage } from './emotes';
import { locateInParts, partTimeToVodTime, youtubeChatDelay, youtubeParts } from './youtube';

const comment = (id: number, t: number, text = `msg ${id}`): Comment => ({
  id: String(id),
  vod_id: 1,
  display_name: `user${id}`,
  content_offset_seconds: t,
  user_color: '#ff0000',
  created_at: '',
  message: [{ text }],
  user_badges: [],
});

/** Fake API: comments every second from 0..999, pages of 50, cursor = next start index. */
function fakeClient() {
  const all = Array.from({ length: 1000 }, (_, i) => comment(i, i));
  const calls: Record<string, string>[] = [];
  const comments = vi.fn(async (_t: string, _v: string, params?: Record<string, string>) => {
    calls.push(params ?? {});
    const start = params?.cursor ? Number(params.cursor) : Number(params?.content_offset_seconds ?? 0);
    const page = all.slice(start, start + 50);
    const next = start + 50 < all.length ? String(start + 50) : '';
    return { success: true, data: { comments: page, cursor: next } };
  });
  return { client: { vods: { comments } } as unknown as ArchiveClient, calls };
}

describe('ChatReplayEngine', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setup(startAt = 0) {
    let time = startAt;
    let playing = true;
    let messages: Comment[] = [];
    const { client, calls } = fakeClient();
    const engine = new ChatReplayEngine({
      client,
      tenant: 't',
      vodId: '1',
      getTime: () => time,
      isPlaying: () => playing,
      onMessages: (m) => (messages = m),
    });
    return {
      engine,
      calls,
      get messages() {
        return messages;
      },
      advance: async (seconds: number) => {
        for (let i = 0; i < seconds; i++) {
          time += 1;
          await vi.advanceTimersByTimeAsync(1000);
        }
      },
      seekTo: (t: number) => (time = t),
      setPlaying: (p: boolean) => (playing = p),
    };
  }

  it('loads at the current offset and releases messages as time passes', async () => {
    const s = setup(10);
    s.engine.play();
    await vi.advanceTimersByTimeAsync(400);
    expect(s.calls[0]).toEqual({ content_offset_seconds: '10' });
    expect(s.messages.at(-1)?.id).toBe('10');
    await s.advance(5);
    expect(s.messages.at(-1)?.id).toBe('15');
    expect(s.messages.map((m) => m.id)).toEqual(['10', '11', '12', '13', '14', '15']);
  });

  it('prefetches the next page by cursor and continues across pages', async () => {
    const s = setup(0);
    s.engine.play();
    await vi.advanceTimersByTimeAsync(400);
    await s.advance(60);
    expect(s.calls.some((c) => c.cursor === '50')).toBe(true);
    expect(s.messages.at(-1)?.id).toBe('60');
  });

  it('caps history at 200 messages', async () => {
    const s = setup(0);
    s.engine.play();
    await vi.advanceTimersByTimeAsync(400);
    await s.advance(260);
    expect(s.messages).toHaveLength(200);
    expect(s.messages.at(-1)?.id).toBe('260');
  });

  it('detects a forward seek outside the buffer and refetches at the new offset', async () => {
    const s = setup(0);
    s.engine.play();
    await vi.advanceTimersByTimeAsync(400);
    await s.advance(3);
    s.seekTo(500);
    await vi.advanceTimersByTimeAsync(1000);
    await vi.advanceTimersByTimeAsync(1000);
    expect(s.calls.at(-1)).toEqual({ content_offset_seconds: '500' });
    expect(s.messages[0]?.id).toBe('500');
    // Did not dump everything between 3 and 500.
    expect(s.messages.length).toBeLessThan(5);
  });

  it('clears and replays after seeking backwards inside the buffer', async () => {
    const s = setup(0);
    s.engine.play();
    await vi.advanceTimersByTimeAsync(400);
    await s.advance(30);
    s.seekTo(5);
    await vi.advanceTimersByTimeAsync(1000);
    expect(s.messages.at(-1)?.id).toBe('5');
  });

  it('stops releasing while paused', async () => {
    const s = setup(0);
    s.engine.play();
    await vi.advanceTimersByTimeAsync(400);
    s.engine.pause();
    s.setPlaying(false);
    const count = s.messages.length;
    await s.advance(10);
    expect(s.messages).toHaveLength(count);
  });

  it('applies the word filter', async () => {
    const s = setup(0);
    s.engine.update({ filter: buildChatFilter(['msg 3']) });
    s.engine.play();
    await vi.advanceTimersByTimeAsync(400);
    await s.advance(5);
    expect(s.messages.map((m) => m.id)).not.toContain('3');
  });
});

describe('tokenizeMessage', () => {
  const lookup = buildEmoteLookup({
    bttv_emotes: [{ id: 'b1', code: 'catJAM' }],
    seventv_emotes: [
      { id: 's1', code: 'PepeLaugh', name: 'PepeLaugh', flags: 0 },
      { id: 'z1', code: 'RainTime', name: 'RainTime', flags: 1 << 8 },
    ],
    ffz_emotes: [{ id: 7, text: 'monkaS' }],
  });

  it('finds third-party emotes, links and text', () => {
    const tokens = tokenizeMessage([{ text: 'hello catJAM world twitch.tv/op monkaS' }], lookup, 'twitch');
    expect(tokens.map((t) => t.type)).toEqual(['text', 'emote', 'text', 'link', 'emote']);
    expect(tokens[0]).toEqual({ type: 'text', text: 'hello', space: true });
    expect(tokens[3]).toMatchObject({ url: 'https://twitch.tv/op' });
  });

  it('stacks 7TV zero-width emotes on the previous emote', () => {
    const tokens = tokenizeMessage([{ text: 'PepeLaugh RainTime' }], lookup, 'twitch');
    expect(tokens).toHaveLength(1);
    expect(tokens[0]).toMatchObject({ type: 'emote', overlays: [{ id: 'z1' }] });
  });

  it('recognises the emote-set style zero-width flag too', () => {
    const l = buildEmoteLookup({
      seventv_emotes: [
        { id: 'a', code: 'A', flags: 0 },
        { id: 'b', code: 'B', flags: 1 },
      ],
    });
    expect(tokenizeMessage([{ text: 'A B' }], l, 'twitch')).toHaveLength(1);
  });

  it('treats 7TV emotes without the zero-width flag as normal', () => {
    const tokens = tokenizeMessage([{ text: 'catJAM PepeLaugh' }], lookup, 'twitch');
    expect(tokens.filter((t) => t.type === 'emote')).toHaveLength(2);
  });

  it('merges plain words and keeps emoji runs, including ZWJ sequences, intact', () => {
    const tokens = tokenizeMessage([{ text: 'so funny 😂😂 hi👨‍👩‍👧 🇺🇸' }], lookup, 'twitch');
    expect(tokens).toEqual([
      { type: 'text', text: 'so funny', space: true },
      { type: 'emoji', text: '😂😂', overlays: [], space: true },
      { type: 'text', text: 'hi' },
      { type: 'emoji', text: '👨‍👩‍👧', overlays: [], space: true },
      { type: 'emoji', text: '🇺🇸', overlays: [], space: true },
    ]);
  });

  it('stacks zero-width emotes on emoji too', () => {
    const tokens = tokenizeMessage([{ text: '😂 RainTime' }], lookup, 'twitch');
    expect(tokens).toMatchObject([{ type: 'emoji', overlays: [{ id: 'z1' }] }]);
  });

  it('uses platform emote fragments', () => {
    const tokens = tokenizeMessage(
      [{ text: 'Kappa', emote: { id: 'x', from: 0, emoteID: '25' } }, { text: ' hi' }],
      lookup,
      'twitch'
    );
    expect(tokens[0]).toMatchObject({ type: 'emote', emote: { id: '25', provider: 'Twitch' } });
  });
});

describe('badges and colors', () => {
  it('resolves twitch badges from channel then global sets', () => {
    const version = (id: string) => ({
      id,
      image_url_1x: `1-${id}`,
      image_url_2x: `2-${id}`,
      image_url_4x: '',
      title: '',
      description: '',
      click_action: '',
      click_url: null,
    });
    const badges = resolveBadges(
      [
        { setID: 'subscriber', version: '12' },
        { setID: 'vip', version: '1' },
      ],
      {
        platform: 'twitch',
        channel: [{ set_id: 'subscriber', versions: [version('12')] }],
        global: [{ set_id: 'vip', versions: [version('1')] }],
        kickBadges: {},
      }
    );
    expect(badges.map((b) => b.title)).toEqual(['12-Month Subscriber', 'vip']);
  });

  it('picks the highest kick subscriber milestone reached', () => {
    const badges = resolveBadges([{ setID: 'subscriber', badgeVersionId: '7' }], {
      platform: 'kick',
      channel: [],
      global: [],
      kickBadges: { subscriber_1: 'one', subscriber_6: 'six', subscriber_12: 'twelve' },
    });
    expect(badges[0].url).toBe('six');
  });

  it('lightens dark username colours', () => {
    expect(adjustUsernameColor('#000000')).toBe('#ffffff');
    expect(adjustUsernameColor('#00ff00')).toBe('#00ff00');
    expect(adjustUsernameColor('')).toBe('#8a2be2');
  });
});

describe('youtube parts', () => {
  const up = (part: number, duration: number, type: 'live' | 'vod' = 'vod'): VODUpload => ({
    id: part,
    upload_id: `yt${part}`,
    type,
    duration,
    part,
    status: 'done',
    thumbnail_url: '',
    created_at: '',
  });
  const parts = [up(1, 100), up(2, 200), up(3, 50)];

  it('maps whole-VOD time to parts and back', () => {
    expect(locateInParts(parts, 0)).toEqual({ index: 0, offset: 0 });
    expect(locateInParts(parts, 150)).toEqual({ index: 1, offset: 50 });
    expect(locateInParts(parts, 320)).toEqual({ index: 2, offset: 20 });
    expect(partTimeToVodTime(parts, 2, 20)).toBe(320);
  });

  it('prefers live parts and computes chat delay', () => {
    const vod = { duration: 400, vod_uploads: [up(2, 150, 'live'), up(1, 200), up(1, 100, 'live')] };
    expect(youtubeParts(vod).map((p) => p.upload_id)).toEqual(['yt1', 'yt2']);
    expect(youtubeChatDelay(vod, youtubeParts(vod))).toBe(150);
  });
});
