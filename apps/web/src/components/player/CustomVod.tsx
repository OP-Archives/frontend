import type { PlayerState } from '@op/core';
import { ResumeTracker, convertTimestamp } from '@op/core';
import { useVod } from '@op/core/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useLocation, useParams } from 'react-router-dom';
import BaseVod from './BaseVod';
import { PlayerLayout } from './PlayerLayout';
import { RecentItemsVods } from '@/components/player/RecentItems';
import { usePlayerLayout } from '@/components/player/usePlayerLayout';
import Loading from '@/components/ui/Loading';
import VideoObjectJsonLd from '@/components/ui/VideoObjectJsonLd';
import { useTenantContext } from '@/contexts/TenantContext';
import { getResumePosition, saveResumePosition, clearResumePosition } from '@/utils/positionStorage';

export interface CustomVodProps {
  logo?: string;
  cdnBase?: string;
  type?: 'cdn' | 'manual';
  twitchId?: number;
}

export default function CustomVod(props: CustomVodProps) {
  const { logo = '', cdnBase, twitchId } = props;
  const location = useLocation();
  const params = useParams<{ vodId: string; tenant: string }>();
  const vodId = params.vodId ?? '';
  const tenant = params.tenant ?? '';
  const channel = tenant;
  const { tenant: tenantData } = useTenantContext();
  const { data: vod } = useVod(channel, vodId);
  const [timestamp, setTimestamp] = useState<number | undefined>(undefined);
  const [delay, setDelay] = useState(0);
  const [userChatDelay, setUserChatDelay] = useState(0);
  const [playerState, setPlayerState] = useState<PlayerState>(-1);
  const playerRef = useRef<HTMLVideoElement | null>(null);

  const { isPortrait, chatOnLeft, setChatOnLeft } = usePlayerLayout(vodId);

  useEffect(() => {
    console.info(`Chat Delay: ${userChatDelay + delay} seconds`);
    return;
  }, [userChatDelay, delay]);

  useEffect(() => {
    if (!vodId) return;

    const search = new URLSearchParams(location.search);
    const timestampQuery = search.get('t');
    const timestampValue = timestampQuery !== null ? convertTimestamp(timestampQuery) : 0;
    if (timestampValue > 0) {
      setTimestamp(timestampValue);
    } else {
      const savedPosition = getResumePosition(vodId, 'vod_', tenant);
      if (savedPosition !== null && savedPosition > 0) {
        console.info(`Resuming Playback from ${savedPosition}`);
        setTimestamp(savedPosition);
      }
    }
  }, [vodId, location.search]);

  const tracker = useMemo(
    () =>
      new ResumeTracker({
        save: (seconds) => saveResumePosition(vodId, seconds, 'vod_', tenant),
        clear: () => clearResumePosition(vodId, 'vod_', tenant),
      }),
    [vodId, tenant]
  );

  useEffect(() => {
    const video = playerRef.current;
    if (playerState === -1 || !vodId || !video) return;
    if (playerState === 0) return tracker.ended(true);
    if (playerState === 2) return tracker.paused(video.currentTime);
    if (playerState !== 1) return;
    tracker.started(video.currentTime);
    const interval = setInterval(() => tracker.playing(video.currentTime), 1000);
    return () => clearInterval(interval);
  }, [playerState, vodId, tracker]);

  if (vod === undefined) return <Loading logo={logo} />;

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
        <link rel="canonical" href={`https://overpowered.tv/${tenant}/${props.type}/${vodId}`} />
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
            playerRef={playerRef}
            vod={vod}
            timestamp={timestamp}
            setTimestamp={setTimestamp}
            setDelay={setDelay}
            setPlayerState={setPlayerState}
            cdnBase={cdnBase}
            type={props.type}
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
          setUserChatDelay,
          playerState,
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
