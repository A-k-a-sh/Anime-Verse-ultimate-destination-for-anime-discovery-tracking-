import { useState, useEffect } from 'react';
import { mangaService } from '../services/mangaService';
import AnimeGrid from '../components/AnimeGrid';
import Loader from '../components/Loader';
import { TrophyIcon, ArrowPathIcon } from '@heroicons/react/24/outline';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const TopManga = () => {
  useDocumentTitle('Top Manga of All Time');
  const [manga, setManga] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(true);
  const [error, setError] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let isMounted = true;
    const fetchTopManga = async () => {
      try {
        setLoading(true);
        setError('');
        const response = await mangaService.getTop({ page, limit: 25 });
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
        console.error('Error fetching top manga:', err);
        setError('Failed to load top manga. Please try again.');
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchTopManga();
    return () => {
      isMounted = false;
    };
  }, [page, retryCount]);

  const loadMore = () => {
    if (hasNextPage && !loading) {
      setPage(prev => prev + 1);
    }
  };

  return (
    <div className="min-h-screen py-6 sm:py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Ambient Header Banner */}
        <div className="relative overflow-hidden rounded-2xl bg-[#141728]/60 backdrop-blur-xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6 sm:p-8 mb-8">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-purple-500/35 to-transparent" />
          <div className="absolute -top-24 -left-16 w-72 h-72 bg-purple-600/15 rounded-full blur-[120px] pointer-events-none" />
          <div className="absolute -bottom-24 right-0 w-64 h-64 bg-amber-400/10 rounded-full blur-[120px] pointer-events-none" />
          <div className="relative flex items-start gap-4">
            <div className="p-2.5 rounded-xl bg-amber-400/20 text-amber-400 border border-amber-400/20 shrink-0">
              <TrophyIcon className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-display font-black tracking-tight text-3xl sm:text-4xl text-white">
                Top Manga
              </h1>
              <p className="text-gray-400 text-sm sm:text-base mt-1">
                Highest rated manga of all time
              </p>
            </div>
          </div>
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

        {loading && page === 1 ? (
          <Loader />
        ) : (
          <>
            <AnimeGrid anime={manga} loading={false} columns={5} type="manga" />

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
          </>
        )}
      </div>
    </div>
  );
};

export default TopManga;
