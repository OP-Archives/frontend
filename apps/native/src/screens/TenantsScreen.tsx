import type { Tenant } from '@op/core';
import { useTenants } from '@op/core/react';
import { FlatList, Image, StyleSheet, Text, useWindowDimensions } from 'react-native';
import { Focusable } from '../components/Focusable';
import { Centered, Screen } from '../components/Screen';
import { useNav } from '../navigation';
import { colors, isTV, scale } from '../theme';

export function TenantsScreen() {
  const { push } = useNav();
  const { width } = useWindowDimensions();
  const columns = Math.max(2, Math.floor(width / scale(180)));

  const { data: res, isLoading, error } = useTenants({ limit: '100' });
  const data = res?.data ?? [];

  return (
    <Screen
      title="op archive"
      right={
        <Focusable onPress={() => push({ name: 'sync' })} style={styles.syncButton}>
          <Text style={styles.syncText}>Sync</Text>
        </Focusable>
      }
    >
      {isLoading ? (
        <Centered loading />
      ) : error ? (
        <Centered message={`Couldn't load streamers.\n${(error as Error).message}`} />
      ) : (
        <FlatList<Tenant>
          key={columns}
          data={data}
          numColumns={columns}
          keyExtractor={(t) => t.id}
          contentContainerStyle={styles.list}
          columnWrapperStyle={styles.row}
          renderItem={({ item, index }) => (
            <Focusable
              hasTVPreferredFocus={isTV && index === 0}
              style={[styles.card, { flexBasis: `${100 / columns}%` }]}
              onPress={() => push({ name: 'vods', tenant: item.id, displayName: item.display_name })}
            >
              <Image source={{ uri: item.profile_image_url }} style={styles.avatar} />
              <Text style={styles.name} numberOfLines={1}>
                {item.display_name}
              </Text>
            </Focusable>
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: scale(isTV ? 40 : 10), paddingBottom: 40 },
  row: { gap: 0 },
  card: { alignItems: 'center', padding: scale(12), maxWidth: scale(220) },
  avatar: { width: scale(96), height: scale(96), borderRadius: scale(48), backgroundColor: colors.surface },
  name: { marginTop: 8, color: colors.text, fontSize: scale(14), fontWeight: '600' },
  syncButton: { paddingHorizontal: scale(14), paddingVertical: scale(6), backgroundColor: colors.surface },
  syncText: { color: colors.text, fontSize: scale(14), fontWeight: '600' },
});
