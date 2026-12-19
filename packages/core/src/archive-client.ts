import type {
  Tenant,
  VodListItem,
  VodDetail,
  GameData,
  LibraryGameItem,
  LibraryChapterItem,
  PaginatedApiResponse,
  ApiResponse,
  EmotesResponse,
  CommentsResponse,
  Badge,
  RecentVod,
} from './types';

export const API_TIMEOUT_MS = 8000;

interface FetchOptions extends RequestInit {
  headers?: Record<string, string>;
}

export interface RequestOptions {
  signal?: AbortSignal;
}

export interface ArchiveClientConfig {
  /** Base URL of the archive API, without a trailing slash. */
  baseUrl: string;
  /** Request timeout in milliseconds. Defaults to API_TIMEOUT_MS. */
  timeoutMs?: number;
  /** Fetch implementation. Defaults to the global fetch (browser and React Native both provide one). */
  fetch?: typeof fetch;
}

function buildQuery(params: Record<string, unknown>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '' && key !== 'signal') {
      query.set(key, String(value));
    }
  }
  return query.toString();
}

function withQuery(path: string, params?: Record<string, string>): string {
  const query = buildQuery(params || {});
  return query ? `${path}?${query}` : path;
}

/**
 * Platform-agnostic client for the archive API. Web and native each create one
 * with their own base URL (from Vite env or Expo config).
 */
export function createArchiveClient(config: ArchiveClientConfig) {
  const timeoutMs = config.timeoutMs ?? API_TIMEOUT_MS;

  async function fetchJson<T>(path: string, options: FetchOptions = {}): Promise<T> {
    if (!config.baseUrl) throw new Error('Archive API base URL is not set');
    const doFetch = config.fetch ?? globalThis.fetch.bind(globalThis);

    const timeoutController = new AbortController();
    const timeoutId = setTimeout(() => timeoutController.abort(), timeoutMs);

    let signal: AbortSignal = timeoutController.signal;
    if (options.signal) {
      const combined = new AbortController();
      const handler = () => combined.abort();
      options.signal.addEventListener('abort', handler, { once: true });
      timeoutController.signal.addEventListener('abort', () => combined.abort(), { once: true });
      signal = combined.signal;
    }

    try {
      const res = await doFetch(`${config.baseUrl}${path}`, {
        ...options,
        signal,
        headers: { 'Content-Type': 'application/json', ...options.headers },
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`API error ${res.status} ${res.statusText}: ${body.slice(0, 200)}`);
      }
      return (await res.json()) as T;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  return {
    tenants: {
      list: (params?: Record<string, string>) => fetchJson<PaginatedApiResponse<Tenant>>(withQuery('/tenants', params)),
      get: (slug: string) => fetchJson<ApiResponse<Tenant>>(`/tenants/${slug}`),
    },
    vods: {
      list: (slug: string, params?: Record<string, string>, options?: RequestOptions) =>
        fetchJson<PaginatedApiResponse<VodListItem>>(withQuery(`/${slug}/vods`, params), options),
      get: (slug: string, vodId: string, options?: RequestOptions) =>
        fetchJson<ApiResponse<VodDetail>>(`/${slug}/vods/${vodId}`, options),
      emotes: (slug: string, vodId: string, options?: RequestOptions) =>
        fetchJson<ApiResponse<EmotesResponse>>(`/${slug}/vods/${vodId}/emotes`, options),
      comments: (slug: string, vodId: string, params?: Record<string, string>) =>
        fetchJson<ApiResponse<CommentsResponse>>(withQuery(`/${slug}/vods/${vodId}/comments`, params)),
      recent: (params?: Record<string, string>) =>
        fetchJson<ApiResponse<RecentVod[]>>(withQuery('/vods/recent', params)),
    },
    games: {
      list: (slug: string, params?: Record<string, string>, options?: RequestOptions) =>
        fetchJson<PaginatedApiResponse<GameData>>(withQuery(`/${slug}/games`, params), options),
      library: (slug: string, params?: Record<string, string>) =>
        fetchJson<PaginatedApiResponse<LibraryGameItem>>(withQuery(`/${slug}/games/library`, params)),
    },
    chapters: {
      library: (slug: string, params?: Record<string, string>, options?: RequestOptions) =>
        fetchJson<PaginatedApiResponse<LibraryChapterItem>>(withQuery(`/${slug}/chapters/library`, params), options),
    },
    badges: {
      twitch: (slug: string) => fetchJson<ApiResponse<{ channel: Badge[]; global: Badge[] }>>(`/${slug}/badges/twitch`),
      kick: (slug: string) => fetchJson<ApiResponse<{ subscriber: Record<string, string> }>>(`/${slug}/badges/kick`),
    },
  };
}

export type ArchiveClient = ReturnType<typeof createArchiveClient>;
