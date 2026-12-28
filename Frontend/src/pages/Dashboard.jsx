import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { watchlistService } from '../services/watchlistService';
import { animeService } from '../services/animeService';
import AnimeCard from '../components/AnimeCard';
import Carousel from '../components/Carousel';
import SectionHeader from '../components/SectionHeader';
import Loader from '../components/Loader';
import StatsCharts from '../components/StatsCharts';
import { Link } from 'react-router-dom';

const Dashboard = () => {
  const { user } = useAuth();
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

  return (
    <div className="relative min-h-screen py-12 overflow-hidden bg-dark-100">
      {/* Ambient Neon Glow */}
      <div className="absolute -top-24 left-1/4 w-96 h-96 bg-primary/10 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute top-32 right-1/4 w-96 h-96 bg-secondary/10 rounded-full blur-[140px] pointer-events-none" />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Welcome Header */}
        <div className="mb-10 bg-[#141728]/60 backdrop-blur-xl border border-white/[0.12] rounded-2xl p-6 sm:p-8 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] relative overflow-hidden">
          <div className="absolute top-0 inset-x-10 h-[1px] bg-gradient-to-r from-transparent via-primary/35 to-transparent pointer-events-none" />
          <div className="absolute inset-0 bg-[radial-gradient(#ffffff0d_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none" />
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-3xl md:text-4xl font-display font-black tracking-tight text-white mb-2">
                Welcome back, <span className="text-gradient">{user?.username}</span>!
              </h1>
              <p className="text-gray-400 text-sm">Here&apos;s what&apos;s happening with your anime</p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Link
                to="/lists"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-gray-200 hover:text-white font-semibold text-sm backdrop-blur-md border border-white/10 hover:border-white/25 transition-all duration-200"
              >
                Custom Lists
              </Link>
              <Link
                to="/watchlist"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-gray-200 hover:text-white font-semibold text-sm backdrop-blur-md border border-white/10 hover:border-white/25 transition-all duration-200"
              >
                My Watchlist →
              </Link>
            </div>
          </div>
        </div>

        {/* Stats Overview */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-12">
          <div className="bg-[#141728]/60 backdrop-blur-xl bg-gradient-to-br from-emerald-500/15 to-transparent border border-white/[0.12] hover:border-emerald-500/30 rounded-2xl p-6 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] transition-all duration-200">
            <div className="text-3xl font-display font-black text-emerald-400 mb-1">{stats?.completed || 0}</div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Completed</p>
          </div>
          <div className="bg-[#141728]/60 backdrop-blur-xl bg-gradient-to-br from-primary/15 to-transparent border border-white/[0.12] hover:border-primary/30 rounded-2xl p-6 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] transition-all duration-200">
            <div className="text-3xl font-display font-black text-primary mb-1">{stats?.watching || 0}</div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Watching</p>
          </div>
          <div className="bg-[#141728]/60 backdrop-blur-xl bg-gradient-to-br from-secondary/15 to-transparent border border-white/[0.12] hover:border-secondary/30 rounded-2xl p-6 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] transition-all duration-200">
            <div className="text-3xl font-display font-black text-secondary mb-1">{stats?.planToWatch || 0}</div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Plan to Watch</p>
          </div>
          <div className="bg-[#141728]/60 backdrop-blur-xl bg-gradient-to-br from-amber-500/15 to-transparent border border-white/[0.12] hover:border-amber-500/30 rounded-2xl p-6 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] transition-all duration-200">
            <div className="text-3xl font-display font-black text-amber-400 mb-1">
              {stats?.averageRating > 0 ? stats.averageRating : 'N/A'}
            </div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Avg Rating</p>
          </div>
        </div>

        {/* Stats Charts */}
        <StatsCharts stats={stats} />

        {/* Continue Watching */}
        {continueWatching.length > 0 && (
          <section className="mb-12">
            <SectionHeader
              title="Continue Watching"
              subtitle="Pick up where you left off"
              linkTo="/watchlist"
              linkText="View Watchlist"
            />
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-6">
              {continueWatching.slice(0, 5).map((item) => {
                const isMangaItem = Boolean(item.anime?.isManga || item.isManga);
                return (
                <div key={item._id}>
                  <AnimeCard
                    anime={item.anime}
                    type={isMangaItem ? 'manga' : 'anime'}
                  />
                  <div className="mt-2.5 bg-white/[0.04] backdrop-blur-sm border border-white/[0.11] rounded-xl p-2.5">
                    <div className="flex items-center justify-between text-[11px] font-medium text-gray-400 mb-1.5">
                      <span>{isMangaItem ? 'Chapter' : 'Episode'} {item.episodesWatched || 0}</span>
                      <span className="text-gray-300">{item.anime?.episodes || '?'}</span>
                    </div>
                    <div className="w-full bg-white/10 rounded-full h-1.5 overflow-hidden">
                      <div
                        className={`h-1.5 rounded-full transition-all duration-300 ${
                          isMangaItem
                            ? 'bg-gradient-to-r from-purple-500 to-purple-400'
                            : 'bg-gradient-to-r from-primary to-secondary'
                        }`}
                        style={{
                          width: `${
                            item.anime?.episodes > 0
                              ? Math.min(((item.episodesWatched || 0) / item.anime.episodes) * 100, 100)
                              : 0
                          }%`,
                        }}
                      ></div>
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Recently Completed */}
        {recentlyWatched.length > 0 && (
          <section className="mb-12">
            <SectionHeader
              title="Recently Completed"
              subtitle="Your finished anime"
            />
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



        {/* Empty State */}
        {continueWatching.length === 0 && recentlyWatched.length === 0 && (
          <div className="bg-[#141728]/60 backdrop-blur-xl border border-white/[0.12] rounded-3xl text-center py-16 px-6 mb-12 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)]">
            <div className="text-6xl mb-4">🍿</div>
            <h3 className="text-2xl font-display font-bold text-white mb-2">Your Dashboard is Empty</h3>
            <p className="text-gray-400 text-sm mb-6 max-w-md mx-auto">Start watching anime to see your activity, progress, and stats here</p>
            <Link
              to="/browse"
              className="inline-flex items-center gap-2 bg-gradient-to-r from-primary to-secondary text-white px-6 py-3 rounded-xl font-bold text-sm shadow-lg hover:shadow-glow-md hover:scale-105 active:scale-95 transition-all duration-200"
            >
              Explore Anime
            </Link>
          </div>
        )}

        {/* Recommendations */}
        {recommendations.length > 0 && (
          <section>
            <SectionHeader
              title="Recommended for You"
              subtitle="Based on your preferences"
              linkTo="/browse"
            />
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
