import type { ChatBadges, ChatToken, Comment, EmoteEntry, EmoteLookup, ResolvedBadge } from '@op/core';
import { emoteSrcSet, emoteUrl, resolveBadges, tokenizeMessage } from '@op/core';
import React, { useCallback } from 'react';
import MessageTooltip from './MessageTooltip';
import { Twemoji } from './Twemoji';

/**
 * Website rendering for chat. Parsing (emotes, zero-width stacking, emoji, links, badges)
 * comes from @op/core, shared with the native app; this file only turns tokens into DOM.
 */

interface UseEmoteRenderingOptions {
  lookup: EmoteLookup;
  badges?: ChatBadges;
  platform: string;
}

interface UseEmoteRenderingReturn {
  transformMessage: (fragments: Comment['message'], keyPrefix: string) => React.ReactNode | null;
  transformBadges: (textBadges: Comment['user_badges'], keyPrefix: string) => React.ReactElement;
}

const emoteClass = (emote: EmoteEntry) =>
  emote.provider === 'Kick'
    ? 'h-auto min-h-[28px] max-h-[32px] w-auto max-w-full border-none'
    : 'h-auto min-h-[28px] w-auto max-w-full border-none';

const emoteSize = (emote: EmoteEntry): React.CSSProperties =>
  emote.width && emote.height ? { width: `${emote.width}px`, height: `${emote.height}px` } : {};

function EmoteImg({ emote, overlayIndex }: { emote: EmoteEntry; overlayIndex?: number }) {
  const isOverlay = overlayIndex !== undefined;
  return (
    <img
      className={
        isOverlay ? 'pointer-events-none h-auto min-h-[28px] w-auto max-w-none border-none' : emoteClass(emote)
      }
      style={{
        ...emoteSize(emote),
        gridArea: '1 / 1',
        verticalAlign: 'middle',
        ...(isOverlay ? { zIndex: 10 + overlayIndex } : {}),
      }}
      src={emoteUrl(emote)}
      srcSet={emoteSrcSet(emote)}
      alt={emote.code}
    />
  );
}

function TooltipBody({ token }: { token: Extract<ChatToken, { type: 'emote' | 'emoji' }> }) {
  const base =
    token.type === 'emoji' ? (
      <>
        <div className="mb-[0.3rem]">
          <Twemoji options={{ className: 'twemoji' }}>{token.text}</Twemoji>
        </div>
        <p className="block text-xs">Twitter Emotes</p>
      </>
    ) : (
      <>
        <img
          className="mb-[0.3rem] w-auto border-none align-top"
          src={emoteUrl(token.emote, 2)}
          alt={token.emote.code}
        />
        <p className="block text-xs font-bold">{token.emote.name || token.emote.code}</p>
        <p className="block text-[11px] text-[#9ca3af]">{`${token.emote.provider} Emotes`}</p>
      </>
    );

  return (
    <div className="flex w-fit max-w-[280px] flex-col gap-0">
      <div className="flex flex-col items-center self-center">{base}</div>
      {token.overlays.length > 0 && (
        <div className="mt-1 flex w-full flex-col items-center border-t border-[#222230] pt-0">
          <p className="mb-1.5 text-[11px] font-semibold text-[#9ca3af]">Modifiers:</p>
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
            {token.overlays.map((zw, i) => (
              <span key={`${zw.code}-${i}`} className="flex items-center text-xs whitespace-nowrap text-[#f0f0f5]">
                <img className="mr-1.5 h-[1.25rem] w-auto border-none align-middle" src={emoteUrl(zw)} alt={zw.code} />-{' '}
                {zw.name || zw.code}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function renderToken(token: ChatToken, key: string): React.ReactNode {
  switch (token.type) {
    case 'text':
      return <span key={key}>{token.text}</span>;
    case 'link':
      return (
        <a
          key={key}
          href={`/leave?target=${encodeURIComponent(token.text)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[var(--chat-accent)] hover:underline"
        >
          {token.text}
        </a>
      );
    case 'emote':
    case 'emoji':
      return (
        <MessageTooltip key={key} title={<TooltipBody token={token} />}>
          <span style={{ display: 'inline-grid', placeItems: 'center', verticalAlign: 'middle' }}>
            {token.type === 'emoji' ? (
              <span
                style={{ gridArea: '1 / 1', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <Twemoji options={{ className: 'twemoji' }}>{token.text}</Twemoji>
              </span>
            ) : (
              <EmoteImg emote={token.emote} />
            )}
            {token.overlays.map((zw, i) => (
              <EmoteImg key={`${zw.code}-${i}`} emote={zw} overlayIndex={i} />
            ))}
          </span>
        </MessageTooltip>
      );
  }
}

const KickGifterIcon = ({ className, style }: { className: string; style?: React.CSSProperties }) => (
  <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} style={style}>
    <path d="M22.34 9.5L26 4H18L16 7L14 4H6L9.66 9.5H4V15.1H28V9.5H22.34Z" fill="#53FC18" />
    <path d="M26.0799 19.0996H5.8999V28.4996H26.0799V19.0996Z" fill="#53FC18" />
    <path d="M26.0799 15.0996H5.8999V19.0996H26.0799V15.0996Z" fill="#32970E" />
  </svg>
);

const badgeStyle: React.CSSProperties = { margin: '0 0.2rem 0.1rem 0', backgroundPosition: '50%' };

function renderBadge(badge: ResolvedBadge, key: string): React.ReactElement {
  const icon =
    badge.kind === 'kick-gifter' ? (
      <KickGifterIcon className="inline-block h-[1rem] min-w-[1rem] align-middle" style={badgeStyle} />
    ) : (
      <img
        className="inline-block h-[1rem] min-w-[1rem] align-middle"
        style={badgeStyle}
        src={badge.url}
        srcSet={badge.srcSet}
        alt=""
      />
    );
  const large =
    badge.kind === 'kick-gifter' ? (
      <KickGifterIcon className="mb-[0.3rem] size-[calc(1em*(18/13))]" />
    ) : (
      <img className="mb-[0.3rem] max-w-full border-none align-top" src={badge.largeUrl ?? badge.url} alt="" />
    );
  return (
    <MessageTooltip
      key={key}
      title={
        <div className="flex w-fit flex-col items-center">
          {large}
          <p className="block text-xs">{badge.title}</p>
        </div>
      }
    >
      {icon}
    </MessageTooltip>
  );
}

export function useEmoteRendering({ lookup, badges, platform }: UseEmoteRenderingOptions): UseEmoteRenderingReturn {
  const transformMessage = useCallback(
    (fragments: Comment['message'], keyPrefix: string): React.ReactNode | null => {
      const tokens = tokenizeMessage(fragments, lookup, platform);
      if (tokens.length === 0) return null;
      return (
        <span style={{ display: 'inline', verticalAlign: 'middle' }}>
          {tokens.map((t, i) => (
            <React.Fragment key={`${keyPrefix}-${i}`}>
              {renderToken(t, `${keyPrefix}-t${i}`)}
              {t.space ? ' ' : null}
            </React.Fragment>
          ))}
        </span>
      );
    },
    [lookup, platform]
  );

  const transformBadges = useCallback(
    (textBadges: Comment['user_badges'], keyPrefix: string): React.ReactElement => (
      <>{resolveBadges(textBadges, badges).map((b) => renderBadge(b, `${keyPrefix}-badge-${b.key}`))}</>
    ),
    [badges]
  );

  return { transformMessage, transformBadges };
}
