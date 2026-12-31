import { useState, useMemo, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  MagnifyingGlassIcon,
  ArrowsUpDownIcon,
  BookOpenIcon,
  CheckCircleIcon
} from '@heroicons/react/24/solid';
import { readStorage } from '../utils/readStorage';

const CHAPTERS_PER_TAB = 50;

const getStorageKey = (mangaId) => `manga_chapter_selector_${mangaId}`;

const readSavedState = (mangaId) => {
  if (mangaId == null || mangaId === '') return null;
  try {
    const raw = sessionStorage.getItem(getStorageKey(mangaId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed;
  } catch {
    // ignore storage errors
  }
  return null;
};

const writeSavedState = (mangaId, state) => {
  if (mangaId == null || mangaId === '') return;
  try {
    sessionStorage.setItem(getStorageKey(mangaId), JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
};

const MangaChapterSelector = ({
  mangaId,
  mangaTitle = '',
  mangaImage = '',
  chapters = [],
  resumeChapter = '1',
  loading = false,
  headerActions = null,
}) => {
  const initialSavedRef = useRef(null);
  if (initialSavedRef.current === null) {
    initialSavedRef.current = { loaded: true, data: readSavedState(mangaId) };
  }
  const initialSaved = initialSavedRef.current.data;
  const hasValidInitialTab =
    typeof initialSaved?.selectedTabIndex === 'number' &&
    Number.isInteger(initialSaved.selectedTabIndex) &&
    initialSaved.selectedTabIndex >= 0;

  const [searchQuery, setSearchQuery] = useState('');
  const [isAscending, setIsAscending] = useState(() =>
    typeof initialSaved?.isAscending === 'boolean' ? initialSaved.isAscending : true
  );
  const activeChapterRef = useRef(null);
  const hasSavedTabRef = useRef(hasValidInitialTab);
  const prevMangaIdRef = useRef(mangaId);

  const totalCount = chapters.length;

  // Find index of current / resume chapter in chapters list
  const currentChapterIndex = useMemo(() => {
    return chapters.findIndex(
      (ch) => String(ch.chapter).trim() === String(resumeChapter).trim()
    );
  }, [chapters, resumeChapter]);

  // Compute Range Tabs (e.g. 1-50, 51-100, 101-150...)
  const rangeTabs = useMemo(() => {
    if (totalCount === 0) return [];
    const tabs = [];
    const numTabs = Math.ceil(totalCount / CHAPTERS_PER_TAB);
    for (let i = 0; i < numTabs; i++) {
      const start = i * CHAPTERS_PER_TAB + 1;
      const end = Math.min((i + 1) * CHAPTERS_PER_TAB, totalCount);
      tabs.push({
        index: i,
        start,
        end,
        label: `${start} - ${end}`,
      });
    }
    return tabs;
  }, [totalCount]);

  // Auto-select tab index containing the resume/current chapter
  const defaultTabIndex = useMemo(() => {
    if (currentChapterIndex >= 0) {
      return Math.floor(currentChapterIndex / CHAPTERS_PER_TAB);
    }
    return 0;
  }, [currentChapterIndex]);

  const [selectedTabIndex, setSelectedTabIndex] = useState(() =>
    hasValidInitialTab ? initialSaved.selectedTabIndex : defaultTabIndex
  );

  // Restore saved state when mangaId changes, and avoid clobbering a restored tab when rangeTabs loads
  useEffect(() => {
    const mangaChanged = prevMangaIdRef.current !== mangaId;
    if (mangaChanged) {
      prevMangaIdRef.current = mangaId;
      const saved = readSavedState(mangaId);
      const hasValidSavedTab =
        typeof saved?.selectedTabIndex === 'number' &&
        Number.isInteger(saved.selectedTabIndex) &&
        saved.selectedTabIndex >= 0;
      hasSavedTabRef.current = hasValidSavedTab;
      setIsAscending(typeof saved?.isAscending === 'boolean' ? saved.isAscending : true);

      if (hasValidSavedTab) {
        const clamped = rangeTabs.length > 0
          ? Math.min(Math.max(0, saved.selectedTabIndex), rangeTabs.length - 1)
          : saved.selectedTabIndex;
        setSelectedTabIndex(clamped);
      } else {
        setSelectedTabIndex(
          rangeTabs.length > 0
            ? Math.min(Math.max(0, defaultTabIndex), rangeTabs.length - 1)
            : 0
        );
      }
      return;
    }

    if (rangeTabs.length === 0) return;

    if (hasSavedTabRef.current) {
      setSelectedTabIndex((prev) =>
        Math.min(Math.max(0, prev), rangeTabs.length - 1)
      );
    } else if (defaultTabIndex >= 0 && defaultTabIndex < rangeTabs.length) {
      setSelectedTabIndex(defaultTabIndex);
    }
  }, [mangaId, defaultTabIndex, rangeTabs.length]);

  const effectiveSelectedTabIndex =
    rangeTabs.length > 0
      ? Math.min(Math.max(0, selectedTabIndex), rangeTabs.length - 1)
      : 0;

  const handleSelectTab = (index) => {
    hasSavedTabRef.current = true;
    setSelectedTabIndex(index);
    writeSavedState(mangaId, { selectedTabIndex: index, isAscending });
  };

  const handleToggleSort = () => {
    const next = !isAscending;
    setIsAscending(next);
    writeSavedState(mangaId, {
      selectedTabIndex: hasSavedTabRef.current ? selectedTabIndex : effectiveSelectedTabIndex,
      isAscending: next,
    });
  };

  // Filter and slice chapters based on search query or active range tab
  const visibleChapters = useMemo(() => {
    if (totalCount === 0) return [];

    let list = [];
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = chapters.filter((ch) => {
        const matchNum = String(ch.chapter).toLowerCase().includes(q);
        const matchTitle = (ch.title || '').toLowerCase().includes(q);
        return matchNum || matchTitle;
      });
    } else {
      const activeTab = rangeTabs[effectiveSelectedTabIndex] || rangeTabs[0];
      if (activeTab) {
        list = chapters.slice(activeTab.start - 1, activeTab.end);
      } else {
        list = chapters;
      }
    }

    if (!isAscending) {
      return [...list].reverse();
    }
    return list;
  }, [chapters, totalCount, searchQuery, rangeTabs, effectiveSelectedTabIndex, isAscending]);

  // Scroll active chapter into view within the container
  useEffect(() => {
    if (activeChapterRef.current) {
      activeChapterRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [effectiveSelectedTabIndex, resumeChapter]);

  const handleChapterClick = (chNum) => {
    readStorage.setLastReadChapter(mangaId, chNum);
    readStorage.recordHistory({
      malId: mangaId,
      title: mangaTitle,
      imageUrl: mangaImage,
      chapter: chNum,
      totalChapters: totalCount,
    });
  };

  return (
    <div className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl p-5 sm:p-6 border border-white/[0.11] shadow-[0_8px_32px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)]">
      {/* 1. Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-white/[0.10]">
        <div className="flex items-center gap-2.5">
          <span className="p-1.5 rounded-lg bg-purple-500/20 text-purple-400">
            <BookOpenIcon className="w-5 h-5" />
          </span>
          <h2 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-white">Chapters</h2>
          {totalCount > 0 && (
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white/[0.05] text-gray-300 border border-white/[0.10] font-semibold">
              {totalCount} Available
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {headerActions}
          {/* Ascending / Descending Toggle */}
          {totalCount > 1 && (
            <button
              type="button"
              onClick={handleToggleSort}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/10 text-gray-300 hover:text-white border border-white/[0.10] text-xs font-semibold transition-all active:scale-95"
              title={`Switch to ${isAscending ? 'Latest First' : 'Oldest First'}`}
            >
              <ArrowsUpDownIcon className="w-3.5 h-3.5 text-purple-400" />
              <span>{isAscending ? '1 → Latest' : 'Latest → 1'}</span>
            </button>
          )}

          {/* Direct Reader Link */}
          <Link
            to={`/read/${mangaId}/${resumeChapter}`}
            onClick={() => handleChapterClick(resumeChapter)}
            className="text-xs text-purple-300 hover:text-white font-semibold flex items-center gap-1 px-3 py-1.5 rounded-xl bg-purple-500/15 border border-purple-500/30 hover:bg-purple-600/80 transition-all"
          >
            <span>Open Reader</span>
            <span>→</span>
          </Link>
        </div>
      </div>

      {/* 2. Search & Range Pagination Tabs */}
      {totalCount > 0 && (
        <div className="space-y-3 mb-4">
          {/* Quick Chapter Search Input */}
          <div className="relative">
            <MagnifyingGlassIcon className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search chapter number or title (e.g. 102, Special)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white/[0.05] border border-white/[0.10] rounded-xl pl-9 pr-8 py-2 text-xs sm:text-sm text-gray-200 placeholder-gray-400 focus:outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-500/30 transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white text-xs p-1"
              >
                ✕
              </button>
            )}
          </div>

          {/* 50-Chapter Range Tabs (Shown when there's more than 50 chapters and no active search) */}
          {!searchQuery.trim() && rangeTabs.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
              {rangeTabs.map((tab) => {
                const isSelected = tab.index === effectiveSelectedTabIndex;
                return (
                  <button
                    key={tab.index}
                    onClick={() => handleSelectTab(tab.index)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all border ${
                      isSelected
                        ? 'bg-purple-600 text-white border-purple-500 shadow-glow-purple-sm'
                        : 'bg-white/[0.05] hover:bg-white/[0.10] text-gray-400 hover:text-white border-white/[0.10]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3. Chapters Grid */}
      {loading ? (
        <div className="py-12 flex flex-col items-center justify-center text-gray-400 text-xs sm:text-sm gap-3">
          <div className="w-7 h-7 border-2 border-purple-500/30 border-t-purple-500 rounded-full animate-spin" />
          <span>Loading manga chapters...</span>
        </div>
      ) : totalCount === 0 ? (
        <div className="py-8 text-center text-gray-400 text-xs sm:text-sm">
          <p className="mb-3">No manga chapters found.</p>
          <Link
            to={`/read/${mangaId}/1`}
            onClick={() => handleChapterClick('1')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-500/15 hover:bg-purple-600/80 text-purple-300 hover:text-white border border-purple-500/30 text-xs font-semibold transition-all"
          >
            <BookOpenIcon className="w-4 h-4" />
            <span>Start Reading Chapter 1</span>
          </Link>
        </div>
      ) : visibleChapters.length === 0 ? (
        <div className="py-8 text-center text-gray-400 text-xs">
          No chapters matching "{searchQuery}".
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 max-h-96 overflow-y-auto scrollbar-thin p-1">
          {visibleChapters.map((ch) => {
            const isRead = readStorage.isChapterRead(mangaId, ch.chapter);
            const isCurrent = String(ch.chapter).trim() === String(resumeChapter).trim();

            return (
              <Link
                key={ch.id || ch.chapter}
                ref={isCurrent ? activeChapterRef : null}
                to={`/read/${mangaId}/${ch.chapter}`}
                onClick={() => handleChapterClick(ch.chapter)}
                className={`p-2.5 rounded-xl border text-left flex items-center justify-between transition-all group ${
                  isCurrent
                    ? 'bg-purple-500/20 border-purple-500 text-white shadow-glow-purple-sm'
                    : 'bg-[#121524]/60 hover:bg-white/[0.08] border-white/[0.10] hover:border-purple-500/45 text-gray-300 hover:text-white'
                }`}
                title={ch.title || `Chapter ${ch.chapter}`}
              >
                <div className="truncate min-w-0 pr-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold">Ch {ch.chapter}</span>
                    {ch.volume && (
                      <span className="text-[10px] text-gray-500 uppercase">
                        v{ch.volume}
                      </span>
                    )}
                  </div>
                  {ch.title && ch.title !== `Chapter ${ch.chapter}` && (
                    <p className="text-[11px] text-gray-400 truncate mt-0.5 group-hover:text-gray-300">
                      {ch.title}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1 flex-shrink-0">
                  {isRead && (
                    <CheckCircleIcon
                      className="w-4 h-4 text-emerald-400"
                      title="Completed"
                    />
                  )}
                  {isCurrent && (
                    <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-ping" />
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MangaChapterSelector;
