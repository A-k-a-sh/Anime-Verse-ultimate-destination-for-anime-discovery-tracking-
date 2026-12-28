import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { mangaService } from '../services/mangaService';
import AnimeGrid from '../components/AnimeGrid';
import CollapsibleGenreFilter from '../components/CollapsibleGenreFilter';
import { FunnelIcon, BookOpenIcon, ArrowPathIcon } from '@heroicons/react/24/outline';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const BROWSE_STATE_KEY = 'animeverse_manga_browse_state';

const readSavedBrowseState = (queryKey) => {
  try {
    const raw = sessionStorage.getItem(BROWSE_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.queryKey === queryKey && Array.isArray(parsed.manga) && parsed.manga.length > 0) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
};

const MangaBrowse = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryKey = searchParams.toString();
  const saved = readSavedBrowseState(queryKey);

  const [manga, setManga] = useState(() => saved?.manga || []);
  const [loading, setLoading] = useState(() => !saved);
  const [page, setPage] = useState(() => saved?.page || 1);
  const [hasNextPage, setHasNextPage] = useState(() => saved?.hasNextPage ?? true);
  const [restoredFromCache, setRestoredFromCache] = useState(() => Boolean(saved));
  const [error, setError] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const [showFilters, setShowFilters] = useState(false);

  const [filters, setFilters] = useState({
    type: searchParams.get('type') || '',
    status: searchParams.get('status') || '',
    adult: searchParams.get('adult') || '',
    order_by: searchParams.get('sort') || 'popularity',
    genre: searchParams.get('genre') || '',
  });

  // Dynamic Browser Tab Title based on active genre or filters
  const mangaBrowseTitle = filters.genre
    ? `${filters.genre.split(',').join(', ')} Manga`
    : 'Browse Manga & Webtoons';
  useDocumentTitle(mangaBrowseTitle);

  useEffect(() => {
    const nextFilters = {
      type: searchParams.get('type') || '',
      status: searchParams.get('status') || '',
      adult: searchParams.get('adult') || '',
      order_by: searchParams.get('sort') || searchParams.get('order_by') || 'popularity',
      genre: searchParams.get('genre') || '',
    };
    setFilters((prev) => {
      const changed = Object.keys(nextFilters).some((k) => prev[k] !== nextFilters[k]);
      if (!changed) return prev;
      setPage(1);
      setManga([]);
      return nextFilters;
    });
  }, [searchParams]);

  useEffect(() => {
    if (restoredFromCache) {
      setRestoredFromCache(false);
      return;
    }
    let isMounted = true;
    const fetchManga = async () => {
      try {
        setLoading(true);
        setError('');
        const params = { ...filters, page, limit: 25 };
        Object.keys(params).forEach(key => !params[key] && delete params[key]);

        const response = await mangaService.search('', params);
        if (!isMounted) return;

        const items = response.data || [];
        const nextHasNext = response.pagination?.has_next_page || false;
        setManga((prev) => {
          let nextList;
          if (page === 1) {
            nextList = items;
          } else {
            const seen = new Set(prev.map(x => x.malId ?? x.mal_id ?? x._id));
            nextList = [...prev, ...items.filter(x => !seen.has(x.malId ?? x.mal_id ?? x._id))];
          }
          try {
            sessionStorage.setItem(
              BROWSE_STATE_KEY,
              JSON.stringify({ queryKey: searchParams.toString(), page, manga: nextList, hasNextPage: nextHasNext })
            );
          } catch {
            // ignore quota errors
          }
          return nextList;
        });

        setHasNextPage(nextHasNext);
      } catch (err) {
        if (!isMounted) return;
        console.error('Error fetching manga:', err);
        setError('Failed to load manga. Please try again.');
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchManga();
    return () => {
      isMounted = false;
    };
  }, [filters, page, retryCount]);

  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPage(1);
    setManga([]);
    
    const paramKey = key === 'order_by' ? 'sort' : key;
    const newParams = new URLSearchParams(searchParams);
    if (key === 'order_by') newParams.delete('order_by');
    value ? newParams.set(paramKey, value) : newParams.delete(paramKey);
    setSearchParams(newParams);
  };

  const loadMore = () => {
    if (hasNextPage && !loading) {
      setPage(prev => prev + 1);
    }
  };

  const resetFilters = () => {
    setFilters({ type: '', status: '', adult: '', order_by: 'popularity', genre: '' });
    setPage(1);
    setManga([]);
    setSearchParams({});
  };

  return (
    <div className="min-h-screen py-6 sm:py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Ambient Header Banner */}
        <div className="relative overflow-hidden rounded-2xl bg-[#141728]/60 backdrop-blur-xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6 sm:p-8 mb-8">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-purple-500/35 to-transparent" />
          <div className="absolute -top-24 -left-16 w-72 h-72 bg-purple-600/15 rounded-full blur-[120px] pointer-events-none" />
          <div className="absolute -bottom-24 right-0 w-64 h-64 bg-fuchsia-500/10 rounded-full blur-[120px] pointer-events-none" />
          <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="p-2.5 rounded-xl bg-purple-500/20 text-purple-400 border border-purple-500/20 shrink-0">
                <BookOpenIcon className="w-6 h-6" />
              </div>
              <div>
                <h1 className="font-display font-black tracking-tight text-3xl sm:text-4xl text-white">
                  Browse Manga
                </h1>
                <p className="text-gray-400 text-sm sm:text-base mt-1">
                  Explore manga, manhwa, webtoons, and light novels
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              className="lg:hidden inline-flex items-center justify-center gap-2 bg-white/[0.04] hover:bg-white/[0.08] text-gray-200 hover:text-white border border-white/[0.11] hover:border-purple-500/40 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all shrink-0"
            >
              <FunnelIcon className="w-5 h-5" />
              <span>Filters</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          {/* Filters Sidebar */}
          <div className={`lg:block ${showFilters ? 'block' : 'hidden'}`}>
            <div className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6 sticky top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto scrollbar-thin space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-white/[0.06]">
                <h2 className="text-lg font-display font-bold text-white flex items-center gap-2">
                  <FunnelIcon className="w-5 h-5 text-purple-400" />
                  <span>Filters</span>
                </h2>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="bg-white/[0.04] hover:bg-white/[0.08] text-gray-200 hover:text-white border border-white/[0.11] hover:border-purple-500/40 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all"
                >
                  Reset
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">Sort By</label>
                <select
                  value={filters.order_by}
                  onChange={(e) => handleFilterChange('order_by', e.target.value)}
                  className="w-full bg-[#121524]/60 border border-white/[0.10] text-white placeholder-gray-500 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-purple-500/60 focus:ring-2 focus:ring-purple-500/25 transition-all"
                >
                  <option value="popularity">Popularity</option>
                  <option value="score">Score</option>
                  <option value="start_date">Start Date</option>
                  <option value="title">Title</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">Type</label>
                <select
                  value={filters.type}
                  onChange={(e) => handleFilterChange('type', e.target.value)}
                  className="w-full bg-[#121524]/60 border border-white/[0.10] text-white placeholder-gray-500 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-purple-500/60 focus:ring-2 focus:ring-purple-500/25 transition-all"
                >
                  <option value="">All Types</option>
                  <option value="manga">Manga</option>
                  <option value="novel">Light Novel</option>
                  <option value="oneshot">One-shot</option>
                  <option value="manhwa">Manhwa</option>
                  <option value="manhua">Manhua</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">Status</label>
                <select
                  value={filters.status}
                  onChange={(e) => handleFilterChange('status', e.target.value)}
                  className="w-full bg-[#121524]/60 border border-white/[0.10] text-white placeholder-gray-500 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-purple-500/60 focus:ring-2 focus:ring-purple-500/25 transition-all"
                >
                  <option value="">All Status</option>
                  <option value="publishing">Publishing</option>
                  <option value="complete">Completed</option>
                  <option value="upcoming">Upcoming</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">Age Rating / Scope</label>
                <select
                  value={filters.adult}
                  onChange={(e) => handleFilterChange('adult', e.target.value)}
                  className="w-full bg-[#121524]/60 border border-white/[0.10] text-white placeholder-gray-500 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-purple-500/60 focus:ring-2 focus:ring-purple-500/25 transition-all"
                >
                  <option value="">All Safe Content</option>
                  <option value="all">Include 18+ / Adult</option>
                  <option value="only_adult">18+ / Adult & Hentai Only</option>
                </select>
              </div>

              {/* Collapsible Genre Filter */}
              <CollapsibleGenreFilter
                selectedGenre={filters.genre}
                onSelectGenre={(val) => handleFilterChange('genre', val)}
              />
            </div>
          </div>

          {/* Manga Grid */}
          <div className="lg:col-span-3">
            <div className="mb-6 flex items-center justify-between text-sm text-gray-400">
              {loading && page === 1 ? (
                <span>Loading catalog...</span>
              ) : (
                <span>
                  <span className="font-semibold text-white">{manga.length}</span> manga found
                </span>
              )}
            </div>

            {error && (
              <div className="mb-6 p-4 rounded-2xl bg-red-500/10 border border-red-500/30 backdrop-blur-sm flex items-center justify-between gap-4">
                <p className="text-red-300 text-sm">{error}</p>
                <button
                  type="button"
                  onClick={() => setRetryCount(c => c + 1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-500/30 text-red-100 text-xs font-semibold transition-all shrink-0"
                >
                  <ArrowPathIcon className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
              </div>
            )}

            <AnimeGrid anime={manga} loading={loading && page === 1} columns={4} type="manga" />

            {hasNextPage && !loading && manga.length > 0 && (
              <div className="mt-10 text-center">
                <button
                  type="button"
                  onClick={loadMore}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-500 text-white font-bold text-sm shadow-lg hover:shadow-purple-500/30 hover:scale-105 active:scale-95 transition-all duration-200"
                >
                  Load More
                </button>
              </div>
            )}

            {loading && page > 1 && (
              <div className="mt-10 text-center">
                <div className="inline-block w-8 h-8 border-4 border-purple-500 border-t-transparent rounded-full animate-spin"></div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MangaBrowse;
