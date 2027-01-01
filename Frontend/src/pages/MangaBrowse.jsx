import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { mangaService } from '../services/mangaService';
import AnimeGrid from '../components/AnimeGrid';
import CollapsibleGenreFilter from '../components/CollapsibleGenreFilter';
import { FunnelIcon, ArrowPathIcon } from '@heroicons/react/24/outline';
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
        Object.keys(params).forEach((key) => !params[key] && delete params[key]);

        const response = await mangaService.search('', params);
        if (!isMounted) return;

        const items = response.data || [];
        const nextHasNext = response.pagination?.has_next_page || false;
        setManga((prev) => {
          let nextList;
          if (page === 1) {
            nextList = items;
          } else {
            const seen = new Set(prev.map((x) => x.malId ?? x.mal_id ?? x._id));
            nextList = [...prev, ...items.filter((x) => !seen.has(x.malId ?? x.mal_id ?? x._id))];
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
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
    setManga([]);

    const paramKey = key === 'order_by' ? 'sort' : key;
    const newParams = new URLSearchParams(searchParams);
    if (key === 'order_by') newParams.delete('order_by');
    if (value) {
      newParams.set(paramKey, value);
    } else {
      newParams.delete(paramKey);
    }
    setSearchParams(newParams);
  };

  const loadMore = () => {
    if (hasNextPage && !loading) {
      setPage((prev) => prev + 1);
    }
  };

  const resetFilters = () => {
    setFilters({ type: '', status: '', adult: '', order_by: 'popularity', genre: '' });
    setPage(1);
    setManga([]);
    setSearchParams({});
  };

  const selectClass =
    'w-full h-10 bg-[#19191d] text-[#f4f4f5] rounded-lg px-3.5 text-sm focus:outline-none focus:ring-1 focus:ring-white/25 transition-colors';

  const hasActiveFilters = Boolean(
    filters.type || filters.status || filters.adult || filters.genre || filters.order_by !== 'popularity'
  );

  return (
    <div className="min-h-screen bg-[#0d0d0f] text-[#f4f4f5] pt-6 sm:pt-8 pb-20">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Clean Editorial Header */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 mb-8 border-b border-white/[0.07]">
          <div>
            <h1 className="font-display font-medium tracking-[-0.025em] text-3xl sm:text-4xl text-[#f4f4f5]">
              Browse manga
            </h1>
            <p className="text-[#8c8c96] text-sm mt-1.5">
              Explore manga, manhwa, webtoons, and light novels
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-mono text-[#8c8c96] tabular-nums">
              {loading && page === 1 ? 'Loading' : `${manga.length} titles`}
            </span>
            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              className="lg:hidden h-9 inline-flex items-center gap-2 bg-[#19191d] hover:bg-[#24242a] text-[#f4f4f5] px-3.5 rounded-lg text-xs font-medium transition-colors"
            >
              <FunnelIcon className="w-4 h-4" />
              <span>Filters</span>
            </button>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-10 items-start">
          {/* Open Filter Rail */}
          <aside
            className={`lg:block ${showFilters ? 'block' : 'hidden'} lg:border-r lg:border-white/[0.07] lg:pr-8 space-y-5 lg:sticky lg:top-24`}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium text-[#f4f4f5]">Filters</h2>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs text-[#8c8c96] hover:text-[#f4f4f5] transition-colors cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs text-[#8c8c96] mb-1.5">Sort by</label>
              <select
                value={filters.order_by}
                onChange={(e) => handleFilterChange('order_by', e.target.value)}
                className={selectClass}
              >
                <option value="popularity">Popularity</option>
                <option value="score">Score</option>
                <option value="start_date">Start date</option>
                <option value="title">Title</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#8c8c96] mb-1.5">Type</label>
              <select
                value={filters.type}
                onChange={(e) => handleFilterChange('type', e.target.value)}
                className={selectClass}
              >
                <option value="">All types</option>
                <option value="manga">Manga</option>
                <option value="novel">Light novel</option>
                <option value="oneshot">One-shot</option>
                <option value="manhwa">Manhwa</option>
                <option value="manhua">Manhua</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#8c8c96] mb-1.5">Status</label>
              <select
                value={filters.status}
                onChange={(e) => handleFilterChange('status', e.target.value)}
                className={selectClass}
              >
                <option value="">All status</option>
                <option value="publishing">Publishing</option>
                <option value="complete">Completed</option>
                <option value="upcoming">Upcoming</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#8c8c96] mb-1.5">Age rating / scope</label>
              <select
                value={filters.adult}
                onChange={(e) => handleFilterChange('adult', e.target.value)}
                className={selectClass}
              >
                <option value="">Safe content</option>
                <option value="all">Include 18+ / Adult</option>
                <option value="only_adult">18+ / Adult &amp; Hentai only</option>
              </select>
            </div>

            <CollapsibleGenreFilter
              selectedGenre={filters.genre}
              onSelectGenre={(val) => handleFilterChange('genre', val)}
            />
          </aside>

          {/* Catalog Grid */}
          <div className="min-w-0">
            {error && (
              <div className="mb-6 p-4 rounded-xl bg-[#241618] flex items-center justify-between gap-4">
                <p className="text-red-200 text-sm">{error}</p>
                <button
                  type="button"
                  onClick={() => setRetryCount((c) => c + 1)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-100 text-xs font-medium transition-colors shrink-0"
                >
                  <ArrowPathIcon className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
              </div>
            )}

            <AnimeGrid anime={manga} loading={loading && page === 1} columns={4} type="manga" />

            {hasNextPage && !loading && manga.length > 0 && (
              <div className="mt-12 text-center">
                <button
                  type="button"
                  onClick={loadMore}
                  className="h-10 inline-flex items-center justify-center px-6 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] font-semibold text-sm transition-colors duration-150 active:scale-[0.98]"
                >
                  Load more
                </button>
              </div>
            )}

            {loading && page > 1 && (
              <div className="mt-10 text-center">
                <div className="inline-block w-6 h-6 border-2 border-white/15 border-t-[#f4f4f5] rounded-full animate-spin" />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MangaBrowse;
