import { useState, useEffect, useRef } from 'react';
import Artplayer from 'artplayer';
import Hls from 'hls.js';
import {
  ExclamationTriangleIcon,
  ArrowPathIcon,
  ForwardIcon,
  SparklesIcon,
} from '@heroicons/react/24/solid';

/**
 * AnimeVerse Native Video Player
 * High-performance, ad-free HLS player powered by Artplayer.js & Hls.js
 * In-platform player with multi-resolution switching, auto-skip intro/outro,
 * WebVTT subtitles, theater & lights-off mode, and automated failover.
 */
const NativePlayer = ({
  malId,
  anilistId,
  currentEpisode = 1,
  track = 'sub',
  autoSkip = true,
  autoNext = true,
  onEpisodeComplete,
  onProgress,
  onServerSwitch,
  isLightsOff = false,
  isTheater = false,
  containerRef,
}) => {
  const artRef = useRef(null);
  const playerContainerRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [streamInfo, setStreamInfo] = useState(null);
  const [hasError, setHasError] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [showSkipButton, setShowSkipButton] = useState(false);
  const [skipType, setSkipType] = useState('intro'); // 'intro' | 'outro'
  const hasTriggeredCompleteRef = useRef(false);

  // 1. Fetch Stream Metadata from Backend
  useEffect(() => {
    let isCancelled = false;
    setLoading(true);
    setHasError(false);
    setErrorMessage('');
    setShowSkipButton(false);
    hasTriggeredCompleteRef.current = false;

    // Destroy existing artplayer instance before loading new episode
    if (artRef.current) {
      if (artRef.current.hls) {
        artRef.current.hls.destroy();
      }
      artRef.current.destroy(true);
      artRef.current = null;
    }

    const fetchStream = async () => {
      try {
        const ep = Math.max(1, parseInt(currentEpisode, 10) || 1);
        const id = parseInt(malId, 10);
        const queryParams = new URLSearchParams({
          track: track === 'dub' ? 'dub' : 'sub',
        });
        if (anilistId) queryParams.append('anilistId', anilistId);

        const res = await fetch(`/api/anime/${id}/stream/${ep}?${queryParams.toString()}`);
        if (!res.ok) {
          throw new Error(`Failed to resolve stream (HTTP ${res.status})`);
        }

        const data = await res.json();
        if (!data.success || !data.streamUrl) {
          throw new Error(data.message || 'No playable stream found');
        }

        if (!isCancelled) {
          setStreamInfo(data);
          setLoading(false);
        }
      } catch (err) {
        console.error('[NativePlayer Error]', err.message);
        if (!isCancelled) {
          setLoading(false);
          setHasError(true);
          setErrorMessage(err.message || 'Stream temporarily unavailable');
        }
      }
    };

    fetchStream();

    return () => {
      isCancelled = true;
    };
  }, [malId, anilistId, currentEpisode, track]);

  // 2. Initialize Artplayer Instance when streamInfo is ready
  useEffect(() => {
    if (!streamInfo || !playerContainerRef.current) return;

    let artInstance = null;
    const subTrack = streamInfo.subtitles?.find(s => s.default) || streamInfo.subtitles?.[0];

    try {
      artInstance = new Artplayer({
        container: playerContainerRef.current,
        url: streamInfo.streamUrl,
        type: 'm3u8',
        customType: {
          m3u8: function (video, url, art) {
            if (Hls.isSupported()) {
              if (art.hls) art.hls.destroy();
              const hls = new Hls({
                enableWorker: true,
                lowLatencyMode: false,
                backBufferLength: 90,
                xhrSetup: (xhr, u) => {
                  if (u.includes('.m3u8')) {
                    xhr.setRequestHeader('Cache-Control', 'no-cache');
                    xhr.setRequestHeader('Pragma', 'no-cache');
                  }
                },
              });

              hls.loadSource(url);
              hls.attachMedia(video);
              art.hls = hls;

              // Populate quality switcher
              hls.on(Hls.Events.MANIFEST_PARSED, () => {
                const levels = hls.levels;
                if (levels && levels.length > 0) {
                  const qualityItems = levels.map((lvl, idx) => ({
                    default: idx === hls.currentLevel,
                    html: `${lvl.height || lvl.name}p`,
                    level: idx,
                  }));

                  qualityItems.unshift({
                    default: hls.autoLevelEnabled,
                    html: 'Auto',
                    level: -1,
                  });

                  art.setting.update({
                    name: 'quality',
                    html: 'Quality',
                    tooltip: 'Auto',
                    selector: qualityItems,
                    onSelect: function (item) {
                      hls.currentLevel = item.level;
                      return item.html;
                    },
                  });
                }
              });

              // Robust HLS Error Recovery
              hls.on(Hls.Events.ERROR, (event, data) => {
                if (data.fatal) {
                  console.warn('[NativePlayer HLS Fatal]', data.type, data.details);
                  switch (data.type) {
                    case Hls.ErrorTypes.NETWORK_ERROR:
                      hls.startLoad();
                      break;
                    case Hls.ErrorTypes.MEDIA_ERROR:
                      hls.recoverMediaError();
                      break;
                    default:
                      hls.destroy();
                      setHasError(true);
                      setErrorMessage('Fatal stream error. Switching to fallback server...');
                      setTimeout(() => onServerSwitch?.('server2'), 2500);
                      break;
                  }
                }
              });
            } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
              video.src = url;
            } else {
              art.notice.show = 'Unsupported video format';
            }
          },
        },
        theme: '#8B5CF6',
        volume: 0.8,
        autoplay: true,
        autoSize: false,
        autoMini: false,
        playbackRate: true,
        aspectRatio: true,
        setting: true,
        hotkey: true,
        pip: true,
        fullscreen: true,
        fullscreenWeb: true,
        ...(subTrack ? {
          subtitle: {
            url: subTrack.url,
            type: 'vtt',
            style: {
              color: '#FFFFFF',
              fontSize: '22px',
              textShadow: '0 2px 4px rgba(0,0,0,0.9), 0 0 2px #000',
              fontWeight: '600',
            },
            encoding: 'utf-8',
          }
        } : {}),
      });

      artRef.current = artInstance;

      // Timeupdate listener for intro skip & progress tracking
      artInstance.on('video:timeupdate', () => {
        const cur = artInstance.currentTime;
        const dur = artInstance.duration;
        setCurrentTime(cur);
        setDuration(dur);

        // Intro / Outro Detection & Auto-Skip Logic
        if (streamInfo.intro) {
          const { start, end } = streamInfo.intro;
          if (cur >= start && cur < end) {
            if (autoSkip) {
              // Direct auto-skip
              artInstance.currentTime = end;
              artInstance.notice.show = 'Intro auto-skipped';
            } else {
              setSkipType('intro');
              setShowSkipButton(true);
            }
          } else {
            if (skipType === 'intro') setShowSkipButton(false);
          }
        }

        if (streamInfo.outro) {
          const { start, end } = streamInfo.outro;
          if (cur >= start && cur < end) {
            if (autoSkip) {
              artInstance.currentTime = end;
              artInstance.notice.show = 'Outro auto-skipped';
            } else {
              setSkipType('outro');
              setShowSkipButton(true);
            }
          } else {
            if (skipType === 'outro') setShowSkipButton(false);
          }
        }

        // Emit progress
        onProgress?.(cur, dur);

        // 85% Completion threshold
        if (dur > 0 && cur / dur >= 0.85 && !hasTriggeredCompleteRef.current) {
          hasTriggeredCompleteRef.current = true;
          onEpisodeComplete?.();
        }
      });

      // Video Ended Listener
      artInstance.on('video:ended', () => {
        if (!hasTriggeredCompleteRef.current) {
          hasTriggeredCompleteRef.current = true;
          onEpisodeComplete?.();
        }
      });
    } catch (err) {
      console.error('[NativePlayer Init Error]', err);
      setHasError(true);
      setErrorMessage(err.message || 'Failed to initialize native player');
    }

    return () => {
      if (artInstance) {
        if (artInstance.hls) {
          artInstance.hls.destroy();
        }
        artInstance.destroy(true);
        artRef.current = null;
      }
    };
  }, [streamInfo, autoSkip, autoNext]);

  // Handle Manual Skip Button Click
  const handleManualSkip = () => {
    if (!artRef.current || !streamInfo) return;
    if (skipType === 'intro' && streamInfo.intro) {
      artRef.current.currentTime = streamInfo.intro.end;
      artRef.current.notice.show = 'Intro skipped';
    } else if (skipType === 'outro' && streamInfo.outro) {
      artRef.current.currentTime = streamInfo.outro.end;
      artRef.current.notice.show = 'Outro skipped';
    }
    setShowSkipButton(false);
  };

  const handleRetry = () => {
    setHasError(false);
    setLoading(true);
    setStreamInfo(null);
  };

  const lightsClass = isLightsOff
    ? 'z-[70] shadow-[0_0_80px_rgba(139,92,246,0.55)] ring-1 ring-white/20'
    : '';

  const playerSizing = isTheater
    ? 'w-full max-h-[82vh] aspect-video mx-auto'
    : 'w-full aspect-video';

  return (
    <div
      ref={containerRef}
      className={`relative bg-black rounded-xl overflow-hidden shadow-2xl transition-all duration-300 ${playerSizing} ${lightsClass}`}
    >
      {/* Loading Screen */}
      {loading && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-dark-100/95 backdrop-blur-sm">
          <div className="relative mb-4">
            <div className="w-14 h-14 border-4 border-purple-500/20 border-t-purple-500 rounded-full animate-spin"></div>
            <SparklesIcon className="w-6 h-6 text-purple-400 absolute inset-0 m-auto animate-pulse" />
          </div>
          <p className="text-white font-semibold text-sm">Initializing Ad-Free Stream...</p>
          <span className="text-xs text-gray-400 mt-1">Connecting to AnimeVerse Native CDN</span>
        </div>
      )}

      {/* Failover / Error Banner */}
      {hasError && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-dark-100/95 p-6 text-center">
          <ExclamationTriangleIcon className="w-12 h-12 text-amber-400 mb-3" />
          <h3 className="text-lg font-bold text-white mb-1">Native Stream Temporarily Unavailable</h3>
          <p className="text-gray-400 text-sm max-w-md mb-5">
            {errorMessage || 'Failed to extract direct stream for this episode.'}
          </p>
          <div className="flex items-center gap-3">
            <button
              onClick={handleRetry}
              className="flex items-center gap-1.5 px-4 py-2 bg-dark-200 hover:bg-dark-300 text-white rounded-lg text-sm font-semibold border border-white/10 transition-colors"
            >
              <ArrowPathIcon className="w-4 h-4" />
              <span>Retry</span>
            </button>
            <button
              onClick={() => onServerSwitch?.('server2')}
              className="flex items-center gap-1.5 px-4 py-2 bg-primary hover:bg-primary/90 text-white rounded-lg text-sm font-bold shadow-lg shadow-primary/30 transition-all"
            >
              <span>Switch to Server 2 (Zoko)</span>
            </button>
            <button
              onClick={() => onServerSwitch?.('server1')}
              className="px-4 py-2 bg-secondary hover:bg-secondary/90 text-dark-100 rounded-lg text-sm font-bold transition-all"
            >
              <span>Server 1 (MegaPlay)</span>
            </button>
          </div>
        </div>
      )}

      {/* Floating Manual Skip Intro / Outro Pill */}
      {showSkipButton && !autoSkip && (
        <button
          onClick={handleManualSkip}
          className="absolute bottom-16 right-6 z-20 flex items-center gap-2 px-4 py-2 bg-purple-600/90 hover:bg-purple-600 text-white font-bold text-xs rounded-full shadow-lg shadow-purple-500/40 backdrop-blur-md border border-white/20 transition-all hover:scale-105 animate-bounce"
        >
          <ForwardIcon className="w-4 h-4" />
          <span>Skip {skipType === 'intro' ? 'Intro' : 'Outro'}</span>
        </button>
      )}

      {/* Artplayer DOM Mount Point */}
      <div ref={playerContainerRef} className="w-full h-full rounded-xl overflow-hidden" />
    </div>
  );
};

export default NativePlayer;
