import { useState, useMemo, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  MagnifyingGlassIcon,
  ArrowsUpDownIcon,
  BookOpenIcon,
  CheckCircleIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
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

  const currentChapterIndex = useMemo(() => {
    return chapters.findIndex(
      (ch) => String(ch.chapter).trim() === String(resumeChapter).trim()
    );
  }, [chapters, resumeChapter]);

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
        label: `${start}–${end}`,
      });
    }
    return tabs;
  }, [totalCount]);

  const defaultTabIndex = useMemo(() => {
    if (currentChapterIndex >= 0) {
      return Math.floor(currentChapterIndex / CHAPTERS_PER_TAB);
    }
    return 0;
  }, [currentChapterIndex]);

  const [selectedTabIndex, setSelectedTabIndex] = useState(() =>
    hasValidInitialTab ? initialSaved.selectedTabIndex : defaultTabIndex
  );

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
    <section>
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="flex items-baseline gap-2.5">
          <h2 className="text-lg font-display font-medium text-[#f4f4f5]">Chapters</h2>
          {totalCount > 0 && (
            <span className="text-xs font-mono text-[#8c8c96] tabular-nums">
              {totalCount}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {headerActions}
          {totalCount > 1 && (
            <button
              type="button"
              onClick={handleToggleSort}
              title={`Switch to ${isAscending ? 'Latest first' : 'Oldest first'}`}
              className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#19191d] hover:bg-[#24242a] text-[#b4b4bc] hover:text-[#f4f4f5] text-xs font-medium transition-colors"
            >
              <ArrowsUpDownIcon className="w-3.5 h-3.5" />
              <span>{isAscending ? '1 to latest' : 'Latest to 1'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Search & Range Tabs */}
      {totalCount > 0 && (
        <div className="space-y-3 mb-4">
          <div className="relative max-w-sm">
            <MagnifyingGlassIcon className="w-4 h-4 text-[#8c8c96] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Filter chapter number or title"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 bg-[#19191d] rounded-lg pl-9 pr-8 text-xs sm:text-sm text-[#f4f4f5] placeholder-[#8c8c96] focus:outline-none focus:ring-1 focus:ring-white/25 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear filter"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8c8c96] hover:text-[#f4f4f5] p-0.5"
              >
                <XMarkIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {!searchQuery.trim() && rangeTabs.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
              {rangeTabs.map((tab) => {
                const isSelected = tab.index === effectiveSelectedTabIndex;
                return (
                  <button
                    key={tab.index}
                    type="button"
                    onClick={() => handleSelectTab(tab.index)}
                    className={`px-2.5 py-1 rounded-md text-xs font-mono tabular-nums whitespace-nowrap transition-colors ${
                      isSelected
                        ? 'bg-[#f4f4f5] text-[#0d0d0f] font-medium'
                        : 'bg-[#19191d] hover:bg-[#24242a] text-[#8c8c96] hover:text-[#f4f4f5]'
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

      {/* Chapters List / Grid */}
      {loading ? (
        <div className="py-10 flex flex-col items-center justify-center text-[#8c8c96] text-xs sm:text-sm gap-2.5">
          <div className="w-6 h-6 border-2 border-white/15 border-t-[#f4f4f5] rounded-full animate-spin" />
          <span>Loading chapters</span>
        </div>
      ) : totalCount === 0 ? (
        <div className="py-6 text-[#8c8c96] text-sm">
          <p className="mb-3">No chapters found yet.</p>
          <Link
            to={`/read/${mangaId}/1`}
            onClick={() => handleChapterClick('1')}
            className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] text-xs font-semibold transition-colors"
          >
            <BookOpenIcon className="w-4 h-4" />
            <span>Start reading chapter 1</span>
          </Link>
        </div>
      ) : visibleChapters.length === 0 ? (
        <div className="py-8 text-[#8c8c96] text-xs">
          No chapters matching &ldquo;{searchQuery}&rdquo;.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 max-h-96 overflow-y-auto scrollbar-thin pr-1">
          {visibleChapters.map((ch) => {
            const isRead = readStorage.isChapterRead(mangaId, ch.chapter);
            const isCurrent = String(ch.chapter).trim() === String(resumeChapter).trim();

            return (
              <Link
                key={ch.id || ch.chapter}
                ref={isCurrent ? activeChapterRef : null}
                to={`/read/${mangaId}/${ch.chapter}`}
                onClick={() => handleChapterClick(ch.chapter)}
                title={ch.title || `Chapter ${ch.chapter}`}
                className={`py-2.5 px-2 border-b border-white/[0.06] flex items-center justify-between gap-2 transition-colors rounded-sm ${
                  isCurrent
                    ? 'bg-[#19191d] text-[#f4f4f5]'
                    : 'hover:bg-white/[0.03] text-[#d4d4d9] hover:text-[#f4f4f5]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2">
                    <span
                      className={`text-xs font-mono tabular-nums font-medium ${
                        isCurrent ? 'text-[#a78bfa]' : 'text-[#f4f4f5]'
                      }`}
                    >
                      Ch {ch.chapter}
                    </span>
                    {ch.volume && (
                      <span className="text-[11px] font-mono text-[#8c8c96] tabular-nums">
                        Vol {ch.volume}
                      </span>
                    )}
                  </div>
                  {ch.title && ch.title !== `Chapter ${ch.chapter}` && (
                    <p className="text-xs text-[#8c8c96] truncate mt-0.5">
                      {ch.title}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {isRead && (
                    <CheckCircleIcon
                      className="w-4 h-4 text-[#4cc38a]"
                      title="Read"
                    />
                  )}
                  {isCurrent && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#a78bfa]" />
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
};

export default MangaChapterSelector;
