import { useState, useEffect, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { animeService } from '../services/animeService';
import { mangaService } from '../services/mangaService';
import AnimeGrid from '../components/AnimeGrid';
import Loader from '../components/Loader';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import {
  MagnifyingGlassIcon,
  XMarkIcon,
  AdjustmentsHorizontalIcon,
  ArrowRightIcon,
} from '@heroicons/react/24/outline';
import { POPULAR_GENRES } from '../constants/genres';

const RECENT_SEARCHES_KEY = 'animeverse_recent_searches';
const VALID_TABS = new Set(['anime', 'manga']);
const VALID_SORTS = new Set(['relevance', 'popularity', 'score', 'start_date', 'title']);
const VALID_ANIME_FORMATS = new Set(['tv', 'movie', 'ova', 'special']);
const VALID_MANGA_FORMATS = new Set(['manga', 'novel', 'manhwa']);
const VALID_STATUSES = new Set(['airing', 'complete']);

const TRENDING_SEARCHES = [
  'Solo Leveling',
  'Jujutsu Kaisen',
  'Demon Slayer',
  'Frieren',
  'Chainsaw Man',
  'One Piece',
  'Bleach',
  'Attack on Titan',
  'DanDaDan',
  'Blue Lock',
];

const getStoredRecentSearches = () => {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const storeRecentSearch = (term) => {
  if (!term || !term.trim()) return;
  const clean = term.trim();
  try {
    const existing = getStoredRecentSearches().filter(
      (t) => t.toLowerCase() !== clean.toLowerCase()
    );
    const updated = [clean, ...existing].slice(0, 8);
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
  } catch (err) {
    console.warn('Could not save recent search:', err);
  }
};

const Search = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get('q') || '';

  useDocumentTitle(query ? `Search results for "${query}"` : 'Search & Discovery Hub');

  const [searchInput, setSearchInput] = useState(query);
  const [recentSearches, setRecentSearches] = useState(getStoredRecentSearches());

  const rawTab = searchParams.get('tab');
  const activeTab = VALID_TABS.has(rawTab) ? rawTab : 'anime';
  const [initialLoading, setInitialLoading] = useState(false);

  const [showFilterBar, setShowFilterBar] = useState(false);
  const rawSort = searchParams.get('sort');
  const sortBy = VALID_SORTS.has(rawSort) ? rawSort : 'relevance';
  const rawFormat = searchParams.get('format') || '';
  const animeFormatFilter =
    activeTab === 'anime' && VALID_ANIME_FORMATS.has(rawFormat) ? rawFormat : '';
  const mangaFormatFilter =
    activeTab === 'manga' && VALID_MANGA_FORMATS.has(rawFormat) ? rawFormat : '';
  const rawStatus = searchParams.get('status') || '';
  const statusFilter = VALID_STATUSES.has(rawStatus) ? rawStatus : '';

  const updateSearchParams = (updates, { replace = true } = {}) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        Object.entries(updates).forEach(([key, value]) => {
          if (value === undefined || value === null || value === '') {
            next.delete(key);
          } else {
            next.set(key, value);
          }
        });
        return next;
      },
      { replace }
    );
  };

  const handleTabChange = (tab) => {
    if (!VALID_TABS.has(tab)) return;
    const validFormats = tab === 'anime' ? VALID_ANIME_FORMATS : VALID_MANGA_FORMATS;
    const nextFormat = validFormats.has(rawFormat) ? rawFormat : '';
    updateSearchParams({
      tab: tab === 'anime' ? '' : tab,
      format: nextFormat,
    });
  };

  const handleSortChange = (val) => {
    const clean = VALID_SORTS.has(val) ? val : 'relevance';
    updateSearchParams({ sort: clean === 'relevance' ? '' : clean });
  };

  const formatFilter = activeTab === 'anime' ? animeFormatFilter : mangaFormatFilter;
  const setFormatFilter = (val) => {
    const validFormats = activeTab === 'anime' ? VALID_ANIME_FORMATS : VALID_MANGA_FORMATS;
    updateSearchParams({ format: validFormats.has(val) ? val : '' });
  };

  const handleStatusChange = (val) => {
    updateSearchParams({ status: VALID_STATUSES.has(val) ? val : '' });
  };

  const searchRequestIdRef = useRef(0);

  const [animeResults, setAnimeResults] = useState([]);
  const [animePage, setAnimePage] = useState(1);
  const [animeHasNextPage, setAnimeHasNextPage] = useState(false);
  const [loadingAnimeMore, setLoadingAnimeMore] = useState(false);

  const [mangaResults, setMangaResults] = useState([]);
  const [mangaPage, setMangaPage] = useState(1);
  const [mangaHasNextPage, setMangaHasNextPage] = useState(false);
  const [loadingMangaMore, setLoadingMangaMore] = useState(false);

  useEffect(() => {
    setSearchInput(query);
    if (query) {
      storeRecentSearch(query);
      setRecentSearches(getStoredRecentSearches());
    }
  }, [query]);

  useEffect(() => {
    if (!query) {
      setAnimeResults([]);
      setMangaResults([]);
      return;
    }

    const requestId = ++searchRequestIdRef.current;

    const fetchSearchResults = async () => {
      try {
        setInitialLoading(true);
        setAnimePage(1);
        setMangaPage(1);

        const animeFilters = {
          page: 1,
          limit: 24,
          ...(sortBy !== 'relevance' ? { order_by: sortBy } : {}),
          type: animeFormatFilter,
          status: statusFilter,
        };

        const mangaFilters = {
          page: 1,
          limit: 24,
          ...(sortBy !== 'relevance' ? { order_by: sortBy } : {}),
          type: mangaFormatFilter,
          status: statusFilter,
        };

        const [animeOutcome, mangaOutcome] = await Promise.allSettled([
          animeService.search(query, animeFilters),
          mangaService.search(query, mangaFilters),
        ]);

        if (searchRequestIdRef.current !== requestId) return;

        const animeRes = animeOutcome.status === 'fulfilled' ? animeOutcome.value : null;
        if (animeRes?.success && Array.isArray(animeRes.data)) {
          setAnimeResults(animeRes.data);
          setAnimeHasNextPage(Boolean(animeRes.pagination?.has_next_page));
        } else {
          if (animeOutcome.status === 'rejected') {
            console.error('Error searching anime:', animeOutcome.reason);
          }
          setAnimeResults([]);
          setAnimeHasNextPage(false);
        }

        const mangaRes = mangaOutcome.status === 'fulfilled' ? mangaOutcome.value : null;
        if (mangaRes?.success && Array.isArray(mangaRes.data)) {
          setMangaResults(mangaRes.data);
          setMangaHasNextPage(Boolean(mangaRes.pagination?.has_next_page));
        } else {
          if (mangaOutcome.status === 'rejected') {
            console.error('Error searching manga:', mangaOutcome.reason);
          }
          setMangaResults([]);
          setMangaHasNextPage(false);
        }
      } catch (error) {
        if (searchRequestIdRef.current === requestId) {
          console.error('Error performing search:', error);
        }
      } finally {
        if (searchRequestIdRef.current === requestId) {
          setInitialLoading(false);
        }
      }
    };

    fetchSearchResults();
    return () => {
      searchRequestIdRef.current += 1;
    };
  }, [query, sortBy, animeFormatFilter, mangaFormatFilter, statusFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const clean = searchInput.trim();
    if (clean) {
      updateSearchParams({ q: clean }, { replace: false });
    }
  };

  const handleTagClick = (tag) => {
    setSearchInput(tag);
    updateSearchParams({ q: tag }, { replace: false });
  };

  const handleRemoveRecent = (e, term) => {
    e.stopPropagation();
    try {
      const updated = recentSearches.filter(
        (t) => t.toLowerCase() !== term.toLowerCase()
      );
      localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
      setRecentSearches(updated);
    } catch (err) {
      console.warn('Could not remove recent search:', err);
    }
  };

  const handleClearAllRecent = () => {
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
      setRecentSearches([]);
    } catch (err) {
      console.warn('Could not clear all recent searches:', err);
    }
  };

  const handleLoadMoreAnime = async () => {
    if (loadingAnimeMore || !animeHasNextPage) return;
    const nextPage = animePage + 1;
    try {
      setLoadingAnimeMore(true);
      const res = await animeService.search(query, {
        page: nextPage,
        limit: 24,
        ...(sortBy !== 'relevance' ? { order_by: sortBy } : {}),
        type: formatFilter,
        status: statusFilter,
      });

      if (res?.success && Array.isArray(res.data) && res.data.length > 0) {
        setAnimeResults((prev) => {
          const existingIds = new Set(prev.map((item) => item.malId || item.id));
          const fresh = res.data.filter(
            (item) => !existingIds.has(item.malId || item.id)
          );
          return [...prev, ...fresh];
        });
        setAnimePage(nextPage);
        setAnimeHasNextPage(Boolean(res.pagination?.has_next_page));
      } else {
        setAnimeHasNextPage(false);
      }
    } catch (err) {
      console.error('Error loading more anime:', err);
    } finally {
      setLoadingAnimeMore(false);
    }
  };

  const handleLoadMoreManga = async () => {
    if (loadingMangaMore || !mangaHasNextPage) return;
    const nextPage = mangaPage + 1;
    try {
      setLoadingMangaMore(true);
      const res = await mangaService.search(query, {
        page: nextPage,
        limit: 24,
        ...(sortBy !== 'relevance' ? { order_by: sortBy } : {}),
        type: formatFilter,
        status: statusFilter,
      });

      if (res?.success && Array.isArray(res.data) && res.data.length > 0) {
        setMangaResults((prev) => {
          const existingIds = new Set(prev.map((item) => item.malId || item.id));
          const fresh = res.data.filter(
            (item) => !existingIds.has(item.malId || item.id)
          );
          return [...prev, ...fresh];
        });
        setMangaPage(nextPage);
        setMangaHasNextPage(Boolean(res.pagination?.has_next_page));
      } else {
        setMangaHasNextPage(false);
      }
    } catch (err) {
      console.error('Error loading more manga:', err);
    } finally {
      setLoadingMangaMore(false);
    }
  };

  const totalLoaded = animeResults.length + mangaResults.length;
  const hasActiveFilters = Boolean(formatFilter || statusFilter || sortBy !== 'relevance');

  return (
    <div className="min-h-screen bg-[#0d0d0f] pt-6 sm:pt-8 pb-20 text-[#f4f4f5]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Search header */}
        <header className="max-w-2xl mb-10">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#f4f4f5] mb-5">
            Search
          </h1>

          <form onSubmit={handleSearchSubmit} className="relative">
            <MagnifyingGlassIcon className="w-5 h-5 text-[#8c8c96] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Anime, manga, characters, genres"
              className="w-full bg-[#141417] border border-white/[0.08] focus:border-white/25 rounded-lg py-3 pl-11 pr-28 text-sm sm:text-base text-[#f4f4f5] placeholder-[#8c8c96] focus:outline-none transition-colors"
            />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    updateSearchParams({ q: '' });
                  }}
                  className="p-1.5 rounded-md text-[#8c8c96] hover:text-[#f4f4f5] transition-colors cursor-pointer"
                  aria-label="Clear search"
                >
                  <XMarkIcon className="w-4 h-4" />
                </button>
              )}
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-md bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] font-medium text-xs transition-colors cursor-pointer"
              >
                Search
              </button>
            </div>
          </form>
        </header>

        {/* Empty query discovery hub */}
        {!query && (
          <div className="max-w-3xl space-y-12">
            {recentSearches.length > 0 && (
              <section>
                <div className="flex items-baseline justify-between mb-3">
                  <h2 className="text-sm font-medium text-[#b4b4bc]">Recent searches</h2>
                  <button
                    type="button"
                    onClick={handleClearAllRecent}
                    className="text-xs text-[#8c8c96] hover:text-[#f4f4f5] transition-colors cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {recentSearches.map((term) => (
                    <div
                      key={term}
                      onClick={() => handleTagClick(term)}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#141417] hover:bg-[#1f1f24] text-sm text-[#d4d4d9] hover:text-[#f4f4f5] cursor-pointer transition-colors"
                    >
                      <span>{term}</span>
                      <button
                        type="button"
                        onClick={(e) => handleRemoveRecent(e, term)}
                        className="text-[#8c8c96] hover:text-[#ff6b6b] transition-colors cursor-pointer"
                        aria-label={`Remove ${term}`}
                      >
                        <XMarkIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section>
              <h2 className="text-sm font-medium text-[#b4b4bc] mb-3">Trending searches</h2>
              <div className="flex flex-wrap gap-2">
                {TRENDING_SEARCHES.map((title) => (
                  <button
                    key={title}
                    type="button"
                    onClick={() => handleTagClick(title)}
                    className="px-3.5 py-1.5 rounded-lg bg-[#141417] hover:bg-[#1f1f24] text-sm text-[#f4f4f5] transition-colors cursor-pointer"
                  >
                    {title}
                  </button>
                ))}
              </div>
            </section>

            <section>
              <h2 className="text-sm font-medium text-[#b4b4bc] mb-3">Popular genres</h2>
              <div className="flex flex-wrap gap-2">
                {POPULAR_GENRES.slice(0, 12).map((genre) => (
                  <Link
                    key={genre}
                    to={`/browse?genre=${encodeURIComponent(genre)}`}
                    className="px-3 py-1.5 rounded-lg bg-[#141417] hover:bg-[#1f1f24] text-sm text-[#b4b4bc] hover:text-[#f4f4f5] transition-colors"
                  >
                    {genre}
                  </Link>
                ))}
              </div>
            </section>

            <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
              <div>
                <h2 className="text-base font-medium text-[#f4f4f5]">
                  Not sure what to watch?
                </h2>
                <p className="text-sm text-[#8c8c96] mt-0.5">
                  Pick a random title from the library
                </p>
              </div>
              <Link
                to="/random"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#f4f4f5] hover:text-[#ff6b6b] transition-colors shrink-0"
              >
                <span>Roll random anime</span>
                <ArrowRightIcon className="w-4 h-4" />
              </Link>
            </section>
          </div>
        )}

        {/* Active query results */}
        {query && (
          <div>
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-4 mb-6">
              <div>
                <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#f4f4f5]">
                  Results for &ldquo;{query}&rdquo;
                </h2>
                <p className="text-xs font-mono tabular-nums text-[#8c8c96] mt-1">
                  {totalLoaded} loaded · {animeResults.length} anime · {mangaResults.length} manga
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowFilterBar(!showFilterBar)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer self-start sm:self-auto ${
                  showFilterBar || hasActiveFilters
                    ? 'bg-[#1f1f24] text-[#f4f4f5]'
                    : 'bg-[#141417] text-[#b4b4bc] hover:text-[#f4f4f5]'
                }`}
              >
                <AdjustmentsHorizontalIcon className="w-4 h-4" />
                <span>Filters</span>
                {hasActiveFilters && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      activeTab === 'manga' ? 'bg-[#a78bfa]' : 'bg-[#ff6b6b]'
                    }`}
                  />
                )}
              </button>
            </div>

            {showFilterBar && (
              <div className="mb-8 grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl">
                <div>
                  <label
                    htmlFor="search-sort"
                    className="block text-xs text-[#8c8c96] mb-1.5"
                  >
                    Sort by
                  </label>
                  <select
                    id="search-sort"
                    value={sortBy}
                    onChange={(e) => handleSortChange(e.target.value)}
                    className="w-full bg-[#141417] border border-white/[0.08] text-[#f4f4f5] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-white/25 transition-colors cursor-pointer"
                  >
                    <option value="relevance" className="bg-[#141417]">Best match</option>
                    <option value="popularity" className="bg-[#141417]">Most popular</option>
                    <option value="score" className="bg-[#141417]">Highest rated</option>
                    <option value="start_date" className="bg-[#141417]">Newest release</option>
                    <option value="title" className="bg-[#141417]">Title A–Z</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="search-format"
                    className="block text-xs text-[#8c8c96] mb-1.5"
                  >
                    Format
                  </label>
                  <select
                    id="search-format"
                    value={formatFilter}
                    onChange={(e) => setFormatFilter(e.target.value)}
                    className="w-full bg-[#141417] border border-white/[0.08] text-[#f4f4f5] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-white/25 transition-colors cursor-pointer"
                  >
                    <option value="" className="bg-[#141417]">All formats</option>
                    {activeTab === 'anime' ? (
                      <>
                        <option value="tv" className="bg-[#141417]">TV series</option>
                        <option value="movie" className="bg-[#141417]">Movie</option>
                        <option value="ova" className="bg-[#141417]">OVA</option>
                        <option value="special" className="bg-[#141417]">Special</option>
                      </>
                    ) : (
                      <>
                        <option value="manga" className="bg-[#141417]">Manga</option>
                        <option value="novel" className="bg-[#141417]">Light novel</option>
                        <option value="manhwa" className="bg-[#141417]">Manhwa</option>
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="search-status"
                    className="block text-xs text-[#8c8c96] mb-1.5"
                  >
                    Status
                  </label>
                  <select
                    id="search-status"
                    value={statusFilter}
                    onChange={(e) => handleStatusChange(e.target.value)}
                    className="w-full bg-[#141417] border border-white/[0.08] text-[#f4f4f5] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-white/25 transition-colors cursor-pointer"
                  >
                    <option value="" className="bg-[#141417]">All statuses</option>
                    <option value="airing" className="bg-[#141417]">Airing / publishing</option>
                    <option value="complete" className="bg-[#141417]">Completed</option>
                  </select>
                </div>
              </div>
            )}

            {/* Underline tabs */}
            <div className="flex items-center gap-6 mb-8 border-b border-white/[0.08]">
              <button
                type="button"
                onClick={() => handleTabChange('anime')}
                className={`relative pb-2.5 text-sm font-medium transition-colors cursor-pointer inline-flex items-center gap-2 ${
                  activeTab === 'anime'
                    ? 'text-[#f4f4f5]'
                    : 'text-[#8c8c96] hover:text-[#d4d4d9]'
                }`}
              >
                <span>Anime</span>
                <span className="text-xs font-mono tabular-nums text-[#8c8c96]">
                  {animeResults.length}
                </span>
                {activeTab === 'anime' && (
                  <span className="absolute inset-x-0 bottom-[-1px] h-[2px] bg-[#ff6b6b] rounded-full" />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleTabChange('manga')}
                className={`relative pb-2.5 text-sm font-medium transition-colors cursor-pointer inline-flex items-center gap-2 ${
                  activeTab === 'manga'
                    ? 'text-[#f4f4f5]'
                    : 'text-[#8c8c96] hover:text-[#d4d4d9]'
                }`}
              >
                <span>Manga</span>
                <span className="text-xs font-mono tabular-nums text-[#8c8c96]">
                  {mangaResults.length}
                </span>
                {activeTab === 'manga' && (
                  <span className="absolute inset-x-0 bottom-[-1px] h-[2px] bg-[#a78bfa] rounded-full" />
                )}
              </button>
            </div>

            {initialLoading ? (
              <div className="py-20 flex justify-center">
                <Loader />
              </div>
            ) : (
              <>
                {activeTab === 'anime' && (
                  <div>
                    <AnimeGrid anime={animeResults} columns={5} type="anime" />

                    {animeHasNextPage && (
                      <div className="mt-12 text-center">
                        <button
                          type="button"
                          onClick={handleLoadMoreAnime}
                          disabled={loadingAnimeMore}
                          className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] font-medium text-sm transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          {loadingAnimeMore ? (
                            <>
                              <span className="w-4 h-4 border-2 border-[#0d0d0f] border-t-transparent rounded-full animate-spin" />
                              <span>Loading…</span>
                            </>
                          ) : (
                            <span>Load more anime</span>
                          )}
                        </button>
                      </div>
                    )}

                    {!animeHasNextPage && animeResults.length > 0 && (
                      <p className="mt-12 text-center text-xs text-[#8c8c96]">
                        End of anime results for &ldquo;{query}&rdquo;
                      </p>
                    )}
                  </div>
                )}

                {activeTab === 'manga' && (
                  <div>
                    <AnimeGrid anime={mangaResults} columns={5} type="manga" />

                    {mangaHasNextPage && (
                      <div className="mt-12 text-center">
                        <button
                          type="button"
                          onClick={handleLoadMoreManga}
                          disabled={loadingMangaMore}
                          className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] font-medium text-sm transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          {loadingMangaMore ? (
                            <>
                              <span className="w-4 h-4 border-2 border-[#0d0d0f] border-t-transparent rounded-full animate-spin" />
                              <span>Loading…</span>
                            </>
                          ) : (
                            <span>Load more manga</span>
                          )}
                        </button>
                      </div>
                    )}

                    {!mangaHasNextPage && mangaResults.length > 0 && (
                      <p className="mt-12 text-center text-xs text-[#8c8c96]">
                        End of manga results for &ldquo;{query}&rdquo;
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Search;
