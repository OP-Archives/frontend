import { formatTime } from '@op/core';
import type { VodListItem } from '@op/core';
import { useInfiniteQuery } from '@tanstack/react-query';
import { FlatList, Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { archiveClient } from '../api';
import { Focusable } from '../components/Focusable';
import { Centered, Screen } from '../components/Screen';
import { useNav } from '../navigation';
import { colors, isTV, scale } from '../theme';

const PAGE_SIZE = 30;

export function VodsScreen({ tenant, displayName }: { tenant: string; displayName: string }) {
  const { push } = useNav();
  const { width } = useWindowDimensions();
  const columns = Math.max(1, Math.floor(width / scale(isTV ? 380 : 340)));

  const query = useInfiniteQuery({
    queryKey: ['vods', tenant, 'infinite'],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      archiveClient.vods.list(tenant, { page: String(pageParam), limit: String(PAGE_SIZE) }, { signal }),
    getNextPageParam: (last) => (last.meta.page * last.meta.limit < last.meta.total ? last.meta.page + 1 : undefined),
    staleTime: 5 * 60 * 1000,
  });

  const vods = query.data?.pages.flatMap((p) => p.data) ?? [];

  return (
    <Screen title={displayName}>
      {query.isLoading ? (
        <Centered loading />
      ) : query.error ? (
        <Centered message={`Couldn't load VODs.\n${(query.error as Error).message}`} />
      ) : (
        <FlatList<VodListItem>
          key={columns}
          data={vods}
          numColumns={columns}
          keyExtractor={(v) => String(v.id)}
          contentContainerStyle={styles.list}
          onEndReachedThreshold={0.6}
          onEndReached={() => query.hasNextPage && !query.isFetchingNextPage && query.fetchNextPage()}
          ListFooterComponent={query.isFetchingNextPage ? <Centered loading /> : undefined}
          renderItem={({ item, index }) => {
            const thumb = item.thumbnail_url || item.vod_uploads[0]?.thumbnail_url;
            return (
              <Focusable
                hasTVPreferredFocus={isTV && index === 0}
                style={[styles.card, { width: `${100 / columns}%` }]}
                onPress={() => push({ name: 'player', tenant, vodId: String(item.id), title: item.title })}
              >
                <View style={styles.thumbWrap}>
                  {thumb ? <Image source={{ uri: thumb }} style={styles.thumb} /> : null}
                  <Text style={styles.duration}>{item.is_live ? 'LIVE' : formatTime(item.duration)}</Text>
                </View>
                <Text style={styles.title} numberOfLines={2}>
                  {item.title}
                </Text>
                <Text style={styles.date}>{new Date(item.created_at).toLocaleDateString()}</Text>
              </Focusable>
            );
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: scale(isTV ? 40 : 8), paddingBottom: 40 },
  card: { padding: scale(8) },
  thumbWrap: { aspectRatio: 16 / 9, borderRadius: 10, overflow: 'hidden', backgroundColor: colors.surface },
  thumb: { width: '100%', height: '100%' },
  duration: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: 'rgba(0,0,0,0.75)',
    color: colors.text,
    fontSize: scale(12),
    fontWeight: '700',
  },
  title: { marginTop: 8, color: colors.text, fontSize: scale(15), fontWeight: '600' },
  date: { marginTop: 2, color: colors.muted, fontSize: scale(12) },
});
