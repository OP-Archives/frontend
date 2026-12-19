import {
  buildChatFilter,
  cdnHlsUrl,
  isCdnAvailable,
  locateInParts,
  normalizeCdnBase,
  partTimeToVodTime,
  unwrap,
  youtubeChatDelay,
  youtubeParts,
} from '@op/core';
import type { Tenant, VODUpload, VodDetail } from '@op/core';
import { useQuery } from '@tanstack/react-query';
import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import { Linking, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { archiveClient } from '../api';
import { useChatSettings } from '../chatSettings';
import { ChatPanel } from '../components/chat/ChatPanel';
import { Focusable } from '../components/Focusable';
import { YoutubeWebPlayer } from '../components/players/YoutubeWebPlayer';
import type { YoutubePlayerHandle, YtState } from '../components/players/YoutubeWebPlayer';
import { Centered, Screen } from '../components/Screen';
import { useNav } from '../navigation';
import { clearResumePosition, getResumePosition, saveResumePosition } from '../storage';
import { colors, isTV, scale } from '../theme';
import { useChatReplay } from '../useChatReplay';

/** What the chat engine reads from whichever player is active. */
interface PlaybackClock {
  /** Whole-VOD seconds, before the user's chat delay. */
  getTime: () => number;
  isPlaying: () => boolean;
}

interface PlaybackEvents {
  clock: MutableRefObject<PlaybackClock>;
  onPlayingChange: (playing: boolean) => void;
}

type Source = 'cdn' | 'youtube';

const IS_APPLE_TV = Platform.OS === 'ios' && Platform.isTV;
const SAVE_EVERY_S = 10;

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
  if (!vod || !tenantQuery.data) {
    return (
      <Screen title={title}>
        <Centered message="VOD not found." />
      </Screen>
    );
  }
  return <Watch tenant={tenant} tenantData={tenantQuery.data} vod={vod} resumeAt={resumeQuery.data ?? 0} />;
}

function Watch({
  tenant,
  tenantData,
  vod,
  resumeAt,
}: {
  tenant: string;
  tenantData: Tenant;
  vod: VodDetail;
  resumeAt: number;
}) {
  const { back } = useNav();
  const { width, height } = useWindowDimensions();
  const landscape = width > height;

  const parts = useMemo(() => youtubeParts(vod), [vod]);
  const cdnBase = normalizeCdnBase(tenantData.cdn?.baseUrl);
  const cdnOk = !!cdnBase && isCdnAvailable(vod.created_at, tenantData.cdn?.enabled ?? false);
  const ytOk = parts.length > 0;
  const [source, setSource] = useState<Source | null>(cdnOk ? 'cdn' : ytOk ? 'youtube' : null);

  const twitchId = useMemo(() => {
    const id = tenantData.platforms.find((p) => p.name === 'twitch')?.id;
    return id ? parseInt(id, 10) : undefined;
  }, [tenantData]);

  const [settings, updateSettings] = useChatSettings();
  const filter = useMemo(() => buildChatFilter(settings.filterWords), [settings.filterWords]);
  const clock = useRef<PlaybackClock>({ getTime: () => 0, isPlaying: () => false });
  const delayRef = useRef(settings.userChatDelay);
  delayRef.current = settings.userChatDelay;

  const chat = useChatReplay({
    tenant,
    vodId: String(vod.id),
    platform: vod.platform,
    twitchId,
    getTime: () => clock.current.getTime() + delayRef.current,
    isPlaying: () => clock.current.isPlaying(),
    filter,
  });

  // A delay change is a jump in chat time: resync if playing.
  useEffect(() => {
    if (clock.current.isPlaying()) chat.play();
  }, [settings.userChatDelay]);

  const events: PlaybackEvents = {
    clock,
    onPlayingChange: (playing) => (playing ? chat.play() : chat.pause()),
  };

  let player: React.ReactNode;
  if (source === 'cdn') {
    player = (
      <HlsPlayback
        url={cdnHlsUrl(cdnBase, vod.platform_vod_id)}
        tenant={tenant}
        vod={vod}
        resumeAt={resumeAt}
        {...events}
      />
    );
  } else if (source === 'youtube' && IS_APPLE_TV) {
    player = <AppleTvYoutubeHandoff parts={parts} />;
  } else if (source === 'youtube') {
    player = <YoutubePlayback parts={parts} tenant={tenant} vod={vod} resumeAt={resumeAt} {...events} />;
  } else {
    player = <Centered message="No playable source for this VOD yet." />;
  }

  const showChat = settings.showChat && source !== null;
  const chatWidth = isTV ? 460 : Math.min(380, Math.max(280, width * 0.32));

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        {!isTV && (
          <Focusable onPress={back} style={styles.barButton} accessibilityLabel="Back">
            <Text style={styles.barText}>‹</Text>
          </Focusable>
        )}
        <Text style={styles.title} numberOfLines={1}>
          {vod.title}
        </Text>
        {cdnOk && ytOk && (
          <Focusable
            style={styles.barButton}
            onPress={() => setSource((s) => (s === 'cdn' ? 'youtube' : 'cdn'))}
            accessibilityLabel="Switch video source"
          >
            <Text style={styles.barText}>{source === 'cdn' ? 'CDN' : 'YouTube'} ⇄</Text>
          </Focusable>
        )}
        {!settings.showChat && (
          <Focusable style={styles.barButton} onPress={() => updateSettings({ showChat: true })}>
            <Text style={styles.barText}>Show chat</Text>
          </Focusable>
        )}
      </View>

      <View style={[styles.body, { flexDirection: landscape ? 'row' : 'column' }]}>
        {/* key: remount the player when switching source so the old one is released. */}
        <View key={source ?? 'none'} style={landscape ? styles.playerLandscape : styles.playerPortrait}>
          {player}
        </View>
        {showChat && (
          <View style={landscape ? { width: chatWidth } : styles.chatPortrait}>
            <ChatPanel
              chat={chat}
              platform={vod.platform}
              settings={settings}
              updateSettings={updateSettings}
              onClose={() => updateSettings({ showChat: false })}
            />
          </View>
        )}
      </View>
    </View>
  );
}

