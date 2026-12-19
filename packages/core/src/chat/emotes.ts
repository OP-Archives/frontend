import type { ArchiveClient } from '../archive-client';
import type {
  Badge,
  BttvEmote,
  Comment,
  EmoteEntry,
  EmoteProvider,
  EmotesResponse,
  FfzEmote,
  SevenTVEmote,
  UserBadge,
} from '../types';

const TWITCH_CDN = 'https://static-cdn.jtvnw.net';
const FFZ_CDN = 'https://cdn.frankerfacez.com/emote';
const BTTV_CDN = 'https://cdn.betterttv.net/emote';
const SEVENTV_CDN = 'https://cdn.7tv.app/emote';
const KICK_CDN = 'https://files.kick.com/emotes';

const BTTV_API = 'https://api.betterttv.net/3';
const SEVENTV_API = 'https://7tv.io/v3';
const FFZ_API = 'https://api.frankerfacez.com/v1';

const URL_REGEX = /^(https?:\/\/)?[\w.-]+\.[\w/.-]+$/i;
// 7TV marks zero-width emotes with bit 8 on the emote itself, or bit 0 on the
// emote-set entry ("active emote"). Archived sets can carry either.
const SEVENTV_ZERO_WIDTH = (1 << 8) | (1 << 0);

export type ChatEmotes = Omit<EmotesResponse, 'vodId'>;
export type EmoteLookup = Map<string, EmoteEntry>;

export interface ChatBadges {
  platform: 'twitch' | 'kick';
  channel: Badge[];
  global: Badge[];
  kickBadges: Record<string, string>;
}

export function emoteUrl(emote: Pick<EmoteEntry, 'id' | 'provider'>, size: 1 | 2 | 3 | 4 = 1): string {
  switch (emote.provider) {
    case 'FFZ':
      return `${FFZ_CDN}/${emote.id}/${size === 3 ? 4 : size}`;
    case 'BTTV':
      return `${BTTV_CDN}/${emote.id}/${Math.min(size, 3)}x`;
    case '7TV':
      return `${SEVENTV_CDN}/${emote.id}/${size}x.webp`;
    case 'Kick':
      return `${KICK_CDN}/${emote.id}/fullsize`;
    default:
      return `${TWITCH_CDN}/emoticons/v2/${emote.id}/default/dark/${Math.min(size, 3)}.0`;
  }
}

export function isZeroWidth(emote: EmoteEntry): boolean {
  return emote.provider === '7TV' && ((emote.flags ?? 0) & SEVENTV_ZERO_WIDTH) !== 0;
}

export function buildEmoteLookup(emotes: Partial<ChatEmotes>): EmoteLookup {
  const lookup: EmoteLookup = new Map();
  for (const e of emotes.ffz_emotes ?? []) {
    const code = e.code || e.text;
    lookup.set(code || e.name || '', { ...e, code, name: e.name || code, provider: 'FFZ' });
  }
  for (const e of emotes.bttv_emotes ?? []) lookup.set(e.code, { ...e, name: e.code, provider: 'BTTV' });
  for (const e of emotes.seventv_emotes ?? []) {
    const code = e.code || '';
    const name = e.name || code;
    lookup.set(name, { ...e, code, name, provider: '7TV' });
  }
  return lookup;
}

export type ChatToken =
  | { type: 'text'; text: string }
  | { type: 'link'; text: string; url: string }
  /** `overlays` are 7TV zero-width emotes drawn on top of this one. */
  | { type: 'emote'; emote: EmoteEntry; overlays: EmoteEntry[] };

/**
 * Turn a comment's fragments into render tokens: platform emotes, third-party emotes
 * (FFZ/BTTV/7TV, including zero-width stacking), links and plain text. Emoji stay as text;
 * native platforms draw them, the website swaps them for Twemoji.
 */
