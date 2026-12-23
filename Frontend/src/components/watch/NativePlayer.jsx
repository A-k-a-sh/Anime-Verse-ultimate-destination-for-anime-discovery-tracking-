import { useState, useEffect, useRef } from 'react';
import Artplayer from 'artplayer';
import Hls from 'hls.js';
import {
  ExclamationTriangleIcon,
  ArrowPathIcon,
  ForwardIcon,
  SparklesIcon,
} from '@heroicons/react/24/solid';

const SUB_PREF_KEYS = {
  LANG: 'animeverse_sub_lang',
  SIZE: 'animeverse_sub_size',
  BG: 'animeverse_sub_bg',
};

const getSubPref = (key, fallback) => {
  try {
    const val = localStorage.getItem(key);
    return val === null ? fallback : val;
  } catch {
    return fallback;
  }
};

const setSubPref = (key, value) => {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Ignore storage errors
  }
};

const buildSubtitleStyle = (size, hasBg) => ({
  color: '#FFFFFF',
  fontSize: size,
  textShadow: '0 2px 4px rgba(0,0,0,0.9), 0 0 2px #000',
  fontWeight: '600',
  backgroundColor: hasBg ? 'rgba(0, 0, 0, 0.65)' : 'transparent',
  padding: hasBg ? '2px 10px' : '0',
  borderRadius: hasBg ? '6px' : '0',
});

