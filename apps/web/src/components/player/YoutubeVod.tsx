import type { PartInfo, PlayerState } from '@op/core';
import {
  ResumeTracker,
  convertTimestamp,
  locateInParts,
  partTimeToVodTime,
  youtubeChatDelay,
  youtubeParts,
} from '@op/core';
import { useVod } from '@op/core/react';
import { useCallback, useEffect, useMemo, useRef, useState, ChangeEvent } from 'react';
import { Helmet } from 'react-helmet-async';
import { useLocation, useParams } from 'react-router-dom';
import BaseVod from './BaseVod';
import { PlayerLayout } from './PlayerLayout';
import { RecentItemsVods } from '@/components/player/RecentItems';
import { usePlayerLayout } from '@/components/player/usePlayerLayout';
import Loading from '@/components/ui/Loading';
import { NotFound } from '@/components/ui/NotFound';
import VideoObjectJsonLd from '@/components/ui/VideoObjectJsonLd';
import { useTenantContext } from '@/contexts/TenantContext';
import { getResumePosition, saveResumePosition, clearResumePosition } from '@/utils/positionStorage';

export interface YoutubeVodProps {
  type?: string;
  logo?: string;
  twitchId?: number;
  origin?: string;
}

export default function YoutubeVod(props: YoutubeVodProps) {
  const { type, logo = '', twitchId, origin } = props;
  const location = useLocation();
  const params = useParams<{ vodId: string; tenant: string }>();
  const { vodId = '', tenant = '' } = params;
  const channel = tenant;
  const { tenant: tenantData } = useTenantContext();
  const { data: vod } = useVod(channel, vodId);
  const youtube = useMemo(() => (vod ? youtubeParts(vod, type as 'live' | 'vod' | undefined) : undefined), [vod, type]);
  const delay = useMemo(() => (vod && youtube ? youtubeChatDelay(vod, youtube) : undefined), [vod, youtube]);
  const [part, setPart] = useState<PartInfo | null>(null);
  const [userChatDelay, setUserChatDelay] = useState(0);
  const [playerState, setPlayerState] = useState<PlayerState>(-1);
  const playerRef = useRef<HTMLVideoElement | null>(null);

  const { isPortrait, chatOnLeft, setChatOnLeft } = usePlayerLayout(vodId);

  // Where to start: ?t= / ?part= from the URL, otherwise the saved resume position.
  useEffect(() => {
    if (!youtube || !vodId) return;
    const search = new URLSearchParams(location.search);
    const timestampQuery = search.get('t');
    let timestamp = timestampQuery !== null ? convertTimestamp(timestampQuery) : 0;
    const partQuery = search.get('part');
    if (timestamp === 0) {
      const saved = getResumePosition(vodId, 'vod_', tenant);
      if (saved !== null && saved > 0) {
        console.info(`Resuming Playback from ${saved}`);
        timestamp = saved;
      }
    }
    if (timestamp === 0 && partQuery !== null) {
      setPart({ part: parseInt(partQuery), timestamp: 0 });
      return;
    }
    const { index, offset } = locateInParts(youtube, timestamp);
    setPart({ part: youtube[index]?.part ?? index + 1, timestamp: offset });
  }, [location.search, vodId, youtube]);

  /** Whole-VOD seconds for the current part and player position. */
  const vodTime = useCallback(() => {
    if (!youtube || !part) return 0;
    const ytP = playerRef.current as { getCurrentTime?(): number } | null | undefined;
    const index = Math.max(
      0,
      youtube.findIndex((v) => v.part === part.part)
    );
    return partTimeToVodTime(youtube, index, ytP?.getCurrentTime?.() ?? 0);
  }, [youtube, part]);

  const tracker = useMemo(
    () =>
      new ResumeTracker({
        save: (seconds) => saveResumePosition(vodId, seconds, 'vod_', tenant),
        clear: () => clearResumePosition(vodId, 'vod_', tenant),
      }),
    [vodId, tenant]
  );

  useEffect(() => {
    if (playerState === -1 || !vodId || !playerRef.current || !youtube || !part) return;
    if (playerState === 0) return tracker.ended(part.part === youtube[youtube.length - 1]?.part);
    if (playerState === 2) return tracker.paused(vodTime());
    if (playerState !== 1) return;
    tracker.started(vodTime());
    const interval = setInterval(() => tracker.playing(vodTime()), 1000);
    return () => clearInterval(interval);
  }, [playerState, vodId, youtube, part, tracker, vodTime]);

  const handlePartChange = (evt: ChangeEvent<HTMLSelectElement>) => {
    const tmpPart = Number(evt.target.value) + 1;
    setPart({ part: tmpPart, timestamp: 0 });
  };

  useEffect(() => {
    if (delay === undefined) return;
    console.info(`Chat Delay: ${userChatDelay + delay} seconds`);
  }, [userChatDelay, delay]);

  if (vod === undefined || !part || delay === undefined || youtube === undefined) return <Loading logo={logo} />;

  if (youtube.length === 0) return <NotFound />;

  const displayName = tenantData?.display_name || tenant || '';
  const thumbnailUrl = vod.vod_uploads?.[0]?.thumbnail_url || vod.thumbnail_url || '';
  const pageTitle = `${displayName} VOD ${vodId} - op archive`;
  const formattedDate = new Date(vod.created_at).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <>
      <Helmet>
        <title>{pageTitle}</title>
        <link rel="canonical" href={`https://overpowered.tv/${tenant}/youtube/${vodId}`} />
        <meta name="description" content={`${vod.title} - archived on ${formattedDate} on op archive`} />
        <meta property="og:title" content={pageTitle} />
        <meta property="og:description" content={`Watch ${vod.title} archived on ${formattedDate} on op archive`} />
        {thumbnailUrl && <meta property="og:image" content={thumbnailUrl} />}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={pageTitle} />
        <meta name="twitter:description" content={`Watch ${vod.title} archived on ${formattedDate} on op archive`} />
        {thumbnailUrl && <meta name="twitter:image" content={thumbnailUrl} />}
      </Helmet>
      <VideoObjectJsonLd
        title={vod.title}
        thumbnailUrl={thumbnailUrl}
        uploadDate={vod.created_at}
        durationSeconds={vod.duration}
        displayName={displayName}
      />
      <PlayerLayout
        isPortrait={isPortrait}
        chatOnLeft={chatOnLeft}
        setChatOnLeft={setChatOnLeft}
        tenantData={tenantData}
        playerElement={
          <BaseVod
            {...props}
            logo={logo}
            handlePartChange={handlePartChange}
            youtube={youtube}
            isYoutubeVod={true}
            playerRef={playerRef}
            part={part}
            setPart={setPart}
            vod={vod}
            setPlayerState={setPlayerState}
            origin={origin}
            isPortrait={isPortrait}
            tenant={tenant}
          />
        }
        chatProps={{
          isPortrait,
          vodId: vodId!,
          playerRef,
          delay,
          userChatDelay,
          youtube,
          part: part ?? null,
          setPart,
          setUserChatDelay,
          playerState,
          isYoutubeVod: true,
          platform: vod?.platform,
          twitchId,
          chatOnLeft,
          setChatOnLeft,
        }}
        recentItems={
          vod && (
            <RecentItemsVods
              currentId={vod.id}
              prev={vod.prev}
              next={vod.next}
              currentVod={{
                id: vod.id,
                platform: vod.platform,
                platform_vod_id: vod.platform_vod_id,
                title: vod.title,
                duration: vod.duration,
                created_at: vod.created_at,
                thumbnail_url: vod.vod_uploads?.[0]?.thumbnail_url || null,
                is_live: vod.is_live,
                chapters: vod.chapters,
              }}
            />
          )
        }
      />
    </>
  );
}
