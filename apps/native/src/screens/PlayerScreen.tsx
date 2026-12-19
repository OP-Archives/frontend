import { cdnHlsUrl, isCdnAvailable, normalizeCdnBase, unwrap } from '@op/core';
import type { VodDetail } from '@op/core';
import { useQuery } from '@tanstack/react-query';
import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { archiveClient } from '../api';
import { Focusable } from '../components/Focusable';
import { Centered, Screen } from '../components/Screen';
import { getResumePosition, saveResumePosition } from '../storage';
import { colors, scale } from '../theme';

interface Props {
  tenant: string;
  vodId: string;
  title: string;
}

export function PlayerScreen({ tenant, vodId, title }: Props) {
  const tenantQuery = useQuery({
    queryKey: ['tenant', tenant],
    queryFn: () => unwrap(archiveClient.tenants.get(tenant)),
    staleTime: 10 * 60 * 1000,
  });
  const vodQuery = useQuery({
    queryKey: ['vods', tenant, vodId],
    queryFn: ({ signal }) => unwrap(archiveClient.vods.get(tenant, vodId, { signal })),
  });
  const resumeQuery = useQuery({
    queryKey: ['resume', tenant, vodId],
    queryFn: () => getResumePosition(tenant, vodId),
    gcTime: 0,
  });

  if (tenantQuery.isLoading || vodQuery.isLoading || resumeQuery.isLoading) {
    return (
      <Screen title={title}>
        <Centered loading />
      </Screen>
    );
  }

  const vod = vodQuery.data;
  if (!vod) {
    return (
      <Screen title={title}>
        <Centered message="VOD not found." />
      </Screen>
    );
  }

  const cdn = tenantQuery.data?.cdn;
  if (cdn && isCdnAvailable(vod.created_at, cdn.enabled)) {
    const url = cdnHlsUrl(normalizeCdnBase(cdn.baseUrl), vod.platform_vod_id);
    return <HlsPlayer url={url} tenant={tenant} vod={vod} resumeAt={resumeQuery.data ?? 0} />;
  }

  return <YoutubeFallback vod={vod} />;
}

/** Native HLS playback: AVPlayer on iOS/tvOS, ExoPlayer (Media3) on Android/Android TV. */
function HlsPlayer({ url, tenant, vod, resumeAt }: { url: string; tenant: string; vod: VodDetail; resumeAt: number }) {
  const lastSaved = useRef(0);
  const player = useVideoPlayer({ uri: url, contentType: 'hls' }, (p) => {
    p.timeUpdateEventInterval = 5;
    if (resumeAt > 0) p.currentTime = resumeAt;
    p.play();
  });

  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (Math.abs(currentTime - lastSaved.current) < 10) return;
    lastSaved.current = currentTime;
    saveResumePosition(tenant, String(vod.id), Math.floor(currentTime)).catch(() => {});
  });

  // Save the exact spot when leaving the screen.
  useEffect(
    () => () => {
      try {
        const t = player.currentTime;
        if (t > 0) saveResumePosition(tenant, String(vod.id), Math.floor(t)).catch(() => {});
      } catch {
        // player already released
      }
    },
    [player, tenant, vod.id]
  );

  return (
    <View style={styles.playerRoot}>
      <VideoView player={player} style={styles.video} nativeControls allowsPictureInPicture contentFit="contain" />
      {/* TODO: chat replay overlay, driven by the shared chat sync engine. */}
    </View>
  );
}

/**
 * YouTube embeds in app web views need a valid Referer (see "Error 153"), so for now
 * hand off to the YouTube app. Next step: an embedded player served from an https origin.
 */
function YoutubeFallback({ vod }: { vod: VodDetail }) {
  const upload = vod.vod_uploads.find((u) => u.status !== 'failed') ?? vod.vod_uploads[0];
  return (
    <Screen title={vod.title}>
      <View style={styles.fallback}>
        {upload ? (
          <>
            <Text style={styles.fallbackText}>This VOD is on YouTube.</Text>
            <Focusable
              hasTVPreferredFocus
              style={styles.button}
              onPress={() => Linking.openURL(`https://www.youtube.com/watch?v=${upload.upload_id}`)}
            >
              <Text style={styles.buttonText}>Open in YouTube</Text>
            </Focusable>
          </>
        ) : (
          <Text style={styles.fallbackText}>No playable source for this VOD yet.</Text>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  playerRoot: { flex: 1, backgroundColor: '#000' },
  video: { flex: 1 },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20 },
  fallbackText: { color: colors.muted, fontSize: scale(16) },
  button: { backgroundColor: colors.accent, paddingHorizontal: scale(22), paddingVertical: scale(12) },
  buttonText: { color: '#fff', fontSize: scale(16), fontWeight: '700' },
});
