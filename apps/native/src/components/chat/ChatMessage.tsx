import { adjustUsernameColor, emoteUrl, resolveBadges, toHHMMSS, tokenizeMessage } from '@op/core';
import type { ChatBadges, Comment, EmoteEntry, EmoteLookup } from '@op/core';
import { Image } from 'expo-image';
import { memo, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme';

interface Props {
  comment: Comment;
  lookup: EmoteLookup;
  badges?: ChatBadges;
  platform: string;
  fontSize: number;
  showTimestamp: boolean;
}

/**
 * One chat line laid out as wrapping inline pieces, so animated emotes (expo-image)
 * can sit between words. Emoji render natively as text.
 */
export const ChatMessage = memo(function ChatMessage({
  comment,
  lookup,
  badges,
  platform,
  fontSize,
  showTimestamp,
}: Props) {
  const emoteHeight = Math.round(fontSize * 2);
  const tokens = tokenizeMessage(comment.message, lookup, platform);
  const userBadges = resolveBadges(comment.user_badges, badges);
  const nameColor = adjustUsernameColor(comment.user_color);
  const text = { color: colors.text, fontSize, lineHeight: Math.round(fontSize * 1.5) };

  return (
    <View style={styles.row}>
      {showTimestamp && (
        <Text style={[text, styles.timestamp, { fontSize: fontSize * 0.86 }]}>
          {toHHMMSS(comment.content_offset_seconds)}{' '}
        </Text>
      )}
      {userBadges.map((b) =>
        b.url ? (
          <Image key={b.key} source={b.url} style={[styles.badge, { height: fontSize + 2, width: fontSize + 2 }]} />
        ) : (
          <Text key={b.key} style={[text, styles.badgeText]}>
            🎁
          </Text>
        )
      )}
      <Text style={[text, styles.name, { color: nameColor }]}>{comment.display_name}</Text>
      <Text style={text}>: </Text>
      {tokens.map((t, i) => {
        const gap = t.space ? ' ' : '';
        if (t.type === 'emote') {
          return <Emote key={i} emote={t.emote} overlays={t.overlays} height={emoteHeight} spaced={!!t.space} />;
        }
        if (t.type === 'emoji') {
          return t.overlays.length ? (
            <View
              key={i}
              style={[styles.emote, { height: emoteHeight, minWidth: emoteHeight }, t.space && styles.spaced]}
            >
              <Text style={[text, styles.emojiText]}>{t.text}</Text>
              {t.overlays.map((o, j) => (
                <Image
                  key={`${o.id}-${j}`}
                  source={emoteUrl(o, 2)}
                  style={StyleSheet.absoluteFill}
                  contentFit="contain"
                />
              ))}
            </View>
          ) : (
            <Text key={i} style={text}>
              {t.text}
              {gap}
            </Text>
          );
        }
        if (t.type === 'link') {
          return (
            <Text key={i} style={[text, styles.link]} onPress={() => Linking.openURL(t.url)}>
              {t.text}
              {gap}
            </Text>
          );
        }
        // One Text per word lets lines wrap between words around emotes.
        const words = t.text.split(' ');
        return words.map((w, j) => (
          <Text key={`${i}-${j}`} style={text}>
            {w}
            {j < words.length - 1 ? ' ' : gap}
          </Text>
        ));
      })}
    </View>
  );
});

function Emote({
  emote,
  overlays,
  height,
  spaced,
}: {
  emote: EmoteEntry;
  overlays: EmoteEntry[];
  height: number;
  spaced: boolean;
}) {
  // Width isn't known until the image loads (emotes can be wide); start square.
  const [width, setWidth] = useState(emote.width && emote.height ? (emote.width / emote.height) * height : height);
  return (
    <View style={[styles.emote, { height, width }, spaced && styles.spaced]}>
      <Image
        source={emoteUrl(emote, 2)}
        style={StyleSheet.absoluteFill}
        contentFit="contain"
        cachePolicy="memory-disk"
        recyclingKey={String(emote.id)}
        onLoad={(e) => {
          const { width: w, height: h } = e.source;
          if (w && h) setWidth(Math.min((w / h) * height, height * 4));
        }}
        accessibilityLabel={emote.name || emote.code}
      />
      {overlays.map((o, i) => (
        <Image key={`${o.id}-${i}`} source={emoteUrl(o, 2)} style={StyleSheet.absoluteFill} contentFit="contain" />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 3 },
  timestamp: { color: colors.muted },
  badge: { marginRight: 3, borderRadius: 2 },
  badgeText: { marginRight: 3 },
  name: { fontWeight: '700' },
  link: { color: colors.accent, textDecorationLine: 'underline' },
  emote: { justifyContent: 'center', alignItems: 'center' },
  spaced: { marginRight: 4 },
  emojiText: { textAlign: 'center' },
});
