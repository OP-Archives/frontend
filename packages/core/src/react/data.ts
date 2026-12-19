import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { ChaptersParams, GamesLibraryParams, GamesQueryParams, VodsQueryParams } from '../queries';
import { useArchive } from './context';

/** Data hooks shared by web and native. Same cache keys on both. */

export function useTenants(params?: Record<string, string>) {
  return useQuery(useArchive().queries.tenants(params));
}

export function useTenant(slug: string) {
  return useQuery(useArchive().queries.tenant(slug));
}

export function useVods(slug: string, params: VodsQueryParams) {
  return useQuery(useArchive().queries.vods(slug, params));
}

/** Endless scrolling list (native grids). */
export function useVodsInfinite(slug: string, pageSize = 30) {
  const { client } = useArchive();
  return useInfiniteQuery({
    queryKey: ['vods', slug, 'infinite', pageSize],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      client.vods.list(slug, { page: String(pageParam), limit: String(pageSize) }, { signal }),
    getNextPageParam: (last) => (last.meta.page * last.meta.limit < last.meta.total ? last.meta.page + 1 : undefined),
    staleTime: 5 * 60 * 1000,
    enabled: !!slug,
  });
}

export function useVod(slug: string, vodId: string) {
  return useQuery(useArchive().queries.vod(slug, vodId));
}

export function useRecentVods() {
  return useQuery(useArchive().queries.recentVods());
}

export function useGames(slug: string, params: GamesQueryParams) {
  return useQuery(useArchive().queries.games(slug, params));
}

export function useGamesLibrary(slug: string, params: GamesLibraryParams) {
  return useQuery(useArchive().queries.gamesLibrary(slug, params));
}

export function useChapters(slug: string, params: ChaptersParams) {
  return useQuery(useArchive().queries.chapters(slug, params));
}

/** Warm the cache for a page the viewer is likely to open next (hover, next page). */
export function usePrefetch() {
  const queryClient = useQueryClient();
  const { queries } = useArchive();
  return useMemo(
    () => ({
      vods: (slug: string, params: VodsQueryParams) => queryClient.prefetchQuery(queries.vods(slug, params)),
      games: (slug: string, params: GamesQueryParams) => queryClient.prefetchQuery(queries.games(slug, params)),
      gamesLibrary: (slug: string, params: GamesLibraryParams) =>
        queryClient.prefetchQuery(queries.gamesLibrary(slug, params)),
      chapters: (slug: string, params: ChaptersParams) => queryClient.prefetchQuery(queries.chapters(slug, params)),
    }),
    [queryClient, queries]
  );
}
