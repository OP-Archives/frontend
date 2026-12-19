import type { Comment, PartInfo, PlayerState, VODUpload, GameEntry } from '@op/core';
import { adjustUsernameColor, partTimeToVodTime, toHHMMSS } from '@op/core';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState, useCallback, useMemo, memo } from 'react';
import { useParams } from 'react-router-dom';
import ChatHeader from './ChatHeader';
import ChatMessages from './ChatMessages';
import ChatSettingsModal from './ChatSettingsModal';
import { useEmoteRendering } from './useEmoteRendering';
import { useChatEngine } from '@/hooks/useChatEngine';
import { useChatSettings } from '@/hooks/useChatSettings';
import { hasGetCurrentTime, isNativeVideo } from '@/utils/typeGuards';

interface MemoizedCommentProps {
  comment: Comment;
  showTimestamp: boolean;
  transformBadges: (_badges: Comment['user_badges'], _keyPrefix: string) => React.ReactElement;
  transformMessage: (_fragments: Comment['message'], _keyPrefix: string) => React.ReactNode | null;
  fontFamily: string;
  messageFontSize: number;
}

const MemoizedComment = memo(function MemoizedComment({
  comment,
  showTimestamp,
  transformBadges,
  transformMessage,
  fontFamily,
  messageFontSize,
}: MemoizedCommentProps) {
  return (
    <div
      className="chat-message-optimize chat-message-highlight flex w-full shrink-0 items-baseline px-2 py-1 transition-colors hover:bg-white/5"
      style={{ '--highlight-color': adjustUsernameColor(comment.user_color) } as React.CSSProperties}
    >
      {showTimestamp && (
        <div
          className="mr-2 min-w-0 shrink-0 align-middle text-[#adadb8]"
          style={{ fontSize: 'var(--chat-font-size-timestamp)' }}
        >
          {toHHMMSS(comment.content_offset_seconds)}
        </div>
      )}
      <div
        className="min-w-0 flex-1 leading-6 break-words text-[#f0f0f5]"
        style={{ fontFamily, fontSize: `${messageFontSize}px` }}
      >
        {comment.user_badges && transformBadges(comment.user_badges, `comment-${comment.id}`)}
        <span className="font-bold" style={{ color: adjustUsernameColor(comment.user_color), verticalAlign: 'middle' }}>
          {comment.display_name}
        </span>
        <span style={{ verticalAlign: 'middle' }}>: </span>
        {transformMessage(comment.message, `comment-${comment.id}`)}
      </div>
    </div>
  );
});

export interface ChatProps {
  isPortrait: boolean;
  vodId: string;
  playerRef: React.RefObject<unknown>;
  userChatDelay: number;
  delay?: number;
  youtube?: VODUpload[];
  part?: PartInfo | null;
  setPart?: (_part: PartInfo | null) => void;
  games?: GameEntry[];
  isYoutubeVod?: boolean;
  platform: string;
  playerState: PlayerState;
  setUserChatDelay: (_v: number) => void;
  twitchId?: number;
  chatOnLeft: boolean;
  setChatOnLeft: (_v: boolean) => void;
}

