import twemoji from '@twemoji/api';
import { useEffect, useRef } from 'react';
import type { PropsWithChildren } from 'react';

twemoji.base = 'https://cdn.jsdelivr.net/gh/jdecked/twemoji@latest/assets/';
twemoji.ext = '.svg';

interface TwemojiProps extends PropsWithChildren {
  options?: Record<string, unknown>;
}

export function Twemoji({ children, options = {} }: TwemojiProps) {
  const ref = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      twemoji.parse(ref.current, {
        folder: 'svg',
        ext: '.svg',
        ...options,
      });
    }
  }, [children, options]);
  return (
    <span style={{ display: 'inline-block', verticalAlign: 'middle' }} ref={ref}>
      {children}
    </span>
  );
}
