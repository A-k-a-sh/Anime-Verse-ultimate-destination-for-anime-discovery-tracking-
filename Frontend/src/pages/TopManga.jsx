import { useState, useEffect } from 'react';
import { mangaService } from '../services/mangaService';
import AnimeGrid from '../components/AnimeGrid';
import Loader from '../components/Loader';
import { ArrowPathIcon } from '@heroicons/react/24/outline';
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
          setManga((prev) => {
            const seen = new Set(prev.map((x) => x.malId ?? x.mal_id ?? x._id));
            return [...prev, ...items.filter((x) => !seen.has(x.malId ?? x.mal_id ?? x._id))];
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
      setPage((prev) => prev + 1);
    }
  };

  return (
    <div className="min-h-screen bg-[#0d0d0f] pt-6 sm:pt-8 pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <header className="mb-8">
          <div className="flex items-baseline justify-between gap-4">
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#f4f4f5]">
              Top manga
            </h1>
            {manga.length > 0 && (
              <span className="text-xs font-mono tabular-nums text-[#8c8c96]">
                {manga.length} loaded
              </span>
            )}
          </div>
          <p className="text-sm text-[#8c8c96] mt-1.5">
            Highest rated manga of all time
          </p>
        </header>

        {error && (
          <div className="mb-6 px-4 py-3 rounded-lg bg-[#19191d] border border-[#ff6b6b]/30 flex items-center justify-between gap-4">
            <p className="text-[#f4f4f5] text-sm">{error}</p>
            <button
              type="button"
              onClick={() => setRetryCount((c) => c + 1)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] text-xs font-medium transition-colors shrink-0 cursor-pointer"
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
              <div className="mt-12 text-center">
                <button
                  type="button"
                  onClick={loadMore}
                  className="inline-flex items-center justify-center px-6 py-2.5 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] font-medium text-sm transition-colors cursor-pointer"
                >
                  Load more
                </button>
              </div>
            )}

            {loading && page > 1 && (
              <div className="mt-10 text-center">
                <div className="inline-block w-6 h-6 border-2 border-[#a78bfa] border-t-transparent rounded-full animate-spin" />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default TopManga;