export default function Chat(props: ChatProps) {
  const { tenant: channel } = useParams<{ tenant: string }>() || {};
  const {
    isPortrait,
    vodId,
    playerRef,
    userChatDelay,
    delay,
    youtube,
    part,
    games,
    isYoutubeVod,
    setUserChatDelay,
    platform,
    twitchId,
    chatOnLeft,
    setChatOnLeft,
    playerState,
  } = props;

  const [showChat, setShowChat] = useState(true);
  const [showModal, setShowModal] = useState(false);

  const {
    showTimestamp,
    chatWidth,
    fontFamily,
    messageFontSize,
    chatFilter,
    userChatDelay: settingsDelay,
    setShowTimestamp,
    setChatWidth,
    setFontFamily,
    setMessageFontSize,
  } = useChatSettings();

  const mergedDelay = delay ?? settingsDelay ?? 0;

  const getCurrentTime = useCallback(() => {
    const current = playerRef.current;
    if (!current) return 0;
    let time = 0;
    if (youtube && isYoutubeVod) {
      const index = Math.max(
        0,
        youtube.findIndex((v) => v.part === (part?.part ?? 1))
      );
      time = partTimeToVodTime(youtube, index, hasGetCurrentTime(current) ? current.getCurrentTime() : 0);
    } else if (games) {
      time += parseFloat(games![(part?.part ?? 1) - 1].start);
      if (hasGetCurrentTime(current)) {
        time += current.getCurrentTime();
      }
    } else {
      if (isNativeVideo(current)) {
        time += current.currentTime ?? 0;
      }
    }
    time += mergedDelay;
    time += userChatDelay ?? 0;
    return time;
  }, [playerRef, youtube, mergedDelay, part, userChatDelay, games, isYoutubeVod]);

  const isPlaying = useCallback(() => {
    const current = playerRef.current;
    if (!current) return false;
    if (isYoutubeVod || games) {
      return (
        typeof current === 'object' &&
        current !== null &&
        'getPlayerState' in current &&
        (current as { getPlayerState?: () => number })?.getPlayerState?.() === 1
      );
    }
    if (isNativeVideo(current)) {
      return current.paused === false;
    }
    return false;
  }, [isYoutubeVod, games, playerRef]);

  const {
    messages,
    scrolling,
    isLoading,
    commentsCount,
    lookup,
    badges,
    chatRef,
    bottomAnchorRef,
    handleScroll,
    scrollToBottom,
  } = useChatEngine({
    channel: channel!,
    vodId,
    platform,
    twitchId,
    getCurrentTime,
    isPlaying,
    filter: chatFilter,
    playerState,
  });

  const { transformMessage, transformBadges } = useEmoteRendering({ lookup, badges, platform });

  const commentElements = useMemo(() => {
    return messages.map((comment) => (
      <MemoizedComment
        key={comment.id}
        comment={comment}
        showTimestamp={showTimestamp}
        transformBadges={transformBadges}
        transformMessage={transformMessage}
        fontFamily={fontFamily}
        messageFontSize={messageFontSize}
      />
    ));
  }, [messages, showTimestamp, transformBadges, transformMessage, fontFamily, messageFontSize]);

  return (
    <div
      className={`${isPortrait ? 'w-full flex-1' : 'shrink-0 self-stretch'} relative flex min-h-0 min-w-0 flex-col bg-[#16161e]`}
    >
      {showChat && (
        <>
          <ChatHeader
            isPortrait={isPortrait}
            showChat={showChat}
            setShowChat={setShowChat}
            setShowModal={setShowModal}
            chatOnLeft={chatOnLeft}
          />
          <hr className="border-t border-[#222230]" />
          <div
            className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
            style={{ width: isPortrait ? '100%' : `${chatWidth || 340}px` }}
          >
            <ChatMessages
              comments={messages}
              isLoading={isLoading}
              commentsCount={commentsCount}
              shownMessages={commentElements}
              scrolling={scrolling}
              scrollToBottom={scrollToBottom}
              chatRef={chatRef as React.MutableRefObject<HTMLElement | null>}
              bottomAnchorRef={bottomAnchorRef}
              handleScroll={handleScroll}
            />
          </div>
        </>
      )}
      {!isPortrait && !showChat && (
        <div className={`absolute top-2 ${chatOnLeft ? 'left-2' : 'right-2'} z-50`}>
          <button
            onClick={() => setShowChat(!showChat)}
            className={`flex cursor-pointer items-center justify-center border border-[#222230] bg-[#16161e] p-1.5 text-white shadow-xl transition-all hover:bg-[#18181b] hover:text-gray-300 ${chatOnLeft ? 'rounded-r-lg border-l-0' : 'rounded-l-lg border-r-0'}`}
            title="Expand Chat"
          >
            {chatOnLeft ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>
      )}
      <ChatSettingsModal
        userChatDelay={userChatDelay}
        setUserChatDelay={setUserChatDelay}
        showModal={showModal}
        setShowModal={setShowModal}
        showTimestamp={showTimestamp}
        setShowTimestamp={setShowTimestamp}
        chatWidth={chatWidth}
        setChatWidth={setChatWidth}
        fontFamily={fontFamily}
        setFontFamily={setFontFamily}
        messageFontSize={messageFontSize}
        setMessageFontSize={setMessageFontSize}
        chatOnLeft={chatOnLeft}
        setChatOnLeft={setChatOnLeft}
      />
    </div>
  );
}
