import { forwardRef, useImperativeHandle, useMemo, useRef } from 'react';
import type { ComponentType, Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView as RNWebView } from 'react-native-webview';
import type { WebViewMessageEvent, WebViewProps } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

interface WebViewHandle {
  injectJavaScript: (script: string) => void;
}
// The package's generic typings don't declare `ref`; the platform components do forward it.
const WebView = RNWebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebViewHandle> }>;

/**
 * The same YouTube IFrame player the website uses, inside a WebView.
 *
 * YouTube rejects embeds without a valid Referer ("Error 153"). WebViews that load
 * local HTML send none, so the page is loaded with an https base URL (the site's own
 * origin). The IFrame API then sends that origin, exactly as it does on overpowered.tv.
 */
const EMBED_ORIGIN = 'https://overpowered.tv';

/** YouTube player states: -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued. */
export type YtState = -1 | 0 | 1 | 2 | 3 | 5;

export interface YoutubePlayerHandle {
  load: (videoId: string, start: number) => void;
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number) => void;
  seekBy: (delta: number) => void;
}

interface Props {
  videoId: string;
  start: number;
  onTime: (seconds: number, state: YtState) => void;
  onState: (state: YtState, seconds: number) => void;
  onError?: (code: number) => void;
}

function playerHtml(videoId: string, start: number) {
  return `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}#p{position:absolute;inset:0;width:100%;height:100%}</style>
</head><body><div id="p"></div><script>
var player;
function send(m){ window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(m)); }
function now(){ return player && player.getCurrentTime ? player.getCurrentTime() : 0; }
window.__cmd = function(c){
  if(!player) return;
  switch(c.type){
    case 'load': player.loadVideoById({ videoId: c.videoId, startSeconds: c.start || 0 }); break;
    case 'play': player.playVideo(); break;
    case 'pause': player.pauseVideo(); break;
    case 'seek': player.seekTo(Math.max(0, c.t), true); break;
    case 'seekBy': player.seekTo(Math.max(0, now() + c.d), true); break;
  }
};
function onYouTubeIframeAPIReady(){
  player = new YT.Player('p', {
    videoId: ${JSON.stringify(videoId)},
    playerVars: { autoplay: 1, playsinline: 1, start: ${Math.max(0, Math.floor(start))}, rel: 0, iv_load_policy: 3 },
    events: {
      onReady: function(){
        player.playVideo();
        setInterval(function(){ if(player.getPlayerState) send({ type: 'time', t: now(), state: player.getPlayerState() }); }, 250);
      },
      onStateChange: function(e){ send({ type: 'state', state: e.data, t: now() }); },
      onError: function(e){ send({ type: 'error', code: e.data }); }
    }
  });
}
</script><script src="https://www.youtube.com/iframe_api"></script></body></html>`;
}

export const YoutubeWebPlayer = forwardRef<YoutubePlayerHandle, Props>(function YoutubeWebPlayer(
  { videoId, start, onTime, onState, onError },
  ref
) {
  const webRef = useRef<WebViewHandle>(null);
  // Build the page once; later video changes go through commands so the player isn't reloaded.
  const source = useMemo(() => ({ html: playerHtml(videoId, start), baseUrl: EMBED_ORIGIN }), []);

  const send = (cmd: Record<string, unknown>) =>
    webRef.current?.injectJavaScript(`window.__cmd(${JSON.stringify(cmd)}); true;`);

  useImperativeHandle(ref, () => ({
    load: (id, s) => send({ type: 'load', videoId: id, start: s }),
    play: () => send({ type: 'play' }),
    pause: () => send({ type: 'pause' }),
    seekTo: (t) => send({ type: 'seek', t }),
    seekBy: (d) => send({ type: 'seekBy', d }),
  }));

  const onMessage = (e: WebViewMessageEvent) => {
    let msg: { type: string; t?: number; state?: YtState; code?: number };
    try {
      msg = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (msg.type === 'time') onTime(msg.t ?? 0, msg.state ?? -1);
    else if (msg.type === 'state') onState(msg.state ?? -1, msg.t ?? 0);
    else if (msg.type === 'error') onError?.(msg.code ?? 0);
  };

  return (
    <View style={styles.root}>
      <WebView
        ref={webRef}
        source={source}
        originWhitelist={['*']}
        onMessage={onMessage}
        javaScriptEnabled
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        allowsFullscreenVideo
        allowsPictureInPictureMediaPlayback
        scrollEnabled={false}
        bounces={false}
        style={styles.web}
        // Don't let taps on YouTube's own links navigate the WebView away from the player.
        // (iOS also asks about the iframe's own loads; only the top frame is restricted.)
        onShouldStartLoadWithRequest={(req: ShouldStartLoadRequest) =>
          req.isTopFrame === false || req.url.startsWith(EMBED_ORIGIN) || req.url === 'about:blank'
        }
      />
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  web: { flex: 1, backgroundColor: '#000' },
});