/** Native HLS: AVPlayer on iOS/tvOS, ExoPlayer (Media3) on Android/Android TV. */
function HlsPlayback({
  url,
  tenant,
  vod,
  resumeAt,
  clock,
  onPlayingChange,
}: { url: string; tenant: string; vod: VodDetail; resumeAt: number } & PlaybackEvents) {
  const lastSaved = useRef(resumeAt);
  const player = useVideoPlayer({ uri: url, contentType: 'hls' }, (p) => {
    p.timeUpdateEventInterval = 1;
    if (resumeAt > 0) p.currentTime = resumeAt;
    p.play();
  });

  clock.current = {
    getTime: () => {
      try {
        return player.currentTime;
      } catch {
        return 0;
      }
    },
    isPlaying: () => {
      try {
        return player.playing;
      } catch {
        return false;
      }
    },
  };

  useEventListener(player, 'playingChange', ({ isPlaying }) => {
    onPlayingChange(isPlaying);
    if (!isPlaying) saveResumePosition(tenant, String(vod.id), Math.floor(player.currentTime)).catch(() => {});
  });
  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (Math.abs(currentTime - lastSaved.current) < SAVE_EVERY_S) return;
    lastSaved.current = currentTime;
    saveResumePosition(tenant, String(vod.id), Math.floor(currentTime)).catch(() => {});
  });
  useEventListener(player, 'playToEnd', () => {
    clearResumePosition(tenant, String(vod.id)).catch(() => {});
  });

  useEffect(
    () => () => {
      try {
        const t = player.currentTime;
        if (t > 0) saveResumePosition(tenant, String(vod.id), Math.floor(t)).catch(() => {});
      } catch {
        // already released
      }
    },
    [player, tenant, vod.id]
  );

  return <VideoView player={player} style={styles.fill} nativeControls allowsPictureInPicture contentFit="contain" />;
}

