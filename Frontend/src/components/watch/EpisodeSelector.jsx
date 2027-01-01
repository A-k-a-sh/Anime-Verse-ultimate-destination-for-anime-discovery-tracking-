import { useState, useEffect, useRef, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import {
  MagnifyingGlassIcon,
  PlayIcon,
  CheckIcon,
  Squares2X2Icon,
  ListBulletIcon,
} from '@heroicons/react/24/solid';
import { watchStorage } from '../../utils/watchStorage';

const EPISODES_PER_TAB = 50;

const getRangeStorageKey = (malId) => `episode_selector_range_${malId}`;

const readSavedRangeState = (malId) => {
  if (malId == null || malId === '') return null;
  try {
    const raw = sessionStorage.getItem(getRangeStorageKey(malId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.selectedRangeIndex === 'number' &&
      Number.isInteger(parsed.selectedRangeIndex) &&
      parsed.selectedRangeIndex >= 0
    ) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
};

const writeSavedRangeState = (malId, selectedRangeIndex, currentEpisode) => {
  if (malId == null || malId === '') return;
  try {
    sessionStorage.setItem(
      getRangeStorageKey(malId),
      JSON.stringify({ selectedRangeIndex, currentEpisode })
    );
  } catch {
    // ignore storage errors
  }
};

const EpisodeSelector = ({
  malId,
  totalEpisodes = 1,
  currentEpisode = 1,
  watchedEpisodes = [],
  episodeList = [],
  onSelectEpisode,
  isMovie = false,
}) => {
  const { id: routeMalId } = useParams();
  const effectiveMalId = malId ?? routeMalId;
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState(() => watchStorage.getEpisodeViewMode());
  const activeEpisodeRef = useRef(null);
  const prevEpisodeRef = useRef(currentEpisode);
  const prevMalIdRef = useRef(effectiveMalId);

  const count = Math.max(1, totalEpisodes || episodeList.length || 1);

  const episodeTitleMap = useMemo(() => {
    const map = new Map();
    if (Array.isArray(episodeList)) {
      episodeList.forEach((ep) => {
        const epNum = ep.episode || ep.mal_id;
        if (epNum) {
          map.set(Number(epNum), ep.title || ep.fullTitle || `Episode ${epNum}`);
        }
      });
    }
    return map;
  }, [episodeList]);

  const initialTabIndex = Math.floor((Math.max(1, currentEpisode) - 1) / EPISODES_PER_TAB);
  const [selectedRangeIndex, setSelectedRangeIndex] = useState(() => {
    const saved = readSavedRangeState(effectiveMalId);
    if (saved && saved.currentEpisode === currentEpisode) {
      return saved.selectedRangeIndex;
    }
    return initialTabIndex;
  });

  useEffect(() => {
    const maxTabIndex = Math.max(0, Math.ceil(count / EPISODES_PER_TAB) - 1);
    const computedTabIndex = Math.min(
      Math.floor((Math.max(1, currentEpisode) - 1) / EPISODES_PER_TAB),
      maxTabIndex
    );

    if (prevMalIdRef.current !== effectiveMalId) {
      prevMalIdRef.current = effectiveMalId;
      prevEpisodeRef.current = currentEpisode;
      const saved = readSavedRangeState(effectiveMalId);
      if (saved && saved.currentEpisode === currentEpisode) {
        setSelectedRangeIndex(
          count > EPISODES_PER_TAB
            ? Math.min(saved.selectedRangeIndex, maxTabIndex)
            : saved.selectedRangeIndex
        );
      } else {
        setSelectedRangeIndex(computedTabIndex);
      }
      return;
    }

    if (prevEpisodeRef.current !== currentEpisode) {
      prevEpisodeRef.current = currentEpisode;
      setSelectedRangeIndex(computedTabIndex);
      writeSavedRangeState(effectiveMalId, computedTabIndex, currentEpisode);
      return;
    }

    if (count > EPISODES_PER_TAB) {
      setSelectedRangeIndex((prev) => Math.min(Math.max(0, prev), maxTabIndex));
    }
  }, [effectiveMalId, currentEpisode, count]);

  const handleSelectRange = (index) => {
    setSelectedRangeIndex(index);
    writeSavedRangeState(effectiveMalId, index, currentEpisode);
  };

  const rangeTabs = useMemo(() => {
    const tabs = [];
    const totalTabs = Math.ceil(count / EPISODES_PER_TAB);
    for (let i = 0; i < totalTabs; i++) {
      const start = i * EPISODES_PER_TAB + 1;
      const end = Math.min((i + 1) * EPISODES_PER_TAB, count);
      tabs.push({ index: i, start, end, label: `${start}–${end}` });
    }
    return tabs;
  }, [count]);

  const clampedRangeIndex = Math.min(
    Math.max(0, selectedRangeIndex),
    Math.max(0, rangeTabs.length - 1)
  );

  useEffect(() => {
    if (activeEpisodeRef.current) {
      activeEpisodeRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'nearest',
      });
    }
  }, [currentEpisode, clampedRangeIndex, viewMode]);

  const watchedSet = useMemo(
    () => new Set((watchedEpisodes || []).map(Number)),
    [watchedEpisodes]
  );

  const currentTab = rangeTabs[clampedRangeIndex] || rangeTabs[0];

  const visibleEpisodes = useMemo(() => {
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const list = [];
      for (let i = 1; i <= count; i++) {
        const title = (episodeTitleMap.get(i) || '').toLowerCase();
        if (String(i).includes(q) || title.includes(q)) {
          list.push(i);
        }
      }
      return list;
    }

    if (!currentTab) return [];
    const list = [];
    for (let i = currentTab.start; i <= currentTab.end; i++) {
      list.push(i);
    }
    return list;
  }, [count, currentTab, searchQuery, episodeTitleMap]);

  const handleToggleViewMode = (mode) => {
    setViewMode(mode);
    watchStorage.setEpisodeViewMode(mode);
  };

  return (
    <div className="flex flex-col max-h-[600px] w-full lg:border-l lg:border-white/[0.07] lg:pl-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-white/[0.07]">
        <div className="flex items-baseline gap-2">
          <h3 className="font-medium text-[#f4f4f5] text-sm">Episodes</h3>
          <span className="text-xs font-mono text-[#8c8c96] tabular-nums">
            {isMovie ? 'Movie' : count}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {!isMovie && (
            <div className="flex items-center bg-[#19191d] p-0.5 rounded-lg">
              <button
                type="button"
                onClick={() => handleToggleViewMode('grid')}
                className={`p-1 rounded transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-[#2a2a32] text-[#f4f4f5]'
                    : 'text-[#8c8c96] hover:text-[#f4f4f5]'
                }`}
                title="Grid View"
                aria-label="Grid view"
              >
                <Squares2X2Icon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleToggleViewMode('list')}
                className={`p-1 rounded transition-colors ${
                  viewMode === 'list'
                    ? 'bg-[#2a2a32] text-[#f4f4f5]'
                    : 'text-[#8c8c96] hover:text-[#f4f4f5]'
                }`}
                title="List View"
                aria-label="List view"
              >
                <ListBulletIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {!isMovie && count > 12 && (
            <div className="relative w-28 sm:w-32">
              <MagnifyingGlassIcon className="w-3.5 h-3.5 text-[#8c8c96] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Filter"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-7 pl-7 pr-2 text-xs bg-[#19191d] text-[#f4f4f5] rounded-lg focus:outline-none focus:ring-1 focus:ring-white/20 placeholder-[#8c8c96]"
              />
            </div>
          )}
        </div>
      </div>

      {/* Range Tabs */}
      {!isMovie && rangeTabs.length > 1 && !searchQuery && (
        <div className="flex gap-1.5 overflow-x-auto pb-2 mb-3 scrollbar-thin shrink-0">
          {rangeTabs.map((tab) => (
            <button
              key={tab.index}
              type="button"
              onClick={() => handleSelectRange(tab.index)}
              className={`px-2.5 py-1 text-xs rounded-md font-mono tabular-nums whitespace-nowrap transition-colors ${
                clampedRangeIndex === tab.index
                  ? 'bg-[#f4f4f5] text-[#0d0d0f] font-medium'
                  : 'bg-[#19191d] text-[#8c8c96] hover:text-[#f4f4f5]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Episode List / Grid */}
      <div className="overflow-y-auto pr-1 scrollbar-thin">
        {isMovie ? (
          <button
            type="button"
            onClick={() => onSelectEpisode(1)}
            className="w-full py-3.5 px-4 rounded-lg bg-[#f4f4f5] text-[#0d0d0f] font-semibold text-sm flex items-center justify-center gap-2"
          >
            <PlayIcon className="w-4 h-4" />
            <span>Play full movie</span>
          </button>
        ) : viewMode === 'list' ? (
          <div className="divide-y divide-white/[0.06]">
            {visibleEpisodes.map((epNum) => {
              const isCurrent = epNum === currentEpisode;
              const isWatched = watchedSet.has(epNum);
              const epTitle = episodeTitleMap.get(epNum) || `Episode ${epNum}`;

              return (
                <button
                  key={epNum}
                  type="button"
                  ref={isCurrent ? activeEpisodeRef : null}
                  onClick={() => onSelectEpisode(epNum)}
                  className={`w-full flex items-center justify-between py-2.5 px-2.5 rounded-lg text-xs transition-colors text-left ${
                    isCurrent
                      ? 'bg-[#1f1f24] text-[#f4f4f5]'
                      : isWatched
                      ? 'text-[#8c8c96] hover:text-[#d4d4d9] hover:bg-white/[0.03]'
                      : 'text-[#d4d4d9] hover:text-[#f4f4f5] hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 pr-2">
                    <span
                      className={`w-6 text-right font-mono tabular-nums shrink-0 ${
                        isCurrent ? 'text-[#ff6b6b] font-medium' : 'text-[#8c8c96]'
                      }`}
                    >
                      {epNum}
                    </span>
                    <span className={`truncate ${isCurrent ? 'font-medium' : ''}`}>
                      {epTitle}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isCurrent && <PlayIcon className="w-3 h-3 text-[#ff6b6b]" />}
                    {isWatched && !isCurrent && (
                      <CheckIcon className="w-3.5 h-3.5 text-[#4cc38a]" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-5 gap-1.5">
            {visibleEpisodes.map((epNum) => {
              const isCurrent = epNum === currentEpisode;
              const isWatched = watchedSet.has(epNum);
              const epTitle = episodeTitleMap.get(epNum) || `Episode ${epNum}`;

              return (
                <button
                  key={epNum}
                  type="button"
                  ref={isCurrent ? activeEpisodeRef : null}
                  onClick={() => onSelectEpisode(epNum)}
                  title={`Ep ${epNum}: ${epTitle}${isWatched ? ' (Watched)' : ''}`}
                  className={`relative h-10 rounded-lg text-xs font-mono tabular-nums flex items-center justify-center transition-colors ${
                    isCurrent
                      ? 'bg-[#f4f4f5] text-[#0d0d0f] font-semibold'
                      : isWatched
                      ? 'bg-[#141417] text-[#6e6e77] hover:text-[#d4d4d9] hover:bg-[#1f1f24]'
                      : 'bg-[#19191d] text-[#d4d4d9] hover:text-[#f4f4f5] hover:bg-[#24242a]'
                  }`}
                >
                  {isWatched && !isCurrent && (
                    <span
                      className="absolute top-1.5 right-1.5 w-1 h-1 rounded-full bg-[#4cc38a]/70"
                      aria-hidden="true"
                    />
                  )}
                  <span>{epNum}</span>
                </button>
              );
            })}
          </div>
        )}

        {visibleEpisodes.length === 0 && (
          <div className="text-center py-8 text-[#8c8c96] text-xs">
            No episode matching &ldquo;{searchQuery}&rdquo;
          </div>
        )}
      </div>
    </div>
  );
};

export default EpisodeSelector;
