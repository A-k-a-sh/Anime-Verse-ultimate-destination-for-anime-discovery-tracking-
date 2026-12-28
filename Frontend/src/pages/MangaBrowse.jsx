import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { mangaService } from '../services/mangaService';
import AnimeGrid from '../components/AnimeGrid';
import CollapsibleGenreFilter from '../components/CollapsibleGenreFilter';
import { FunnelIcon } from '@heroicons/react/24/outline';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const MangaBrowse = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [manga, setManga] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(true);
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
        if (page === 1) {
          setManga(items);
        } else {
          setManga(prev => {
            const seen = new Set(prev.map(x => x.malId ?? x.mal_id ?? x._id));
            return [...prev, ...items.filter(x => !seen.has(x.malId ?? x.mal_id ?? x._id))];
          });
        }

        setHasNextPage(response.pagination?.has_next_page || false);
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
    <div className="min-h-screen py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">Browse Manga</h1>
            <p className="text-gray-400">Explore manga and light novels</p>
          </div>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className="lg:hidden flex items-center gap-2 bg-dark-200 hover:bg-dark-300 text-white px-4 py-2 rounded-lg transition-colors"
          >
            <FunnelIcon className="w-5 h-5" />
            <span>Filters</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          {/* Filters Sidebar */}
          <div className={`lg:block ${showFilters ? 'block' : 'hidden'}`}>
            <div className="bg-dark-200 rounded-lg p-6 sticky top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto scrollbar-thin space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-white">Filters</h2>
                <button onClick={resetFilters} className="text-sm text-primary hover:text-primary/80">
                  Reset
                </button>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Sort By</label>
                <select
                  value={filters.order_by}
                  onChange={(e) => handleFilterChange('order_by', e.target.value)}
                  className="w-full bg-dark-100 border border-gray-700 text-white rounded-lg px-3 py-2 focus:outline-none focus:border-primary"
                >
                  <option value="popularity">Popularity</option>
                  <option value="score">Score</option>
                  <option value="start_date">Start Date</option>
                  <option value="title">Title</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Type</label>
                <select
                  value={filters.type}
                  onChange={(e) => handleFilterChange('type', e.target.value)}
                  className="w-full bg-dark-100 border border-gray-700 text-white rounded-lg px-3 py-2 focus:outline-none focus:border-primary"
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
                <label className="block text-sm font-medium text-gray-300 mb-2">Status</label>
                <select
                  value={filters.status}
                  onChange={(e) => handleFilterChange('status', e.target.value)}
                  className="w-full bg-dark-100 border border-gray-700 text-white rounded-lg px-3 py-2 focus:outline-none focus:border-primary"
                >
                  <option value="">All Status</option>
                  <option value="publishing">Publishing</option>
                  <option value="complete">Completed</option>
                  <option value="upcoming">Upcoming</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Age Rating / Scope</label>
                <select
                  value={filters.adult}
                  onChange={(e) => handleFilterChange('adult', e.target.value)}
                  className="w-full bg-dark-100 border border-gray-700 text-white rounded-lg px-3 py-2 focus:outline-none focus:border-primary"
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
            <div className="mb-6 text-gray-400">
              {loading && page === 1 ? <span>Loading...</span> : <span>{manga.length} manga found</span>}
            </div>

            {error && (
              <div className="mb-6 p-4 rounded-lg bg-red-500/10 border border-red-500/30 flex items-center justify-between gap-4">
                <p className="text-red-400 text-sm">{error}</p>
                <button
                  type="button"
                  onClick={() => setRetryCount(c => c + 1)}
                  className="px-4 py-1.5 rounded-lg bg-primary hover:bg-primary/90 text-white text-xs font-semibold shrink-0"
                >
                  Retry
                </button>
              </div>
            )}

            <AnimeGrid anime={manga} loading={loading && page === 1} columns={4} type="manga" />

            {hasNextPage && !loading && manga.length > 0 && (
              <div className="mt-8 text-center">
                <button
                  onClick={loadMore}
                  className="bg-primary hover:bg-primary/90 text-white px-8 py-3 rounded-lg font-semibold transition-all duration-300 hover:scale-105"
                >
                  Load More
                </button>
              </div>
            )}

            {loading && page > 1 && (
              <div className="mt-8 text-center">
                <div className="inline-block w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MangaBrowse;