export function tokenizeMessage(fragments: Comment['message'], lookup: EmoteLookup, platform: string): ChatToken[] {
  const tokens: ChatToken[] = [];
  if (!fragments) return tokens;
  const platformProvider = (platform.charAt(0).toUpperCase() + platform.slice(1)) as EmoteProvider;
  let lastEmote: Extract<ChatToken, { type: 'emote' }> | null = null;

  const pushText = (text: string) => {
    const last = tokens[tokens.length - 1];
    if (last?.type === 'text') last.text += ` ${text}`;
    else tokens.push({ type: 'text', text });
    lastEmote = null;
  };

  for (const fragment of fragments) {
    if (fragment.emote || fragment.emoticon) {
      const id = fragment.emote ? fragment.emote.emoteID : fragment.emoticon!.emoticon_id;
      lastEmote = { type: 'emote', emote: { id, code: fragment.text, provider: platformProvider }, overlays: [] };
      tokens.push(lastEmote);
      continue;
    }
    for (const word of fragment.text.split(' ')) {
      if (!word) continue;
      const emote = lookup.get(word);
      if (emote) {
        if (isZeroWidth(emote) && lastEmote) {
          lastEmote.overlays.push(emote);
        } else {
          lastEmote = { type: 'emote', emote, overlays: [] };
          tokens.push(lastEmote);
        }
      } else if (URL_REGEX.test(word)) {
        tokens.push({ type: 'link', text: word, url: word.startsWith('http') ? word : `https://${word}` });
        lastEmote = null;
      } else {
        pushText(word);
      }
    }
  }
  return tokens;
}

export interface ResolvedBadge {
  key: string;
  url?: string;
  title: string;
  /** Kick gifted-subs badge has no image URL; render an icon. */
  kind?: 'kick-gifter';
}

export function resolveBadges(userBadges: UserBadge[] | undefined, badges: ChatBadges | undefined): ResolvedBadge[] {
  if (!userBadges?.length || !badges) return [];
  const out: ResolvedBadge[] = [];

  if (badges.platform === 'kick') {
    const milestones = Object.keys(badges.kickBadges)
      .map((k) => Number(k.replace('subscriber_', '')))
      .sort((a, b) => a - b);
    userBadges.forEach((b, i) => {
      if (b.url) {
        const title = b.setID
          ? `${b.setID.charAt(0).toUpperCase()}${b.setID.slice(1)} ${b.badgeVersionId || ''}`.trim()
          : 'Badge';
        out.push({ key: `${b.setID}-${b.badgeVersionId || i}`, url: b.url, title });
      } else if (b.setID === 'subscriber') {
        const months = Number(b.badgeVersionId);
        const match = milestones.filter((m) => m <= months).pop();
        const url = match !== undefined ? badges.kickBadges[`subscriber_${match}`] : undefined;
        if (url) out.push({ key: `subscriber_${match}`, url, title: `${b.badgeVersionId}-Month Subscriber` });
      } else if (b.setID === 'sub_gifter') {
        out.push({
          key: `sub_gifter-${b.badgeVersionId}`,
          title: `Gifted ${b.badgeVersionId} subs`,
          kind: 'kick-gifter',
        });
      }
    });
    return out;
  }

  const channel = new Map(badges.channel.map((b) => [b.set_id, b]));
  const global = new Map(badges.global.map((b) => [b.set_id, b]));
  for (const b of userBadges) {
    const id = b._id ?? b.setID;
    const version = b.version;
    const badge = channel.get(id) || global.get(id);
    const v = badge?.versions.find((x) => x.id === version);
    if (!v) continue;
    const title =
      id === 'subscriber'
        ? version === '0' || version === '1'
          ? 'Subscriber'
          : `${version}-Month Subscriber`
        : version !== '1'
          ? `${id} ${version}`
          : id;
    out.push({ key: `${id}-${version}`, url: v.image_url_2x || v.image_url_1x, title });
  }
  return out;
}

