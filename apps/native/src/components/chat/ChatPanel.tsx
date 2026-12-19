import type { Comment } from '@op/core';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import type { NativeChatSettings } from '../../chatSettings';
import { colors, isTV, scale } from '../../theme';
import type { ChatReplay } from '../../useChatReplay';
import { Focusable } from '../Focusable';
import { ChatMessage } from './ChatMessage';

interface Props {
  chat: ChatReplay;
  platform: string;
  settings: NativeChatSettings;
  updateSettings: (patch: Partial<NativeChatSettings>) => void;
  onClose?: () => void;
}

export function ChatPanel({ chat, platform, settings, updateSettings, onClose }: Props) {
  const listRef = useRef<FlatList<Comment>>(null);
  const [pinned, setPinned] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const fontSize = isTV ? Math.round(settings.messageFontSize * 1.3) : settings.messageFontSize;

  // Inverted list: newest message at the bottom, and the list naturally stays there.
  const data = useMemo(() => chat.messages.slice().reverse(), [chat.messages]);

  const setPinnedBoth = useCallback(
    (p: boolean) => {
      setPinned(p);
      chat.setPinned(p);
    },
    [chat]
  );

  const delay = settings.userChatDelay;

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.title}>Chat Replay</Text>
        <Focusable
          style={styles.iconButton}
          onPress={() => setShowOptions((v) => !v)}
          accessibilityLabel="Chat options"
        >
          <Text style={styles.iconText}>⚙︎</Text>
        </Focusable>
        {onClose && (
          <Focusable style={styles.iconButton} onPress={onClose} accessibilityLabel="Hide chat">
            <Text style={styles.iconText}>✕</Text>
          </Focusable>
        )}
      </View>

      {showOptions && (
        <View style={styles.options}>
          <OptionRow label={`Delay ${delay > 0 ? '+' : ''}${delay}s`}>
            <SmallButton label="−5" onPress={() => updateSettings({ userChatDelay: delay - 5 })} />
            <SmallButton label="−1" onPress={() => updateSettings({ userChatDelay: delay - 1 })} />
            <SmallButton label="+1" onPress={() => updateSettings({ userChatDelay: delay + 1 })} />
            <SmallButton label="+5" onPress={() => updateSettings({ userChatDelay: delay + 5 })} />
          </OptionRow>
          <OptionRow label={`Text ${settings.messageFontSize}`}>
            <SmallButton
              label="A−"
              onPress={() => updateSettings({ messageFontSize: Math.max(10, settings.messageFontSize - 1) })}
            />
            <SmallButton
              label="A+"
              onPress={() => updateSettings({ messageFontSize: Math.min(28, settings.messageFontSize + 1) })}
            />
          </OptionRow>
          <OptionRow label="Timestamps">
            <SmallButton
              label={settings.showTimestamp ? 'On' : 'Off'}
              onPress={() => updateSettings({ showTimestamp: !settings.showTimestamp })}
            />
          </OptionRow>
        </View>
      )}

      {chat.loading && chat.messages.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={data}
          inverted
          keyExtractor={(c) => c.id}
          // Keeps the viewer's place when they scroll up to read while new lines arrive.
          maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 40 }}
          onScroll={(e) => {
            const scrolledUp = e.nativeEvent.contentOffset.y > 60;
            if (scrolledUp !== pinned) setPinnedBoth(scrolledUp);
          }}
          scrollEventThrottle={100}
          removeClippedSubviews
          windowSize={7}
          initialNumToRender={20}
          renderItem={({ item }) => (
            <ChatMessage
              comment={item}
              lookup={chat.lookup}
              badges={chat.badges}
              platform={platform}
              fontSize={fontSize}
              showTimestamp={settings.showTimestamp}
            />
          )}
          ListEmptyComponent={<Text style={styles.empty}>Chat will appear as the video plays.</Text>}
        />
      )}

      {pinned && (
        <Focusable
          style={styles.jump}
          onPress={() => {
            listRef.current?.scrollToOffset({ offset: 0, animated: true });
            setPinnedBoth(false);
          }}
        >
          <Text style={styles.jumpText}>Jump to latest ↓</Text>
        </Focusable>
      )}
    </View>
  );
}

function OptionRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.optionRow}>
      <Text style={styles.optionLabel}>{label}</Text>
      <View style={styles.optionButtons}>{children}</View>
    </View>
  );
}

function SmallButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Focusable style={styles.small} onPress={onPress}>
      <Text style={styles.smallText}>{label}</Text>
    </Focusable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: { flex: 1, color: colors.text, fontWeight: '700', fontSize: scale(14) },
  iconButton: { paddingHorizontal: 10, paddingVertical: 4 },
  iconText: { color: colors.muted, fontSize: scale(16) },
  options: { padding: 10, gap: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  optionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  optionLabel: { color: colors.text, fontSize: scale(13) },
  optionButtons: { flexDirection: 'row', gap: 6 },
  small: { backgroundColor: colors.background, paddingHorizontal: scale(10), paddingVertical: scale(4) },
  smallText: { color: colors.text, fontSize: scale(13), fontWeight: '600' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { color: colors.muted, textAlign: 'center', padding: 20 },
  jump: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    backgroundColor: colors.accent,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  jumpText: { color: '#fff', fontWeight: '700', fontSize: scale(13) },
});
