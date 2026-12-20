import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useNav } from '../navigation';
import { colors, isTV, scale } from '../theme';
import { Focusable } from './Focusable';

interface ScreenProps {
  title: string;
  children: ReactNode;
  right?: ReactNode;
}

export function Screen({ title, children, right }: ScreenProps) {
  const { route, back } = useNav();
  return (
    <View style={styles.root}>
      <View style={styles.header}>
        {/* TV remotes have a Back button; only touch devices need one on screen. */}
        {route.name !== 'tenants' && !isTV && (
          <Focusable onPress={back} style={styles.backButton} accessibilityLabel="Back">
            <Text style={styles.backText}>‹</Text>
          </Focusable>
        )}
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {right}
      </View>
      {children}
    </View>
  );
}

export function Centered({ loading, message }: { loading?: boolean; message?: string }) {
  return (
    <View style={styles.centered}>
      {loading && <ActivityIndicator color={colors.accent} size="large" />}
      {message && <Text style={styles.message}>{message}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(12),
    paddingHorizontal: scale(isTV ? 48 : 16),
    paddingTop: scale(isTV ? 32 : 56),
    paddingBottom: scale(12),
  },
  backButton: { paddingHorizontal: 10, paddingVertical: 2 },
  backText: { color: colors.text, fontSize: 32, lineHeight: 34 },
  title: { flex: 1, color: colors.text, fontSize: scale(24), fontWeight: '800' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  message: { color: colors.muted, fontSize: scale(15), textAlign: 'center' },
});
