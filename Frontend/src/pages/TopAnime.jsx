import { useState, useEffect } from 'react';
import { animeService } from '../services/animeService';
import AnimeGrid from '../components/AnimeGrid';
import Loader from '../components/Loader';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const TopAnime = () => {
  useDocumentTitle('Top Anime of All Time');
  const [anime, setAnime] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(true);
  const [error, setError] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let isMounted = true;
    const fetchTopAnime = async () => {
      try {
        setLoading(true);
        setError('');
        const response = await animeService.getTopAnime({ page, limit: 25 });
        if (!isMounted) return;

        const items = response.data || [];
        if (page === 1) {
          setAnime(items);
        } else {
          setAnime(prev => {
            const seen = new Set(prev.map(x => x.malId ?? x.mal_id ?? x._id));
            return [...prev, ...items.filter(x => !seen.has(x.malId ?? x.mal_id ?? x._id))];
          });
        }

        setHasNextPage(response.pagination?.has_next_page || false);
      } catch (err) {
        if (!isMounted) return;
        console.error('Error fetching top anime:', err);
        setError('Failed to load top anime. Please try again.');
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchTopAnime();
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
    <div className="min-h-screen py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">Top Anime</h1>
          <p className="text-gray-400">Highest rated anime of all time</p>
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

        {loading && page === 1 ? (
          <Loader />
        ) : (
          <>
            <AnimeGrid anime={anime} loading={false} columns={5} />

            {hasNextPage && !loading && anime.length > 0 && (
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
          </>
        )}
      </div>
    </div>
  );
};

export default TopAnime;
