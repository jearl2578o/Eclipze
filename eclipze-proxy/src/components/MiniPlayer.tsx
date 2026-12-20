import React, { useEffect, useRef } from 'react';
import Hls from 'hls.js';
import { X, Maximize2 } from 'lucide-react';
import { MiniPlayerState } from '../types/proxy';

interface MiniPlayerProps {
  player: MiniPlayerState | null;
  onClose: () => void;
  onExpand: () => void;
  hasMusicBar?: boolean;
}

export const MiniPlayer: React.FC<MiniPlayerProps> = ({ player, onClose, onExpand, hasMusicBar }) => {
  const videoRef = useRef<HTMLVideoElement>(null);

  const isMp4 =
    player?.kind === 'movie' &&
    (player.streamType === 'mp4' || /\.(mp4|webm)(\?|$)/i.test(player.streamUrl || ''));
  const isHls =
    player?.kind === 'movie' &&
    (player.streamType === 'hls' || /\.m3u8(\?|$)/i.test(player.streamUrl || '') || (player.streamUrl || '').includes('/api/stream/'));

  useEffect(() => {
    const video = videoRef.current;
    if (!player || !isHls || !video || !player.streamUrl) return;
    let hls: Hls | null = null;
    let cancelled = false;

    const attach = (m3u8Url: string) => {
      if (cancelled || !videoRef.current) return;
      if (Hls.isSupported()) {
        hls = new Hls({ enableWorker: true });
        hls.loadSource(m3u8Url);
        hls.attachMedia(videoRef.current);
      } else if (videoRef.current.canPlayType('application/vnd.apple.mpegurl')) {
        videoRef.current.src = m3u8Url;
      }
    };

    if (player.streamUrl.includes('/api/stream/resolve')) {
      fetch(player.streamUrl)
        .then((r) => r.json())
        .then((d) => {
          if (cancelled || !videoRef.current) return;
          if (d?.ok && d.mp4Url) {
            videoRef.current.src = d.mp4Url;
            videoRef.current.play().catch(() => {});
          } else if (d?.ok && d.hlsUrl) {
            attach(d.hlsUrl);
          }
        })
        .catch(() => {});
    } else {
      attach(player.streamUrl);
    }

    return () => {
      cancelled = true;
      hls?.destroy();
    };
  }, [player?.streamUrl, isHls]);

  if (!player) return null;

  return (
    <div
      className={`fixed right-4 z-40 w-80 rounded-2xl overflow-hidden bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/15 shadow-2xl transition-all ${
        hasMusicBar ? 'bottom-24' : 'bottom-4'
      }`}
    >
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-200 dark:border-white/10">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{player.title}</div>
          <div className="text-[10px] text-slate-500 truncate">{player.subtitle}</div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={onExpand}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500"
            title="Open in theater"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500"
            title="Close mini-player"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="aspect-video bg-black">
        {player.kind === 'youtube' ? (
          <iframe
            src={`/api/yt-proxy/player/${encodeURIComponent(player.id)}?autoplay=1&muted=0&short=0`}
            title={player.title}
            className="w-full h-full border-0"
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          />
        ) : isMp4 ? (
          <video
            src={player.streamUrl}
            poster={player.poster}
            controls
            autoPlay
            playsInline
            className="w-full h-full"
          />
        ) : isHls ? (
          <video
            ref={videoRef}
            poster={player.poster}
            controls
            autoPlay
            playsInline
            crossOrigin="anonymous"
            className="w-full h-full"
          />
        ) : (
          <iframe
            src={player.streamUrl}
            title={player.title}
            className="w-full h-full border-0"
            sandbox="allow-scripts allow-same-origin allow-forms allow-presentation"
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
          />
        )}
      </div>
    </div>
  );
};