/** Lighten dark username colours so they stay readable on a dark background. */
export function adjustUsernameColor(hex: string): string {
  if (!hex) return '#8a2be2';
  let r = parseInt(hex.slice(1, 3), 16);
  let g = parseInt(hex.slice(3, 5), 16);
  let b = parseInt(hex.slice(5, 7), 16);
  if ([r, g, b].some(Number.isNaN)) return '#8a2be2';
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
  if (luminance < 90) {
    const mix = (90 - luminance) / 90;
    r = Math.round(r + (255 - r) * mix);
    g = Math.round(g + (255 - g) * mix);
    b = Math.round(b + (255 - b) * mix);
  }
  return `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
}

async function getJson<T>(doFetch: typeof fetch, url: string, signal?: AbortSignal): Promise<T | null> {
  try {
    const res = await doFetch(url, { signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch (e) {
    if ((e as { name?: string })?.name === 'AbortError') throw e;
    return null;
  }
}

/**
 * Load every emote set a VOD's chat can use: the archive's snapshot for that VOD first,
 * then BTTV/7TV globals, with live channel sets as a fallback for anything missing.
 */
export async function loadChatEmotes(params: {
  client: ArchiveClient;
  tenant: string;
  vodId: string;
  twitchId?: number;
  signal?: AbortSignal;
  fetch?: typeof fetch;
}): Promise<ChatEmotes> {
  const { client, tenant, vodId, twitchId, signal } = params;
  const doFetch = params.fetch ?? globalThis.fetch.bind(globalThis);

  let archive: ChatEmotes = { ffz_emotes: [], bttv_emotes: [], seventv_emotes: [] };
  try {
    const r = await client.vods.emotes(tenant, vodId, { signal });
    if (r.success) archive = r.data;
  } catch (e) {
    if ((e as { name?: string })?.name === 'AbortError') throw e;
  }

  const needFfz = !archive.ffz_emotes?.length;
  const needBttv = !archive.bttv_emotes?.length;
  const need7tv = !archive.seventv_emotes?.length;

  const [bttvGlobal, seventvGlobal, ffzRoom, bttvUser, seventvUser] = await Promise.all([
    getJson<BttvEmote[]>(doFetch, `${BTTV_API}/cached/emotes/global`, signal),
    getJson<{ emotes?: SevenTVEmote[] }>(doFetch, `${SEVENTV_API}/emote-sets/global`, signal),
    needFfz && twitchId
      ? getJson<{ sets?: Record<string, { emoticons: FfzEmote[] }>; room?: { set?: number } }>(
          doFetch,
          `${FFZ_API}/room/id/${twitchId}`,
          signal
        )
      : null,
    needBttv && twitchId
      ? getJson<{ sharedEmotes?: BttvEmote[]; channelEmotes?: BttvEmote[] }>(
          doFetch,
          `${BTTV_API}/cached/users/twitch/${twitchId}`,
          signal
        )
      : null,
    need7tv && twitchId
      ? getJson<{ emote_set?: { emotes: SevenTVEmote[] } }>(doFetch, `${SEVENTV_API}/users/twitch/${twitchId}`, signal)
      : null,
  ]);

  const ffz = needFfz ? (ffzRoom?.sets?.[String(ffzRoom.room?.set)]?.emoticons ?? []) : archive.ffz_emotes;
  const bttvChannel = needBttv
    ? [...(bttvUser?.sharedEmotes ?? []), ...(bttvUser?.channelEmotes ?? [])]
    : archive.bttv_emotes;
  const seventvChannel = need7tv ? (seventvUser?.emote_set?.emotes ?? []) : archive.seventv_emotes;

  return {
    ffz_emotes: ffz,
    // Globals go first so channel emotes with the same code win in the lookup.
    bttv_emotes: [...(Array.isArray(bttvGlobal) ? bttvGlobal : []), ...bttvChannel],
    seventv_emotes: [...(seventvGlobal?.emotes ?? []), ...seventvChannel],
  };
}

export async function loadChatBadges(client: ArchiveClient, tenant: string, platform: string): Promise<ChatBadges> {
  try {
    if (platform === 'kick') {
      const r = await client.badges.kick(tenant);
      const kickBadges: Record<string, string> = {};
      for (const [month, url] of Object.entries(r.data?.subscriber ?? {})) kickBadges[`subscriber_${month}`] = url;
      return { platform: 'kick', channel: [], global: [], kickBadges };
    }
    const r = await client.badges.twitch(tenant);
    return { platform: 'twitch', channel: r.data?.channel ?? [], global: r.data?.global ?? [], kickBadges: {} };
  } catch {
    return { platform: platform === 'kick' ? 'kick' : 'twitch', channel: [], global: [], kickBadges: {} };
  }
}
