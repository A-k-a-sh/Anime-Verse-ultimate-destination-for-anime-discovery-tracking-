import { useState, useEffect, useRef } from 'react';
import Artplayer from 'artplayer';
import Hls from 'hls.js';
import DOMPurify from 'dompurify';
import {
  ExclamationTriangleIcon,
  ArrowPathIcon,
  ForwardIcon,
  SparklesIcon,
  PlayIcon,
  XMarkIcon,
} from '@heroicons/react/24/solid';
import { watchStorage } from '../../utils/watchStorage';

const PREF_KEYS = {
  SUB_LANG: 'animeverse_sub_lang',
  SUB_SIZE: 'animeverse_sub_size',
  SUB_BG: 'animeverse_sub_bg',
  SUB_COLOR: 'animeverse_sub_color',
  SUB_POS: 'animeverse_sub_pos',
  SUB_EDGE: 'animeverse_sub_edge',
  AUDIO_LANG: 'animeverse_audio_lang',
  PLAYBACK_RATE: 'animeverse_playback_rate',
  VOLUME: 'animeverse_player_volume',
  MUTED: 'animeverse_player_muted',
};

const getPref = (key, fallback) => {
  try {
    const val = localStorage.getItem(key);
    return val === null ? fallback : val;
  } catch {
    return fallback;
  }
};

const setPref = (key, value) => {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Ignore storage errors
  }
};

const SUB_EDGE_SHADOWS = {
  shadow: '0 2px 4px rgba(0,0,0,0.9), 0 0 2px #000',
  outline: '-1.5px -1.5px 0 #000, 1.5px -1.5px 0 #000, -1.5px 1.5px 0 #000, 1.5px 1.5px 0 #000, 0 2px 6px rgba(0,0,0,0.95)',
  none: 'none',
};

const getSavedSubPrefs = () => ({
  size: getPref(PREF_KEYS.SUB_SIZE, '22px'),
  hasBg: getPref(PREF_KEYS.SUB_BG, 'false') === 'true',
  color: getPref(PREF_KEYS.SUB_COLOR, '#FFFFFF'),
  pos: getPref(PREF_KEYS.SUB_POS, '40px'),
  edge: getPref(PREF_KEYS.SUB_EDGE, 'shadow'),
});

const buildSubtitleStyle = ({
  size = '22px',
  hasBg = false,
  color = '#FFFFFF',
  pos = '40px',
  edge = 'shadow',
} = {}) => ({
  color,
  fontSize: size,
  lineHeight: '1.35',
  bottom: pos,
  textShadow: SUB_EDGE_SHADOWS[edge] ?? SUB_EDGE_SHADOWS.shadow,
  fontWeight: '600',
  backgroundColor: hasBg ? 'rgba(0, 0, 0, 0.7)' : 'transparent',
  padding: hasBg ? '4px 12px' : '0',
  borderRadius: hasBg ? '6px' : '0',
});

const sanitizeVtt = (vttText) => {
  if (typeof vttText !== 'string') return '';
  return vttText
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      // Preserve WebVTT headers, blank lines, cue IDs/timestamps, and STYLE/NOTE blocks
      if (
        !trimmed ||
        trimmed === 'WEBVTT' ||
        trimmed.startsWith('WEBVTT ') ||
        trimmed.includes('-->') ||
        /^\d+$/.test(trimmed)
      ) {
        return line;
      }
      return DOMPurify.sanitize(line, {
        ALLOWED_TAGS: ['i', 'b', 'u', 'em', 'strong', 'br'],
        ALLOWED_ATTR: [],
      });
    })
    .join('\n');
};

