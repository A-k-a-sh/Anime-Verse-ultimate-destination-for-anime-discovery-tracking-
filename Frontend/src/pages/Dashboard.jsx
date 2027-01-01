import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { watchlistService } from '../services/watchlistService';
import { animeService } from '../services/animeService';
import AnimeCard from '../components/AnimeCard';
import Carousel from '../components/Carousel';
import Loader from '../components/Loader';
import StatsCharts from '../components/StatsCharts';
import { FilmIcon } from '@heroicons/react/24/outline';

const Dashboard = () => {
  const [recentlyWatched, setRecentlyWatched] = useState([]);
  const [continueWatching, setContinueWatching] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);

      const [statsOutcome, watchingOutcome, completedOutcome, recsOutcome] =
        await Promise.allSettled([
          watchlistService.getStats(),
          watchlistService.getWatchlist({ status: 'watching', limit: 10 }),
          watchlistService.getWatchlist({ status: 'completed', limit: 10 }),
          animeService.getTopAnime({ limit: 10 }),
        ]);

      if (statsOutcome.status === 'fulfilled') {
        setStats(statsOutcome.value?.data || null);
      } else {
        console.error('Error fetching dashboard stats:', statsOutcome.reason);
      }

      if (watchingOutcome.status === 'fulfilled') {
        setContinueWatching(watchingOutcome.value?.data || []);
      } else {
        console.error('Error fetching continue watching:', watchingOutcome.reason);
      }

      if (completedOutcome.status === 'fulfilled') {
        setRecentlyWatched(completedOutcome.value?.data || []);
      } else {
        console.error('Error fetching recently completed:', completedOutcome.reason);
      }

      if (recsOutcome.status === 'fulfilled') {
        setRecommendations(recsOutcome.value?.data || []);
      } else {
        console.error('Error fetching recommendations:', recsOutcome.reason);
      }
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <Loader fullScreen />;

  const statItems = [
    { label: 'Completed', value: stats?.completed || 0 },
    { label: 'Watching', value: stats?.watching || 0 },
    { label: 'Plan to watch', value: stats?.planToWatch || 0 },
    {
      label: 'Average rating',
      value: stats?.averageRating > 0 ? parseFloat(stats.averageRating).toFixed(1) : '—',
    },
  ];

  return (
    <div className="min-h-screen bg-[#0d0d0f] text-[#f4f4f5] pt-6 sm:pt-8 pb-24">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
        {/* Clean Editorial Header */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl sm:text-4xl font-display font-medium tracking-[-0.025em] text-[#f4f4f5]">
              Dashboard
            </h1>
            <p className="text-[#8c8c96] text-sm mt-1">
              Recent progress and library overview
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              to="/lists"
              className="h-9 inline-flex items-center px-3.5 rounded-lg bg-[#19191d] hover:bg-[#24242a] text-[#d4d4d9] hover:text-[#f4f4f5] font-medium text-xs transition-colors"
            >
              Custom lists
            </Link>
            <Link
              to="/watchlist"
              className="h-9 inline-flex items-center px-4 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] font-semibold text-xs transition-colors"
            >
              Watchlist
            </Link>
          </div>
        </header>

        {/* Continue Watching — Primary Action Band */}
        {continueWatching.length > 0 && (
          <section>
            <div className="flex items-baseline justify-between mb-5">
              <h2 className="text-xl font-display font-medium text-[#f4f4f5]">
                Continue watching
              </h2>
              <Link
                to="/watchlist"
                className="text-xs font-medium text-[#8c8c96] hover:text-[#f4f4f5] transition-colors"
              >
                View all
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-5">
              {continueWatching.slice(0, 5).map((item) => {
                const media = item.anime || {};
                const isMangaItem = Boolean(media.isManga || item.isManga);
                const malId = media.malId || item.malId;
                const watched = item.episodesWatched || 0;
                const total = media.episodes || 0;
                const nextNum = Math.max(1, watched + 1);
                const pct = total > 0 ? Math.min((watched / total) * 100, 100) : 0;

                return (
                  <Link
                    key={item._id}
                    to={isMangaItem ? `/read/${malId}/${nextNum}` : `/watch/${malId}/${nextNum}`}
                    className="group flex flex-col"
                  >
                    <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#16161a]">
                      <img
                        src={media.imageUrl || 'https://via.placeholder.com/300x450'}
                        alt={media.title || 'Title'}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-x-0 bottom-0 h-1 bg-white/15">
                        <div
                          className="h-full"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: isMangaItem ? '#a78bfa' : '#ff6b6b',
                          }}
                        />
                      </div>
                    </div>

                    <p
                      className={`mt-2.5 text-sm font-medium text-[#f4f4f5] truncate transition-colors ${
                        isMangaItem ? 'group-hover:text-[#a78bfa]' : 'group-hover:text-[#ff6b6b]'
                      }`}
                    >
                      {media.title || 'Unknown Title'}
                    </p>
                    <p className="text-xs text-[#8c8c96] font-mono tabular-nums mt-0.5">
                      {isMangaItem ? `Ch ${watched}` : `Ep ${watched}`}
                      {total > 0 ? ` / ${total}` : ''}
                    </p>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* Empty State */}
        {continueWatching.length === 0 && recentlyWatched.length === 0 && (
          <div className="text-center py-20 px-6">
            <FilmIcon className="w-8 h-8 text-[#52525b] mx-auto mb-3" />
            <h3 className="text-xl font-display font-medium text-[#f4f4f5] mb-1.5">
              Your dashboard is empty
            </h3>
            <p className="text-[#8c8c96] text-sm mb-6 max-w-md mx-auto">
              Start watching anime or reading manga to see your progress and stats here.
            </p>
            <Link
              to="/browse"
              className="h-10 inline-flex items-center px-5 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] font-semibold text-sm transition-colors"
            >
              Explore anime
            </Link>
          </div>
        )}

        {/* Open Stats Row */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-y-6 gap-x-8">
          {statItems.map((item) => (
            <div key={item.label}>
              <p className="text-xs text-[#8c8c96] mb-1">{item.label}</p>
              <p className="text-3xl font-display font-medium text-[#f4f4f5] tabular-nums leading-none">
                {item.value}
              </p>
            </div>
          ))}
        </section>

        {/* Charts */}
        <StatsCharts stats={stats} />

        {/* Recently Completed */}
        {recentlyWatched.length > 0 && (
          <section>
            <div className="flex items-baseline justify-between mb-5">
              <h2 className="text-xl font-display font-medium text-[#f4f4f5]">
                Recently completed
              </h2>
              <Link
                to="/watchlist?tab=completed"
                className="text-xs font-medium text-[#8c8c96] hover:text-[#f4f4f5] transition-colors"
              >
                View all
              </Link>
            </div>
            <Carousel
              items={recentlyWatched}
              slidesToShow={5}
              renderItem={(item) => (
                <AnimeCard
                  anime={item.anime}
                  type={item.anime?.isManga || item.isManga ? 'manga' : 'anime'}
                />
              )}
            />
          </section>
        )}

        {/* Recommendations */}
        {recommendations.length > 0 && (
          <section>
            <div className="flex items-baseline justify-between mb-5">
              <h2 className="text-xl font-display font-medium text-[#f4f4f5]">
                Top anime
              </h2>
              <Link
                to="/browse"
                className="text-xs font-medium text-[#8c8c96] hover:text-[#f4f4f5] transition-colors"
              >
                Browse all
              </Link>
            </div>
            <Carousel
              items={recommendations}
              slidesToShow={5}
              renderItem={(anime) => <AnimeCard anime={anime} />}
            />
          </section>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