/**
 * AnimeVerse Native Video Player
 * High-performance, ad-free HLS player powered by Artplayer.js & Hls.js
 * In-platform player with multi-resolution switching, auto-skip intro/outro,
 * multi-track WebVTT/SRT subtitles, theater & lights-off mode, and automated failover.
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
  const subFileInputRef = useRef(null);
  const uploadedSubUrlRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [streamInfo, setStreamInfo] = useState(null);
  const [hasError, setHasError] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [activeSkip, setActiveSkip] = useState(null); // 'intro' | 'outro' | null
  const hasTriggeredCompleteRef = useRef(false);
  const activeSkipRef = useRef(null);
  const autoSkippedRef = useRef({ intro: false, outro: false });

  // Keep latest props in refs so toggling Auto-Skip/Auto-Next never recreates the player
  const autoSkipRef = useRef(autoSkip);
  const autoNextRef = useRef(autoNext);
  const onProgressRef = useRef(onProgress);
  const onEpisodeCompleteRef = useRef(onEpisodeComplete);
  const onServerSwitchRef = useRef(onServerSwitch);

  useEffect(() => { autoSkipRef.current = autoSkip; }, [autoSkip]);
  useEffect(() => { autoNextRef.current = autoNext; }, [autoNext]);
  useEffect(() => { onProgressRef.current = onProgress; }, [onProgress]);
  useEffect(() => { onEpisodeCompleteRef.current = onEpisodeComplete; }, [onEpisodeComplete]);
  useEffect(() => { onServerSwitchRef.current = onServerSwitch; }, [onServerSwitch]);

  // 1. Fetch Stream Metadata from Backend
  useEffect(() => {
    let isCancelled = false;
    setLoading(true);
    setHasError(false);
    setErrorMessage('');
    setActiveSkip(null);
    activeSkipRef.current = null;
    autoSkippedRef.current = { intro: false, outro: false };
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
    const allSubs = Array.isArray(streamInfo.subtitles) ? streamInfo.subtitles : [];
    const savedSubLang = getSubPref(SUB_PREF_KEYS.LANG, '');
    const savedSubSize = getSubPref(SUB_PREF_KEYS.SIZE, '22px');
    const savedSubBg = getSubPref(SUB_PREF_KEYS.BG, 'false') === 'true';
    const isSubInitiallyOff = savedSubLang === 'off';

    const matchedSavedSub = !isSubInitiallyOff && savedSubLang
      ? allSubs.find(s => s.label === savedSubLang || s.lang === savedSubLang)
      : null;
    const subTrack = matchedSavedSub || allSubs.find(s => s.default) || allSubs[0] || null;

    const subtitleSelector = [
      {
        default: isSubInitiallyOff || !subTrack,
        html: 'Off',
        action: 'off',
      },
      ...allSubs.map((s) => ({
        default: !isSubInitiallyOff && subTrack?.url === s.url,
        html: s.label || s.lang || 'Unknown',
        url: s.url,
        label: s.label || s.lang || 'Unknown',
        action: 'track',
      })),
      {
        default: false,
        html: 'Upload (.vtt / .srt)...',
        action: 'upload',
      },
    ];

    const subSizeOptions = [
      { html: 'Small', value: '18px' },
      { html: 'Normal', value: '22px' },
      { html: 'Large', value: '26px' },
      { html: 'XL', value: '30px' },
    ].map(opt => ({ ...opt, default: opt.value === savedSubSize }));

    const settings = [
      {
        name: 'subtitles',
        html: 'Subtitles',
        tooltip: isSubInitiallyOff || !subTrack ? 'Off' : (subTrack.label || subTrack.lang || 'On'),
        selector: subtitleSelector,
        onSelect: function (item) {
          if (item.action === 'upload') {
            subFileInputRef.current?.click();
            return this.tooltip || 'Upload';
          }
          if (item.action === 'off') {
            artInstance.subtitle.show = false;
            setSubPref(SUB_PREF_KEYS.LANG, 'off');
            artInstance.notice.show = 'Subtitles off';
            return 'Off';
          }
          artInstance.subtitle.switch(item.url, { name: item.label, type: 'vtt' });
          artInstance.subtitle.show = true;
          setSubPref(SUB_PREF_KEYS.LANG, item.label);
          return item.label;
        },
      },
      {
        name: 'subtitle-size',
        html: 'Subtitle Size',
        tooltip: subSizeOptions.find(o => o.default)?.html || 'Normal',
        selector: subSizeOptions,
        onSelect: function (item) {
          const currentBg = getSubPref(SUB_PREF_KEYS.BG, 'false') === 'true';
          artInstance.subtitle.style(buildSubtitleStyle(item.value, currentBg));
          setSubPref(SUB_PREF_KEYS.SIZE, item.value);
          return item.html;
        },
      },
      {
        name: 'subtitle-bg',
        html: 'Subtitle Box',
        switch: savedSubBg,
        tooltip: savedSubBg ? 'On' : 'Off',
        onSwitch: function (item) {
          const nextState = !item.switch;
          const currentSize = getSubPref(SUB_PREF_KEYS.SIZE, '22px');
          artInstance.subtitle.style(buildSubtitleStyle(currentSize, nextState));
          setSubPref(SUB_PREF_KEYS.BG, nextState);
          item.tooltip = nextState ? 'On' : 'Off';
          return nextState;
        },
      },
    ];

    const highlights = [];
    if (streamInfo.intro) {
      highlights.push({ time: streamInfo.intro.start, text: 'Intro Start' });
      highlights.push({ time: streamInfo.intro.end, text: 'Intro End' });
    }
    if (streamInfo.outro) {
      highlights.push({ time: streamInfo.outro.start, text: 'Outro Start' });
      highlights.push({ time: streamInfo.outro.end, text: 'Outro End' });
    }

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
                      setTimeout(() => onServerSwitchRef.current?.('server2'), 2500);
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
        subtitleOffset: true,
        settings,
        highlight: highlights,
        ...(subTrack ? {
          subtitle: {
            url: subTrack.url,
            type: 'vtt',
            name: subTrack.label || subTrack.lang || 'English',
            style: buildSubtitleStyle(savedSubSize, savedSubBg),
            encoding: 'utf-8',
          }
        } : {}),
      });

      artRef.current = artInstance;
      if (isSubInitiallyOff) {
        artInstance.subtitle.show = false;
      }

      // Timeupdate listener for intro/outro skip & progress tracking
      artInstance.on('video:timeupdate', () => {
        const cur = artInstance.currentTime;
        const dur = artInstance.duration;
        setCurrentTime(cur);
        setDuration(dur);

        // Intro / Outro Detection & Auto-Skip Logic
        let nextSkip = null;
        if (streamInfo.intro && cur >= streamInfo.intro.start && cur < streamInfo.intro.end - 1) {
          nextSkip = 'intro';
          if (autoSkipRef.current && !autoSkippedRef.current.intro) {
            autoSkippedRef.current.intro = true;
            artInstance.currentTime = streamInfo.intro.end;
            artInstance.notice.show = 'Intro auto-skipped';
            nextSkip = null;
          }
        } else if (streamInfo.outro && cur >= streamInfo.outro.start && cur < streamInfo.outro.end - 1) {
          nextSkip = 'outro';
          if (autoSkipRef.current && !autoSkippedRef.current.outro) {
            autoSkippedRef.current.outro = true;
            artInstance.currentTime = streamInfo.outro.end;
            artInstance.notice.show = 'Outro auto-skipped';
            nextSkip = null;
          }
        }

        if (activeSkipRef.current !== nextSkip) {
          activeSkipRef.current = nextSkip;
          setActiveSkip(nextSkip);
        }

        // Emit progress
        onProgressRef.current?.(cur, dur);

        // 85% Completion threshold
        if (dur > 0 && cur / dur >= 0.85 && !hasTriggeredCompleteRef.current) {
          hasTriggeredCompleteRef.current = true;
          onEpisodeCompleteRef.current?.();
        }
      });

      // Video Ended Listener
      artInstance.on('video:ended', () => {
        if (!hasTriggeredCompleteRef.current) {
          hasTriggeredCompleteRef.current = true;
          onEpisodeCompleteRef.current?.();
        }
      });
    } catch (err) {
      console.error('[NativePlayer Init Error]', err);
      setHasError(true);
      setErrorMessage(err.message || 'Failed to initialize native player');
    }

    return () => {
      if (uploadedSubUrlRef.current) {
        URL.revokeObjectURL(uploadedSubUrlRef.current);
        uploadedSubUrlRef.current = null;
      }
      if (artInstance) {
        if (artInstance.hls) {
          artInstance.hls.destroy();
        }
        artInstance.destroy(true);
        artRef.current = null;
      }
    };
  }, [streamInfo]);

  // Handle Local Subtitle File Upload (.vtt / .srt)
  const handleSubtitleUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file || !artRef.current) return;

    if (uploadedSubUrlRef.current) {
      URL.revokeObjectURL(uploadedSubUrlRef.current);
    }

    const blobUrl = URL.createObjectURL(file);
    uploadedSubUrlRef.current = blobUrl;
    const ext = (file.name.split('.').pop() || 'vtt').toLowerCase();
    const type = ext === 'srt' ? 'srt' : 'vtt';

    artRef.current.subtitle.switch(blobUrl, { name: file.name, type });
    artRef.current.subtitle.show = true;
    const currentSize = getSubPref(SUB_PREF_KEYS.SIZE, '22px');
    const currentBg = getSubPref(SUB_PREF_KEYS.BG, 'false') === 'true';
    artRef.current.subtitle.style(buildSubtitleStyle(currentSize, currentBg));
    artRef.current.notice.show = `Loaded subtitle: ${file.name}`;
    e.target.value = '';
  };

  // Handle Manual Skip Button Click
  const handleManualSkip = () => {
    if (!artRef.current || !streamInfo || !activeSkipRef.current) return;
    const type = activeSkipRef.current;
    if (type === 'intro' && streamInfo.intro) {
      autoSkippedRef.current.intro = true;
      artRef.current.currentTime = streamInfo.intro.end;
      artRef.current.notice.show = 'Intro skipped';
    } else if (type === 'outro' && streamInfo.outro) {
      autoSkippedRef.current.outro = true;
      artRef.current.currentTime = streamInfo.outro.end;
      artRef.current.notice.show = 'Outro skipped';
    }
    activeSkipRef.current = null;
    setActiveSkip(null);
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
      {activeSkip && !autoSkip && (
        <button
          onClick={handleManualSkip}
          className="absolute bottom-16 right-5 z-20 flex items-center gap-2 px-4 py-2 bg-purple-600/90 hover:bg-purple-500 text-white font-bold text-xs rounded-lg shadow-lg shadow-purple-500/40 backdrop-blur-md border border-white/25 transition-all hover:scale-105 active:scale-95"
        >
          <ForwardIcon className="w-4 h-4" />
          <span>Skip {activeSkip === 'intro' ? 'Intro' : 'Outro'}</span>
        </button>
      )}

      {/* Hidden local subtitle file input (.vtt / .srt) */}
      <input
        ref={subFileInputRef}
        type="file"
        accept=".vtt,.srt"
        onChange={handleSubtitleUpload}
        className="hidden"
      />

      {/* Artplayer DOM Mount Point */}
      <div ref={playerContainerRef} className="w-full h-full rounded-xl overflow-hidden" />
    </div>
  );
};

export default NativePlayer;
