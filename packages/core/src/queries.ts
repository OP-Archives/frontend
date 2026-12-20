import { unwrap } from './api';
import type { ArchiveClient } from './archive-client';
import type { GameData, LibraryChapterItem, LibraryGameItem, PaginatedMeta, VodListItem } from './types';

/**
 * Query definitions (key + fetch + cache time) shared by web and native.
 * Plain objects that TanStack Query's useQuery/prefetchQuery accept directly,
 * so the same cache keys are used everywhere.
 */

export interface VodsQueryParams {
  limit: number;
  page: number;
  sort?: string;
  order?: string;
  game_id?: string;
  platform?: string;
  from?: string;
  to?: string;
  title?: string;
  chapter?: string;
}

export interface GamesQueryParams {
  limit: number;
  page: number;
  sort?: string;
  order?: string;
  game_id?: string;
  from?: string;
  to?: string;
  game_name?: string;
}

export interface GamesLibraryParams {
  page: number;
  limit: number;
  game_name?: string;
  sort: 'recent' | 'game_name' | 'count';
  order: 'asc' | 'desc';
}

export interface ChaptersParams {
  page: number;
  limit: number;
  chapter_name?: string;
  sort: 'recent' | 'chapter_name' | 'count';
  order: 'asc' | 'desc';
}

export interface ListData<T> {
  data: T[] | null;
  meta: PaginatedMeta | null;
}

/** Drop empty values and stringify the rest for the query string. */
export function toQueryRecord(params: object): Record<string, string> {
  const record: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') record[k] = String(v);
  }
  return record;
}

const FIVE_MIN = 5 * 60 * 1000;
const TEN_MIN = 10 * 60 * 1000;

export function archiveQueries(client: ArchiveClient) {
  return {
    tenants: (params?: Record<string, string>) => ({
      queryKey: ['tenants', params] as const,
      queryFn: () => client.tenants.list(params).then((r) => ({ data: r.data, meta: r.meta })),
      staleTime: TEN_MIN,
    }),
    tenant: (slug: string) => ({
      queryKey: ['tenant', slug] as const,
      queryFn: () => unwrap(client.tenants.get(slug)),
      staleTime: TEN_MIN,
      enabled: !!slug,
      retry: 0,
    }),
    vods: (slug: string, params: VodsQueryParams) => ({
      queryKey: ['vods', slug, params] as const,
      queryFn: ({ signal }: { signal?: AbortSignal }): Promise<ListData<VodListItem>> =>
        client.vods.list(slug, toQueryRecord(params), { signal }).then((r) => ({ data: r.data, meta: r.meta })),
      staleTime: FIVE_MIN,
      enabled: !!slug,
    }),
    vod: (slug: string, vodId: string) => ({
      queryKey: ['vods', slug, vodId] as const,
      queryFn: ({ signal }: { signal?: AbortSignal }) => unwrap(client.vods.get(slug, vodId, { signal })),
      enabled: !!(slug && vodId),
      retry: 0,
    }),
    recentVods: () => ({
      queryKey: ['vods', 'recent'] as const,
      queryFn: () => client.vods.recent({ limit: '20' }).then((r) => r.data),
      staleTime: FIVE_MIN,
    }),
    games: (slug: string, params: GamesQueryParams) => ({
      queryKey: ['games', slug, params] as const,
      queryFn: ({ signal }: { signal?: AbortSignal }): Promise<ListData<GameData>> =>
        client.games.list(slug, toQueryRecord(params), { signal }).then((r) => ({ data: r.data, meta: r.meta })),
      staleTime: FIVE_MIN,
      enabled: !!slug,
    }),
    gamesLibrary: (slug: string, params: GamesLibraryParams) => ({
      queryKey: ['games-library', slug, params] as const,
      queryFn: (): Promise<ListData<LibraryGameItem>> =>
        client.games.library(slug, toQueryRecord(params)).then((r) => ({ data: r.data, meta: r.meta })),
      staleTime: FIVE_MIN,
      enabled: !!slug,
    }),
    chapters: (slug: string, params: ChaptersParams) => ({
      queryKey: ['chapters', slug, params] as const,
      queryFn: ({ signal }: { signal?: AbortSignal }): Promise<ListData<LibraryChapterItem>> =>
        client.chapters.library(slug, toQueryRecord(params), { signal }).then((r) => ({ data: r.data, meta: r.meta })),
      staleTime: FIVE_MIN,
      enabled: !!slug,
    }),
  };
}

export type ArchiveQueries = ReturnType<typeof archiveQueries>;