/** Multi-part YouTube playback in the embedded IFrame player, mapped to whole-VOD time for chat and resume. */
function YoutubePlayback({
  parts,
  tenant,
  vod,
  resumeAt,
  clock,
  onPlayingChange,
}: { parts: VODUpload[]; tenant: string; vod: VodDetail; resumeAt: number } & PlaybackEvents) {
  const start = useMemo(() => locateInParts(parts, resumeAt), [parts, resumeAt]);
  const [partIndex, setPartIndex] = useState(start.index);
  const [playing, setPlaying] = useState(false);
  const partRef = useRef(start.index);
  const local = useRef({ t: start.offset, state: -1 as YtState });
  const lastSaved = useRef(resumeAt);
  const ytRef = useRef<YoutubePlayerHandle>(null);
  const delay = useMemo(() => youtubeChatDelay(vod, parts), [vod, parts]);

  const vodTime = () => partTimeToVodTime(parts, partRef.current, local.current.t);
  clock.current = {
    // Chat offsets count from the start of the stream; uploads start `delay` seconds in.
    getTime: () => vodTime() + delay,
    isPlaying: () => local.current.state === 1,
  };

  const save = () => {
    const t = vodTime();
    if (t > 0) saveResumePosition(tenant, String(vod.id), Math.floor(t)).catch(() => {});
    lastSaved.current = t;
  };

  const goToPart = (index: number, offset = 0) => {
    if (index < 0 || index >= parts.length) return;
    partRef.current = index;
    local.current = { t: offset, state: 3 };
    setPartIndex(index);
    ytRef.current?.load(parts[index].upload_id, offset);
  };

  const onState = (state: YtState, t: number) => {
    local.current = { t, state };
    setPlaying(state === 1);
    onPlayingChange(state === 1);
    if (state === 2) save();
    if (state === 0) {
      if (partRef.current + 1 < parts.length) goToPart(partRef.current + 1);
      else clearResumePosition(tenant, String(vod.id)).catch(() => {});
    }
  };

  const onTime = (t: number, state: YtState) => {
    local.current = { t, state };
    if (state === 1 && Math.abs(vodTime() - lastSaved.current) >= SAVE_EVERY_S) save();
  };

  // Save the exact spot when leaving the screen.
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => () => saveRef.current(), []);

  return (
    <View style={styles.fill}>
      <YoutubeWebPlayer
        ref={ytRef}
        videoId={parts[start.index].upload_id}
        start={start.offset}
        onTime={onTime}
        onState={onState}
      />
      {(isTV || parts.length > 1) && (
        <View style={styles.controls}>
          {isTV && (
            <>
              <ControlButton
                label={playing ? '❚❚' : '▶'}
                preferFocus
                onPress={() => (playing ? ytRef.current?.pause() : ytRef.current?.play())}
              />
              <ControlButton label="−10s" onPress={() => ytRef.current?.seekBy(-10)} />
              <ControlButton label="+10s" onPress={() => ytRef.current?.seekBy(10)} />
            </>
          )}
          {parts.length > 1 && (
            <>
              <ControlButton label="‹ Part" onPress={() => goToPart(partIndex - 1)} />
              <Text style={styles.partLabel}>
                Part {partIndex + 1} / {parts.length}
              </Text>
              <ControlButton label="Part ›" onPress={() => goToPart(partIndex + 1)} />
            </>
          )}
        </View>
      )}
    </View>
  );
}

/** Apple TV has no WebView, so the embedded player can't run there. */
function AppleTvYoutubeHandoff({ parts }: { parts: VODUpload[] }) {
  const id = parts[0]?.upload_id;
  return (
    <View style={styles.handoff}>
      <Text style={styles.handoffText}>On Apple TV, YouTube VODs open in the YouTube app.</Text>
      <ControlButton
        label="Open in YouTube"
        preferFocus
        onPress={() => Linking.openURL(`youtube://watch?v=${id}`).catch(() => {})}
      />
    </View>
  );
}

function ControlButton({ label, onPress, preferFocus }: { label: string; onPress: () => void; preferFocus?: boolean }) {
  return (
    <Focusable hasTVPreferredFocus={isTV && preferFocus} style={styles.control} onPress={onPress}>
      <Text style={styles.controlText}>{label}</Text>
    </Focusable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: isTV ? 16 : 48,
    paddingBottom: 6,
    paddingHorizontal: isTV ? 32 : 8,
  },
  barButton: { paddingHorizontal: scale(10), paddingVertical: scale(4) },
  barText: { color: colors.text, fontSize: scale(15), fontWeight: '600' },
  title: { flex: 1, color: colors.text, fontSize: scale(15), fontWeight: '700' },
  body: { flex: 1 },
  playerLandscape: { flex: 1, backgroundColor: '#000' },
  playerPortrait: { width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000' },
  chatPortrait: { flex: 1 },
  fill: { flex: 1 },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: scale(8),
    padding: scale(6),
    backgroundColor: colors.surface,
  },
  control: { backgroundColor: colors.background, paddingHorizontal: scale(12), paddingVertical: scale(6) },
  controlText: { color: colors.text, fontSize: scale(14), fontWeight: '700' },
  partLabel: { color: colors.muted, fontSize: scale(13), marginHorizontal: 4 },
  handoff: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  handoffText: { color: colors.muted, fontSize: scale(16), textAlign: 'center' },
});
