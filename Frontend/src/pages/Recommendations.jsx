import { useState, useEffect } from 'react';
import { animeService } from '../services/animeService';
import { useAuth } from '../context/AuthContext';
import AnimeGrid from '../components/AnimeGrid';
import Loader from '../components/Loader';
import { SparklesIcon, ArrowPathIcon } from '@heroicons/react/24/outline';

const Recommendations = () => {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [recommendations, setRecommendations] = useState([]);
  const [topGenres, setTopGenres] = useState([]);
  const [personalized, setPersonalized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(true);
  const [error, setError] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    setPage(1);
  }, [isAuthenticated]);

  useEffect(() => {
    if (authLoading) return;

    let isMounted = true;
    const fetchRecommendations = async () => {
      try {
        setLoading(true);
        setError('');

        let response;
        if (isAuthenticated) {
          try {
            response = await animeService.getPersonalizedRecommendations({ page, limit: 25 });
            if (isMounted) {
              setPersonalized(Boolean(response?.personalized));
              setTopGenres(Array.isArray(response?.topGenres) ? response.topGenres : []);
            }
          } catch (personalErr) {
            console.warn('Personalized recommendations unavailable, falling back to top anime:', personalErr);
            response = await animeService.getTopAnime({ page, limit: 25 });
            if (isMounted) {
              setPersonalized(false);
              setTopGenres([]);
            }
          }
        } else {
          response = await animeService.getTopAnime({ page, limit: 25 });
          if (isMounted) {
            setPersonalized(false);
            setTopGenres([]);
          }
        }

        if (!isMounted) return;
        if (response?.success && response?.data) {
          const items = response.data;
          if (page === 1) {
            setRecommendations(items);
          } else {
            setRecommendations(prev => {
              const seen = new Set(prev.map(x => x.malId ?? x.mal_id ?? x._id));
              return [...prev, ...items.filter(x => !seen.has(x.malId ?? x.mal_id ?? x._id))];
            });
          }
          setHasNextPage(Boolean(response.pagination?.has_next_page ?? response.pagination?.hasNextPage));
        }
      } catch (err) {
        if (!isMounted) return;
        console.error('Error fetching recommendations:', err);
        setError('Failed to load recommendations. Please try again.');
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchRecommendations();
    return () => {
      isMounted = false;
    };
  }, [page, retryCount, isAuthenticated, authLoading]);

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
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/35 to-transparent" />
          <div className="absolute -top-24 -left-16 w-72 h-72 bg-primary/10 rounded-full blur-[120px] pointer-events-none" />
          <div className="absolute -bottom-24 right-0 w-64 h-64 bg-secondary/10 rounded-full blur-[120px] pointer-events-none" />
          <div className="relative flex flex-col gap-4">
            <div className="flex items-start gap-4">
              <div className="p-2.5 rounded-xl bg-primary/20 text-primary border border-primary/20 shrink-0">
                <SparklesIcon className="w-6 h-6" />
              </div>
              <div>
                <h1 className="font-display font-black tracking-tight text-3xl sm:text-4xl text-white">
                  Recommended for You
                </h1>
                <p className="text-gray-400 text-sm sm:text-base mt-1">
                  {personalized
                    ? 'Personalized picks tailored from your watchlist and favorites'
                    : 'Curated picks based on popular and top-rated anime'}
                </p>
              </div>
            </div>

            {personalized && topGenres.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-gray-400 mr-1">
                  Based on your top genres:
                </span>
                {topGenres.map((genre) => (
                  <span
                    key={genre}
                    className="inline-flex items-center px-3 py-1 rounded-full bg-[#141728]/60 backdrop-blur-xl border border-primary/30 text-primary text-xs font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                  >
                    {genre}
                  </span>
                ))}
              </div>
            )}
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
            <AnimeGrid anime={recommendations} loading={false} columns={5} />

            {hasNextPage && !loading && recommendations.length > 0 && (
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

            {loading && page > 1 && (
              <div className="mt-10 text-center">
                <div className="inline-block w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default Recommendations;