const formatTime = (seconds) => {
  const total = Math.max(0, Math.floor(seconds || 0));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${mins}:${pad(secs)}`;
};

/**
 * AnimeVerse Native Video Player
 * High-performance, ad-free HLS player powered by Artplayer.js & Hls.js.
 * Features:
 * - Multi-resolution adaptive bitrate + live quality badge
 * - Multi-audio track switcher (hls.audioTracks)
 * - Multi-track WebVTT/SRT subtitle switcher, local upload, size/box/offset controls
 * - Intro/Outro AniSkip highlights on seekbar + manual & auto-skip
 * - Resume playback position prompt
 * - Polished hotkeys (Space, ←/→ ±10s, ↑/↓, M, C) and 2× hold fast-forward
 * - Bounded error retries, clean unmount teardown, and automated iframe failover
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
  const failoverTimerRef = useRef(null);
  const resumeTimerRef = useRef(null);
  const lastSavedPosRef = useRef(0);
  const activeSkipRef = useRef(null);
  const autoSkippedRef = useRef({ intro: false, outro: false });
  const hasTriggeredCompleteRef = useRef(false);
  const lastActiveSubLabelRef = useRef(null);
  const hasCheckedResumeRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [streamInfo, setStreamInfo] = useState(null);
  const [hasError, setHasError] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [activeSkip, setActiveSkip] = useState(null); // 'intro' | 'outro' | null
  const [resumeTime, setResumeTime] = useState(0);
  const [retryCount, setRetryCount] = useState(0);

  // Keep latest props in refs so toggling settings never recreates the player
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
    const abortController = new AbortController();
    setLoading(true);
    setHasError(false);
    setErrorMessage('');
    setActiveSkip(null);
    setResumeTime(0);
    setStreamInfo(null);
    activeSkipRef.current = null;
    autoSkippedRef.current = { intro: false, outro: false };
    hasTriggeredCompleteRef.current = false;
    hasCheckedResumeRef.current = false;
    lastSavedPosRef.current = 0;

    if (failoverTimerRef.current) {
      clearTimeout(failoverTimerRef.current);
      failoverTimerRef.current = null;
    }
    if (resumeTimerRef.current) {
      clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }

    const fetchStream = async () => {
      try {
        const ep = Math.max(1, parseInt(currentEpisode, 10) || 1);
        const id = parseInt(malId, 10);
        const queryParams = new URLSearchParams({
          track: track === 'dub' ? 'dub' : 'sub',
        });
        if (anilistId) queryParams.append('anilistId', anilistId);

        const res = await fetch(`/api/anime/${id}/stream/${ep}?${queryParams.toString()}`, {
          signal: abortController.signal,
        });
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
        if (err?.name === 'AbortError' || isCancelled) return;
        console.error('[NativePlayer Error]', err.message);
        setLoading(false);
        setHasError(true);
        setErrorMessage(err.message || 'Stream temporarily unavailable');
      }
    };

    fetchStream();

    return () => {
      isCancelled = true;
      abortController.abort();
    };
  }, [malId, anilistId, currentEpisode, track, retryCount]);

  // 2. Initialize Artplayer Instance when streamInfo is ready
  useEffect(() => {
    if (!streamInfo || !playerContainerRef.current) return;

    Artplayer.SEEK_STEP = 10;

    let artInstance = null;
    let hlsInstance = null;
    let networkRetries = 0;
    let mediaRetries = 0;
    const MAX_NETWORK_RETRIES = 2;
    const MAX_MEDIA_RETRIES = 2;
    let qualityLevelsCache = [];
    let audioTracksCache = [];
    let hasAddedSkipRanges = false;

    const savedVolumeRaw = parseFloat(getPref(PREF_KEYS.VOLUME, '0.8'));
    const savedVolume = Number.isFinite(savedVolumeRaw)
      ? Math.min(1, Math.max(0, savedVolumeRaw))
      : 0.8;
    const savedMuted = getPref(PREF_KEYS.MUTED, 'false') === 'true';
    const savedRateRaw = parseFloat(getPref(PREF_KEYS.PLAYBACK_RATE, '1'));
    const savedPlaybackRate = Number.isFinite(savedRateRaw)
      ? Math.min(3, Math.max(0.25, Math.round(savedRateRaw * 20) / 20))
      : 1;
    const formatSpeedLabel = (r) => (Math.abs(r - 1) < 0.001 ? 'Normal' : `${r.toFixed(2).replace(/\.00$/, '')}x`);

    // Subtitle setup
    const allSubs = Array.isArray(streamInfo.subtitles) ? streamInfo.subtitles : [];
    const savedSubLang = getPref(PREF_KEYS.SUB_LANG, '');
    const savedSubPrefs = getSavedSubPrefs();
    const isSubInitiallyOff = savedSubLang === 'off';

    const matchedSavedSub = !isSubInitiallyOff && savedSubLang
      ? allSubs.find((s) => s.label === savedSubLang || s.lang === savedSubLang)
      : null;
    const subTrack = matchedSavedSub || allSubs.find((s) => s.default) || allSubs[0] || null;
    lastActiveSubLabelRef.current = subTrack?.label || subTrack?.lang || null;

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
      { html: '2XL', value: '38px' },
      { html: '3XL', value: '48px' },
      { html: '4XL', value: '58px' },
    ].map((opt) => ({ ...opt, default: opt.value === savedSubPrefs.size }));

    const subColorOptions = [
      { html: '<span style="color:#FFFFFF">●</span> White', label: 'White', value: '#FFFFFF' },
      { html: '<span style="color:#FACC15">●</span> Yellow', label: 'Yellow', value: '#FACC15' },
      { html: '<span style="color:#22D3EE">●</span> Cyan', label: 'Cyan', value: '#22D3EE' },
      { html: '<span style="color:#4ADE80">●</span> Green', label: 'Green', value: '#4ADE80' },
      { html: '<span style="color:#F472B6">●</span> Pink', label: 'Pink', value: '#F472B6' },
      { html: '<span style="color:#FB923C">●</span> Orange', label: 'Orange', value: '#FB923C' },
    ].map((opt) => ({ ...opt, default: opt.value === savedSubPrefs.color }));

    const subEdgeOptions = [
      { html: 'Drop Shadow', value: 'shadow' },
      { html: 'Heavy Outline', value: 'outline' },
      { html: 'None', value: 'none' },
    ].map((opt) => ({ ...opt, default: opt.value === savedSubPrefs.edge }));

    const subPosOptions = [
      { html: 'Low', value: '20px' },
      { html: 'Default', value: '40px' },
      { html: 'Raised', value: '70px' },
      { html: 'High', value: '100px' },
    ].map((opt) => ({ ...opt, default: opt.value === savedSubPrefs.pos }));

    const updateQualityBadge = (text) => {
      const badgeEl = artInstance?.controls?.['quality-badge'];
      if (badgeEl) {
        badgeEl.textContent = text;
      }
    };

    const renderSkipBarSegments = (duration) => {
      if (hasAddedSkipRanges || !duration || duration <= 0 || !artInstance) return;
      const progressInner = artInstance.query('.art-control-progress-inner');
      if (!progressInner) return;

      const addBand = (interval, color, label) => {
        if (!interval) return;
        const start = Math.max(0, Math.min(duration, Number(interval.start)));
        const end = Math.max(start, Math.min(duration, Number(interval.end)));
        if (end <= start) return;

        const leftPct = (start / duration) * 100;
        const widthPct = ((end - start) / duration) * 100;
        const band = document.createElement('div');
        band.className = 'art-skip-range-band';
        band.title = label;
        band.style.cssText = `
          position: absolute;
          top: 0;
          bottom: 0;
          left: ${leftPct}%;
          width: ${widthPct}%;
          background: ${color};
          opacity: 0.72;
          pointer-events: none;
          z-index: 15;
          border-radius: 2px;
        `;
        progressInner.appendChild(band);
      };

      if (streamInfo.intro) addBand(streamInfo.intro, '#a855f7', 'Intro (OP)');
      if (streamInfo.outro) addBand(streamInfo.outro, '#f59e0b', 'Outro (ED)');
      hasAddedSkipRanges = true;
    };

    const updateAudioSettings = (hls) => {
      const tracks = hls.audioTracks || [];
      if (tracks.length <= 1 || !artInstance || artInstance.isDestroy) return;

      // Avoid rebuilding if track list hasn't changed
      const sig = tracks.map((t) => `${t.id}:${t.name}:${t.lang}`).join('|');
      if (sig === audioTracksCache.join('|')) return;
      audioTracksCache = [sig];

      const savedAudioLang = getPref(PREF_KEYS.AUDIO_LANG, '').toLowerCase();
      if (savedAudioLang) {
        const matchIdx = tracks.findIndex(
          (t) =>
            (t.lang || '').toLowerCase() === savedAudioLang ||
            (t.name || '').toLowerCase() === savedAudioLang
        );
        if (matchIdx >= 0 && matchIdx !== hls.audioTrack) {
          hls.audioTrack = matchIdx;
        }
      }

      const activeIdx = hls.audioTrack >= 0 ? hls.audioTrack : 0;
      const audioItems = tracks.map((t, idx) => ({
        default: idx === activeIdx,
        html: t.name || t.lang || `Audio ${idx + 1}`,
        lang: t.lang || t.name || `audio-${idx}`,
        trackIndex: idx,
      }));

      const activeLabel = audioItems[activeIdx]?.html || 'Default';
      const existing = artInstance.setting.find('audio');
      const settingConfig = {
        name: 'audio',
        html: 'Audio',
        tooltip: activeLabel,
        selector: audioItems,
        onSelect: function (item) {
          hls.audioTrack = item.trackIndex;
          setPref(PREF_KEYS.AUDIO_LANG, item.lang);
          artInstance.notice.show = `Audio: ${item.html}`;
          return item.html;
        },
      };

      if (existing) {
        artInstance.setting.update(settingConfig);
      } else {
        artInstance.setting.add(settingConfig);
      }
    };

    const updateQualitySettings = (hls) => {
      const levels = hls.levels || [];
      if (!levels.length || !artInstance || artInstance.isDestroy) return;

      qualityLevelsCache = levels;
      const items = levels.map((lvl, idx) => ({
        default: !hls.autoLevelEnabled && idx === hls.currentLevel,
        html: `${lvl.height || lvl.name}p`,
        level: idx,
      }));

      items.unshift({
        default: hls.autoLevelEnabled,
        html: 'Auto',
        level: -1,
      });

      const currentLabel = hls.autoLevelEnabled
        ? 'Auto'
        : `${levels[hls.currentLevel]?.height || ''}p`;

      const existing = artInstance.setting.find('quality');
      const settingConfig = {
        name: 'quality',
        html: 'Quality',
        tooltip: currentLabel,
        selector: items,
        onSelect: function (item) {
          hls.currentLevel = item.level;
          if (item.level === -1) {
            const activeH = hls.levels?.[hls.loadLevel]?.height;
            updateQualityBadge(activeH ? `Auto · ${activeH}p` : 'Auto');
          } else {
            updateQualityBadge(item.html);
          }
          return item.html;
        },
      };

      if (existing) {
        artInstance.setting.update(settingConfig);
      } else {
        artInstance.setting.add(settingConfig);
      }
    };

    const settings = [
      {
        name: 'subtitles',
        html: 'Subtitles',
        tooltip: isSubInitiallyOff || !subTrack ? 'Off' : (subTrack.label || subTrack.lang || 'On'),
        selector: subtitleSelector,
        onSelect: function (item) {
          if (item.action === 'upload') {
            subFileInputRef.current?.click();
            const currentTooltip = artInstance?.setting?.find('subtitles')?.tooltip;
            return currentTooltip || lastActiveSubLabelRef.current || 'Off';
          }
          if (item.action === 'off') {
            artInstance.subtitle.show = false;
            setPref(PREF_KEYS.SUB_LANG, 'off');
            artInstance.notice.show = 'Subtitles off';
            return 'Off';
          }
          artInstance.option.subtitle.escape = false;
          artInstance.subtitle.switch(item.url, {
            name: item.label,
            type: 'vtt',
            escape: false,
            onVttLoad: sanitizeVtt,
          });
          artInstance.subtitle.show = true;
          lastActiveSubLabelRef.current = item.label;
          setPref(PREF_KEYS.SUB_LANG, item.label);
          return item.label;
        },
      },
      {
        name: 'subtitle-style',
        html: 'Subtitle Style',
        width: 260,
        tooltip: subSizeOptions.find((o) => o.default)?.html || 'Normal',
        selector: [
          {
            name: 'subtitle-size',
            html: 'Size',
            tooltip: subSizeOptions.find((o) => o.default)?.html || 'Normal',
            selector: subSizeOptions,
            onSelect: function (item) {
              setPref(PREF_KEYS.SUB_SIZE, item.value);
              artInstance.subtitle.style(buildSubtitleStyle(getSavedSubPrefs()));
              const parent = artInstance?.setting?.find('subtitle-style');
              if (parent) {
                parent.tooltip = item.html;
              }
              return item.html;
            },
          },
          {
            name: 'subtitle-color',
            html: 'Color',
            tooltip: subColorOptions.find((o) => o.default)?.label || 'White',
            selector: subColorOptions,
            onSelect: function (item) {
              setPref(PREF_KEYS.SUB_COLOR, item.value);
              artInstance.subtitle.style(buildSubtitleStyle(getSavedSubPrefs()));
              return item.label;
            },
          },
          {
            name: 'subtitle-edge',
            html: 'Outline',
            tooltip: subEdgeOptions.find((o) => o.default)?.html || 'Drop Shadow',
            selector: subEdgeOptions,
            onSelect: function (item) {
              setPref(PREF_KEYS.SUB_EDGE, item.value);
              artInstance.subtitle.style(buildSubtitleStyle(getSavedSubPrefs()));
              return item.html;
            },
          },
          {
            name: 'subtitle-pos',
            html: 'Position',
            tooltip: subPosOptions.find((o) => o.default)?.html || 'Default',
            selector: subPosOptions,
            onSelect: function (item) {
              setPref(PREF_KEYS.SUB_POS, item.value);
              artInstance.subtitle.style(buildSubtitleStyle(getSavedSubPrefs()));
              return item.html;
            },
          },
          {
            name: 'subtitle-bg',
            html: 'Background Box',
            switch: savedSubPrefs.hasBg,
            tooltip: savedSubPrefs.hasBg ? 'On' : 'Off',
            onSwitch: function (item) {
              const nextState = !item.switch;
              setPref(PREF_KEYS.SUB_BG, nextState);
              artInstance.subtitle.style(buildSubtitleStyle(getSavedSubPrefs()));
              item.tooltip = nextState ? 'On' : 'Off';
              return nextState;
            },
          },
        ],
      },
      {
        name: 'playback-speed',
        html: 'Playback Speed',
        width: 280,
        tooltip: formatSpeedLabel(savedPlaybackRate),
        selector: [
          {
            name: 'playback-speed-panel',
            html: '',
            onSelect: function () {
              return formatSpeedLabel(artInstance?.playbackRate || savedPlaybackRate);
            },
            mounted: function (el) {
              const MIN_RATE = 0.25;
              const MAX_RATE = 3.0;
              const STEP = 0.05;
              const PRESETS = [1.0, 1.25, 1.5, 2.0, 3.0];

              el.classList.add('av-speed-item');
              el.innerHTML = '';

              const wrap = document.createElement('div');
              wrap.className = 'av-speed-panel';
              wrap.addEventListener('click', (e) => e.stopPropagation());
              wrap.addEventListener('mousedown', (e) => e.stopPropagation());
              wrap.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });

              const readout = document.createElement('div');
              readout.className = 'av-speed-readout';

              const sliderRow = document.createElement('div');
              sliderRow.className = 'av-speed-slider-row';

              const minusBtn = document.createElement('button');
              minusBtn.type = 'button';
              minusBtn.className = 'av-speed-step-btn';
              minusBtn.textContent = '−';
              minusBtn.setAttribute('aria-label', 'Decrease playback speed');

              const slider = document.createElement('input');
              slider.type = 'range';
              slider.className = 'av-speed-slider';
              slider.min = String(MIN_RATE);
              slider.max = String(MAX_RATE);
              slider.step = String(STEP);

              const plusBtn = document.createElement('button');
              plusBtn.type = 'button';
              plusBtn.className = 'av-speed-step-btn';
              plusBtn.textContent = '+';
              plusBtn.setAttribute('aria-label', 'Increase playback speed');

              sliderRow.append(minusBtn, slider, plusBtn);

              const presetsRow = document.createElement('div');
              presetsRow.className = 'av-speed-presets';
              const presetBtns = PRESETS.map((rate) => {
                const col = document.createElement('div');
                col.className = 'av-speed-preset-col';
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'av-speed-preset-btn';
                btn.textContent = Number.isInteger(rate) ? rate.toFixed(1) : String(rate);
                btn.dataset.rate = String(rate);
                col.appendChild(btn);
                if (rate === 1.0) {
                  const sub = document.createElement('span');
                  sub.className = 'av-speed-preset-label';
                  sub.textContent = 'Normal';
                  col.appendChild(sub);
                }
                presetsRow.appendChild(col);
                return btn;
              });

              const syncUI = (rate) => {
                const clamped = Math.min(MAX_RATE, Math.max(MIN_RATE, Math.round(rate * 20) / 20));
                readout.textContent = `${clamped.toFixed(2)}x`;
                slider.value = String(clamped);
                const pct = ((clamped - MIN_RATE) / (MAX_RATE - MIN_RATE)) * 100;
                slider.style.setProperty('--av-speed-pct', `${pct}%`);
                presetBtns.forEach((btn) => {
                  const matches = Math.abs(parseFloat(btn.dataset.rate) - clamped) < 0.001;
                  btn.classList.toggle('is-active', matches);
                });
              };

              const applyRate = (nextRate) => {
                const clamped = Math.min(MAX_RATE, Math.max(MIN_RATE, Math.round(nextRate * 20) / 20));
                syncUI(clamped);
                if (artInstance && !artInstance.isDestroy) {
                  artInstance.playbackRate = clamped;
                  const speedSetting = artInstance.setting?.find('playback-speed');
                  if (speedSetting?.$tooltip) {
                    speedSetting.$tooltip.textContent = formatSpeedLabel(clamped);
                  }
                }
                setPref(PREF_KEYS.PLAYBACK_RATE, clamped);
              };

              minusBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                applyRate((parseFloat(slider.value) || 1) - STEP);
              });

              plusBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                applyRate((parseFloat(slider.value) || 1) + STEP);
              });

              slider.addEventListener('input', (e) => {
                e.stopPropagation();
                applyRate(parseFloat(slider.value));
              });

              presetBtns.forEach((btn) => {
                btn.addEventListener('click', (e) => {
                  e.stopPropagation();
                  applyRate(parseFloat(btn.dataset.rate));
                });
              });

              syncUI(savedPlaybackRate);
              wrap.append(readout, sliderRow, presetsRow);
              el.appendChild(wrap);
            },
          },
        ],
      },
    ];

    const highlights = [];
    if (streamInfo.intro) {
      highlights.push({ time: streamInfo.intro.start, text: 'Intro Start (OP)' });
      highlights.push({ time: streamInfo.intro.end, text: 'Intro End' });
    }
    if (streamInfo.outro) {
      highlights.push({ time: streamInfo.outro.start, text: 'Outro Start (ED)' });
      highlights.push({ time: streamInfo.outro.end, text: 'Outro End' });
    }

    const isMp4 = streamInfo.format === 'mp4';
    const mp4Sources = isMp4 && Array.isArray(streamInfo.sources) ? streamInfo.sources : [];
    const defaultMp4Source = mp4Sources.find((s) => s.url === streamInfo.streamUrl) || mp4Sources[0] || null;
    const mp4QualityOptions = mp4Sources.map((s) => ({
      default: defaultMp4Source?.url === s.url,
      html: s.label || 'HD',
      url: s.url,
    }));

    try {
      artInstance = new Artplayer({
        container: playerContainerRef.current,
        url: streamInfo.streamUrl,
        type: isMp4 ? 'mp4' : 'm3u8',
        ...(mp4QualityOptions.length > 1 ? { quality: mp4QualityOptions } : {}),
        ...(isMp4
          ? {}
          : {
              customType: {
                m3u8: function (video, url, art) {
                  if (Hls.isSupported()) {
                    if (art.hls) {
                      art.hls.destroy();
                      art.hls = null;
                    }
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

                    hlsInstance = hls;
                    hls.loadSource(url);
                    hls.attachMedia(video);
                    art.hls = hls;

                    hls.on(Hls.Events.MANIFEST_PARSED, () => {
                      networkRetries = 0;
                      mediaRetries = 0;
                      updateQualitySettings(hls);
                      updateAudioSettings(hls);
                      const initHeight = hls.levels?.[hls.currentLevel]?.height || hls.levels?.[hls.loadLevel]?.height;
                      updateQualityBadge(
                        hls.autoLevelEnabled
                          ? (initHeight ? `Auto · ${initHeight}p` : 'Auto')
                          : (initHeight ? `${initHeight}p` : 'HD')
                      );
                    });

                    hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
                      updateAudioSettings(hls);
                    });

                    hls.on(Hls.Events.LEVEL_SWITCHED, (_, data) => {
                      const lvl = qualityLevelsCache[data.level];
                      if (lvl?.height) {
                        updateQualityBadge(hls.autoLevelEnabled ? `Auto · ${lvl.height}p` : `${lvl.height}p`);
                      }
                    });

                    // Bounded HLS Error Recovery + Automated Failover
                    hls.on(Hls.Events.ERROR, (_, data) => {
                      if (!data.fatal || art.isDestroy) return;
                      console.warn('[NativePlayer HLS Fatal]', data.type, data.details);

                      if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetries < MAX_NETWORK_RETRIES) {
                        networkRetries += 1;
                        art.notice.show = `Reconnecting stream (${networkRetries}/${MAX_NETWORK_RETRIES})...`;
                        hls.startLoad();
                        return;
                      }

                      if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetries < MAX_MEDIA_RETRIES) {
                        mediaRetries += 1;
                        art.notice.show = `Recovering media playback (${mediaRetries}/${MAX_MEDIA_RETRIES})...`;
                        hls.recoverMediaError();
                        return;
                      }

                      hls.destroy();
                      art.hls = null;
                      if (hlsInstance === hls) hlsInstance = null;
                      setHasError(true);
                      setErrorMessage('Stream error detected. Switching to fallback server...');
                      if (failoverTimerRef.current) clearTimeout(failoverTimerRef.current);
                      failoverTimerRef.current = setTimeout(() => {
                        onServerSwitchRef.current?.('server2');
                      }, 2500);
                    });
                  } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
                    video.src = url;
                  } else {
                    art.notice.show = 'Unsupported video format';
                  }
                },
              },
            }),
        theme: '#8B5CF6',
        volume: savedVolume,
        muted: savedMuted,
        autoplay: true,
        autoSize: false,
        autoMini: false,
        playbackRate: false,
        screenshot: true,
        aspectRatio: true,
        setting: true,
        hotkey: true,
        fastForward: true,
        pip: true,
        fullscreen: true,
        fullscreenWeb: true,
        subtitleOffset: true,
        settings,
        controls: [
          {
            name: 'quality-badge',
            position: 'right',
            index: 10,
            html: isMp4 ? (defaultMp4Source?.label || 'MP4') : 'AUTO',
            tooltip: 'Video Quality',
            style: {
              padding: '2px 8px',
              margin: '0 6px',
              borderRadius: '6px',
              fontSize: '11px',
              fontWeight: '700',
              letterSpacing: '0.02em',
              background: 'rgba(139, 92, 246, 0.25)',
              border: '1px solid rgba(139, 92, 246, 0.45)',
              color: '#ddd6fe',
              cursor: 'pointer',
              height: '24px',
              lineHeight: '20px',
              alignSelf: 'center',
            },
            click: function () {
              artInstance.setting.show = true;
            },
          },
        ],
        highlight: highlights,
        ...(subTrack
          ? {
              subtitle: {
                url: subTrack.url,
                type: 'vtt',
                name: subTrack.label || subTrack.lang || 'English',
                style: buildSubtitleStyle(savedSubPrefs),
                encoding: 'utf-8',
                escape: false,
                onVttLoad: sanitizeVtt,
              },
            }
          : {}),
      });

      artRef.current = artInstance;
      artInstance.option.subtitle.escape = false;
      if (savedPlaybackRate !== 1) {
        artInstance.playbackRate = savedPlaybackRate;
      }
      if (isSubInitiallyOff) {
        artInstance.subtitle.show = false;
      }

      if (isMp4) {
        artInstance.on('video:error', () => {
          if (artInstance.isDestroy) return;
          setHasError(true);
          setErrorMessage('Direct MP4 stream failed to load.');
        });
        artInstance.on('restart', () => {
          const active = mp4Sources.find((s) => s.url === artInstance.url);
          if (active?.label) updateQualityBadge(active.label);
        });
      }

      // Custom hotkeys (non-conflicting with Watch.jsx N/P/S/T/L/F/Esc)
      artInstance.hotkey.add('KeyM', () => {
        artInstance.muted = !artInstance.muted;
        artInstance.notice.show = artInstance.muted ? 'Muted' : 'Unmuted';
      });

      artInstance.hotkey.add('KeyC', () => {
        if (!allSubs.length && !uploadedSubUrlRef.current) {
          artInstance.notice.show = 'No subtitles available';
          return;
        }
        const nextShow = !artInstance.subtitle.show;
        artInstance.subtitle.show = nextShow;
        if (nextShow && lastActiveSubLabelRef.current) {
          setPref(PREF_KEYS.SUB_LANG, lastActiveSubLabelRef.current);
          artInstance.notice.show = `Subtitles: ${lastActiveSubLabelRef.current}`;
        } else {
          setPref(PREF_KEYS.SUB_LANG, nextShow ? '' : 'off');
          artInstance.notice.show = nextShow ? 'Subtitles on' : 'Subtitles off';
        }
      });

      // Persist volume & mute state
      artInstance.on('video:volumechange', () => {
        setPref(PREF_KEYS.VOLUME, artInstance.volume);
        setPref(PREF_KEYS.MUTED, artInstance.muted);
      });

      // On metadata ready: render OP/ED range bands & check saved resume position once
      artInstance.on('video:loadedmetadata', () => {
        renderSkipBarSegments(artInstance.duration);

        if (hasCheckedResumeRef.current) return;
        hasCheckedResumeRef.current = true;

        const savedPos = watchStorage.getPlaybackPosition(malId, currentEpisode);
        if (savedPos > 10 && artInstance.duration > 0 && savedPos < artInstance.duration - 15) {
          setResumeTime(savedPos);
          if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
          resumeTimerRef.current = setTimeout(() => {
            setResumeTime(0);
          }, 12000);
        }
      });

      // Timeupdate listener for intro/outro skip, resume saving, & progress tracking
      // (Avoid React setState on every tick to prevent unnecessary re-renders)
      artInstance.on('video:timeupdate', () => {
        const cur = artInstance.currentTime;
        const dur = artInstance.duration;
        renderSkipBarSegments(dur);

        // Save playback position roughly every 3 seconds
        if (Math.abs(cur - lastSavedPosRef.current) >= 3) {
          lastSavedPosRef.current = cur;
          watchStorage.savePlaybackPosition(malId, currentEpisode, cur, dur);
        }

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

        // Emit progress (Watch.jsx marks episode as watched at >= 85% without advancing)
        onProgressRef.current?.(cur, dur);

        // Clear saved resume position once essentially finished (>= 90%)
        if (dur > 0 && cur / dur >= 0.9) {
          watchStorage.clearPlaybackPosition(malId, currentEpisode);
        }
      });

      // Video Ended Listener (only trigger auto-next once episode genuinely finishes)
      artInstance.on('video:ended', () => {
        watchStorage.clearPlaybackPosition(malId, currentEpisode);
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
      if (failoverTimerRef.current) {
        clearTimeout(failoverTimerRef.current);
        failoverTimerRef.current = null;
      }
      if (resumeTimerRef.current) {
        clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
      if (uploadedSubUrlRef.current) {
        URL.revokeObjectURL(uploadedSubUrlRef.current);
        uploadedSubUrlRef.current = null;
      }
      const activeHls = hlsInstance || artInstance?.hls;
      if (activeHls) {
        activeHls.destroy();
        hlsInstance = null;
      }
      if (artInstance) {
        artInstance.hls = null;
        artInstance.destroy(true);
        artRef.current = null;
      }
    };
  }, [streamInfo, malId, currentEpisode]);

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

    artRef.current.option.subtitle.escape = false;
    artRef.current.subtitle.switch(blobUrl, {
      name: file.name,
      type,
      escape: false,
      onVttLoad: sanitizeVtt,
    });
    artRef.current.subtitle.show = true;
    lastActiveSubLabelRef.current = file.name;
    const subSetting = artRef.current.setting?.find('subtitles');
    if (subSetting) {
      artRef.current.setting.update({
        ...subSetting,
        tooltip: file.name,
      });
    }
    artRef.current.subtitle.style(buildSubtitleStyle(getSavedSubPrefs()));
    artRef.current.notice.show = `Loaded subtitle: ${file.name}`;
    e.target.value = '';
  };

  // Handle Resume Position Click
  const handleResumePlayback = () => {
    if (!artRef.current || resumeTime <= 0) return;
    artRef.current.currentTime = resumeTime;
    artRef.current.notice.show = `Resumed at ${formatTime(resumeTime)}`;
    setResumeTime(0);
    if (resumeTimerRef.current) {
      clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  };

  const handleDismissResume = () => {
    setResumeTime(0);
    if (resumeTimerRef.current) {
      clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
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
    if (failoverTimerRef.current) {
      clearTimeout(failoverTimerRef.current);
      failoverTimerRef.current = null;
    }
    setHasError(false);
    setLoading(true);
    setRetryCount((prev) => prev + 1);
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
          <div className="flex flex-wrap items-center justify-center gap-3">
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

      {/* Floating Resume Playback Prompt */}
      {resumeTime > 0 && !loading && !hasError && (
        <div className="absolute bottom-16 left-5 z-20 flex items-center gap-2 px-3 py-2 bg-black/80 text-white text-xs rounded-lg shadow-lg backdrop-blur-md border border-white/15">
          <span className="text-gray-200">
            Resume from <strong className="text-purple-300">{formatTime(resumeTime)}</strong>?
          </span>
          <button
            onClick={handleResumePlayback}
            className="flex items-center gap-1 px-2.5 py-1 bg-purple-600 hover:bg-purple-500 text-white font-bold rounded transition-colors"
          >
            <PlayIcon className="w-3 h-3" />
            <span>Resume</span>
          </button>
          <button
            onClick={handleDismissResume}
            className="p-1 text-gray-400 hover:text-white transition-colors"
            title="Dismiss"
            aria-label="Dismiss resume prompt"
          >
            <XMarkIcon className="w-3.5 h-3.5" />
          </button>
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
