import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { animeService } from '../services/animeService';
import AnimeGrid from '../components/AnimeGrid';
import CollapsibleGenreFilter from '../components/CollapsibleGenreFilter';
import { FunnelIcon, Squares2X2Icon, ArrowPathIcon } from '@heroicons/react/24/outline';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const BROWSE_STATE_KEY = 'animeverse_anime_browse_state';

const readSavedBrowseState = (queryKey) => {
  try {
    const raw = sessionStorage.getItem(BROWSE_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.queryKey === queryKey && Array.isArray(parsed.anime) && parsed.anime.length > 0) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
};

const Browse = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryKey = searchParams.toString();
  const saved = readSavedBrowseState(queryKey);

  const [anime, setAnime] = useState(() => saved?.anime || []);
  const [loading, setLoading] = useState(() => !saved);
  const [page, setPage] = useState(() => saved?.page || 1);
  const [hasNextPage, setHasNextPage] = useState(() => saved?.hasNextPage ?? true);
  const [restoredFromCache, setRestoredFromCache] = useState(() => Boolean(saved));
  const [error, setError] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const [showFilters, setShowFilters] = useState(false);

  // Filter states
  const [filters, setFilters] = useState({
    type: searchParams.get('type') || '',
    status: searchParams.get('status') || '',
    rating: searchParams.get('rating') || '',
    order_by: searchParams.get('sort') || 'popularity',
    genre: searchParams.get('genre') || '',
  });

  // Dynamic Browser Tab Title based on active genre or filters
  const browseTitle = filters.genre
    ? `${filters.genre.split(',').join(', ')} Anime`
    : filters.status === 'airing'
    ? 'Airing Anime'
    : 'Browse Anime Catalog';
  useDocumentTitle(browseTitle);

  useEffect(() => {
    const nextFilters = {
      type: searchParams.get('type') || '',
      status: searchParams.get('status') || '',
      rating: searchParams.get('rating') || '',
      order_by: searchParams.get('sort') || searchParams.get('order_by') || 'popularity',
      genre: searchParams.get('genre') || '',
    };
    setFilters((prev) => {
      const changed = Object.keys(nextFilters).some((k) => prev[k] !== nextFilters[k]);
      if (!changed) return prev;
      setPage(1);
      setAnime([]);
      return nextFilters;
    });
  }, [searchParams]);

  useEffect(() => {
    if (restoredFromCache) {
      setRestoredFromCache(false);
      return;
    }
    let isMounted = true;
    const fetchAnime = async () => {
      try {
        setLoading(true);
        setError('');
        const params = {
          ...filters,
          page,
          limit: 25,
        };

        // Remove empty filters
        Object.keys(params).forEach(key => {
          if (!params[key]) delete params[key];
        });

        // Use search endpoint which supports all filters
        const response = await animeService.search('', params);
        if (!isMounted) return;

        const items = response.data || [];
        const nextHasNext = response.pagination?.has_next_page || false;
        setAnime((prev) => {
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
              JSON.stringify({ queryKey: searchParams.toString(), page, anime: nextList, hasNextPage: nextHasNext })
            );
          } catch {
            // ignore quota errors
          }
          return nextList;
        });

        setHasNextPage(nextHasNext);
      } catch (err) {
        if (!isMounted) return;
        console.error('Error fetching anime:', err);
        setError('Failed to load anime. Please try again.');
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchAnime();
    return () => {
      isMounted = false;
    };
  }, [filters, page, retryCount]);

  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPage(1);
    setAnime([]);
    
    // Update URL params (use ?sort= consistently for order_by)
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
      setPage(prev => prev + 1);
    }
  };

  const resetFilters = () => {
    setFilters({
      type: '',
      status: '',
      rating: '',
      order_by: 'popularity',
      genre: '',
    });
    setPage(1);
    setAnime([]);
    setSearchParams({});
  };

  return (
    <div className="min-h-screen py-6 sm:py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Ambient Header Banner */}
        <div className="relative overflow-hidden rounded-2xl bg-[#141728]/60 backdrop-blur-xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6 sm:p-8 mb-8">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/35 to-transparent" />
          <div className="absolute -top-24 -left-16 w-72 h-72 bg-primary/10 rounded-full blur-[120px] pointer-events-none" />
          <div className="absolute -bottom-24 right-0 w-64 h-64 bg-secondary/10 rounded-full blur-[120px] pointer-events-none" />
          <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="p-2.5 rounded-xl bg-primary/20 text-primary border border-primary/20 shrink-0">
                <Squares2X2Icon className="w-6 h-6" />
              </div>
              <div>
                <h1 className="font-display font-black tracking-tight text-3xl sm:text-4xl text-white">
                  Browse Anime
                </h1>
                <p className="text-gray-400 text-sm sm:text-base mt-1">
                  Discover anime with advanced filters and sorting
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              className="lg:hidden inline-flex items-center justify-center gap-2 bg-white/[0.04] hover:bg-white/[0.08] text-gray-200 hover:text-white border border-white/[0.11] hover:border-white/[0.15] px-4 py-2.5 rounded-xl text-sm font-semibold transition-all shrink-0"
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
                  <FunnelIcon className="w-5 h-5 text-primary" />
                  <span>Filters</span>
                </h2>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="bg-white/[0.04] hover:bg-white/[0.08] text-gray-200 hover:text-white border border-white/[0.11] hover:border-white/[0.15] rounded-xl px-3 py-1.5 text-xs font-semibold transition-all"
                >
                  Reset
                </button>
              </div>

              {/* Sort By */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
                  Sort By
                </label>
                <select
                  value={filters.order_by}
                  onChange={(e) => handleFilterChange('order_by', e.target.value)}
                  className="w-full bg-[#121524]/60 border border-white/[0.10] text-white placeholder-gray-500 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/25 transition-all"
                >
                  <option value="popularity">Popularity</option>
                  <option value="score">Score</option>
                  <option value="start_date">Start Date</option>
                  <option value="end_date">End Date</option>
                  <option value="title">Title</option>
                </select>
              </div>

              {/* Type */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
                  Type
                </label>
                <select
                  value={filters.type}
                  onChange={(e) => handleFilterChange('type', e.target.value)}
                  className="w-full bg-[#121524]/60 border border-white/[0.10] text-white placeholder-gray-500 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/25 transition-all"
                >
                  <option value="">All Types</option>
                  <option value="tv">TV</option>
                  <option value="movie">Movie</option>
                  <option value="ova">OVA</option>
                  <option value="special">Special</option>
                  <option value="ona">ONA</option>
                  <option value="music">Music</option>
                </select>
              </div>

              {/* Status */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
                  Status
                </label>
                <select
                  value={filters.status}
                  onChange={(e) => handleFilterChange('status', e.target.value)}
                  className="w-full bg-[#121524]/60 border border-white/[0.10] text-white placeholder-gray-500 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/25 transition-all"
                >
                  <option value="">All Status</option>
                  <option value="airing">Airing</option>
                  <option value="complete">Completed</option>
                  <option value="upcoming">Upcoming</option>
                </select>
              </div>

              {/* Rating */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
                  Rating
                </label>
                <select
                  value={filters.rating}
                  onChange={(e) => handleFilterChange('rating', e.target.value)}
                  className="w-full bg-[#121524]/60 border border-white/[0.10] text-white placeholder-gray-500 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/25 transition-all"
                >
                  <option value="">All Ratings</option>
                  <option value="g">G - All Ages</option>
                  <option value="pg">PG - Children</option>
                  <option value="pg13">PG-13 - Teens 13+</option>
                  <option value="r17">R - 17+</option>
                  <option value="r">R+ - Mild Nudity</option>
                  <option value="rx">Rx - Hentai</option>
                </select>
                <p className="text-[11px] text-gray-500 mt-1.5">
                  Live AniList filtering supports 18+ (Rx). Other age ratings match legacy cached entries only.
                </p>
              </div>

              {/* Collapsible Genre Filter */}
              <CollapsibleGenreFilter
                selectedGenre={filters.genre}
                onSelectGenre={(val) => handleFilterChange('genre', val)}
              />
            </div>
          </div>

          {/* Anime Grid */}
          <div className="lg:col-span-3">
            {/* Results Count */}
            <div className="mb-6 flex items-center justify-between text-sm text-gray-400">
              {loading && page === 1 ? (
                <span>Loading catalog...</span>
              ) : (
                <span>
                  <span className="font-semibold text-white">{anime.length}</span> anime found
                </span>
              )}
            </div>

            {/* Error Banner */}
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

            {/* Grid */}
            <AnimeGrid anime={anime} loading={loading && page === 1} columns={4} />

            {/* Load More Button */}
            {hasNextPage && !loading && anime.length > 0 && (
              <div className="mt-10 text-center">
                <button
                  type="button"
                  onClick={loadMore}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-primary to-secondary text-white font-bold text-sm shadow-lg hover:shadow-glow-md hover:scale-105 active:scale-95 transition-all duration-200"
                >
                  Load More
                </button>
              </div>
            )}

            {/* Loading More Indicator */}
            {loading && page > 1 && (
              <div className="mt-10 text-center">
                <div className="inline-block w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Browse;
