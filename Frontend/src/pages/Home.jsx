import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { animeService } from '../services/animeService';
import { mangaService } from '../services/mangaService';
import { watchStorage } from '../utils/watchStorage';
import { readStorage } from '../utils/readStorage';
import {
  PlayIcon,
  StarIcon,
  XMarkIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ArrowRightIcon,
} from '@heroicons/react/24/solid';
import { BookOpenIcon } from '@heroicons/react/24/outline';

const GENRE_CHIPS = [
  'Action',
  'Fantasy',
  'Romance',
  'Supernatural',
  'Comedy',
  'Sci-Fi',
  'Drama',
  'Adventure',
  'Mystery',
  'Sports',
  'Slice of Life',
];

const DISCOVERY_TABS = [
  { id: 'airing', label: 'Airing', href: '/browse?status=airing' },
  { id: 'trending', label: 'Trending', href: '/browse?sort=popularity_desc' },
  { id: 'top', label: 'Top rated', href: '/browse?sort=score_desc' },
];

const isNotAdult = (item) => {
  if (!item) return false;
  const genres = item.genres || [];
  const genreNames = genres.map((g) =>
    (typeof g === 'string' ? g : g?.name || g?.title || '').toLowerCase()
  );
  if (genreNames.some((g) => g.includes('hentai') || g.includes('erotica'))) return false;
  if (
    typeof item.rating === 'string' &&
    (item.rating.includes('Rx') || item.rating.toLowerCase().includes('hentai'))
  ) {
    return false;
  }
  return true;
};

const cleanSynopsis = (text, maxLength = 150) => {
  if (!text) return '';
  const stripped = text.replace(/<[^>]*>?/gm, '').trim();
  if (stripped.length <= maxLength) return stripped;
  return `${stripped.slice(0, maxLength).trim()}…`;
};

const HOME_ACTIVE_TAB_KEY = 'animeverse_home_active_tab';
const VALID_HOME_TABS = new Set(['airing', 'trending', 'top']);

const getStoredHomeTab = () => {
  try {
    const saved = sessionStorage.getItem(HOME_ACTIVE_TAB_KEY);
    return VALID_HOME_TABS.has(saved) ? saved : 'airing';
  } catch {
    return 'airing';
  }
};

const PosterCard = ({ to, imageUrl, title, meta, score, rank, badge, accent = 'anime' }) => {
  const hoverTitleClass =
    accent === 'manga' ? 'group-hover:text-[#a78bfa]' : 'group-hover:text-[#ff6b6b]';

  return (
    <Link to={to} className="group block min-w-0">
      <div className="relative aspect-[2/3] rounded-lg overflow-hidden bg-[#19191d] mb-2.5">
        <img
          src={imageUrl}
          alt={title}
          loading="lazy"
          className="w-full h-full object-cover"
        />

        {/* Subtle bottom scrim only when showing hover play icon */}
        <div className="absolute inset-0 bg-[#0d0d0f]/35 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center">
          <span className="w-10 h-10 rounded-full bg-[#f4f4f5] text-[#0d0d0f] flex items-center justify-center">
            {accent === 'manga' ? (
              <BookOpenIcon className="w-4 h-4" />
            ) : (
              <PlayIcon className="w-4 h-4 ml-0.5" />
            )}
          </span>
        </div>

        {/* Quiet rank tag (top-left) */}
        {rank != null && (
          <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-[#0d0d0f]/80 text-[11px] font-mono tabular-nums text-[#f4f4f5]">
            #{rank}
          </span>
        )}

        {/* Quiet score tag (top-right) */}
        {score && (
          <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-[#0d0d0f]/80 text-[11px] font-mono tabular-nums text-[#f4f4f5] inline-flex items-center gap-1">
            <StarIcon
              className={`w-3 h-3 ${accent === 'manga' ? 'text-[#a78bfa]' : 'text-[#ff6b6b]'}`}
            />
            {Number(score).toFixed(1)}
          </span>
        )}

        {/* Quiet episode / chapter count (bottom-left) */}
        {badge && (
          <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-[#0d0d0f]/80 text-[11px] font-mono tabular-nums text-[#d4d4d9]">
            {badge}
          </span>
        )}
      </div>

      <h3 className={`text-sm font-medium text-[#f4f4f5] truncate transition-colors ${hoverTitleClass}`}>
        {title}
      </h3>
      {meta && (
        <p className="text-xs text-[#8c8c96] truncate mt-0.5 tabular-nums">{meta}</p>
      )}
    </Link>
  );
};

const Home = () => {
  const [spotlightAnime, setSpotlightAnime] = useState([]);
  const [currentSpotlight, setCurrentSpotlight] = useState(0);
  const [isSpotlightPaused, setIsSpotlightPaused] = useState(false);
  const [trendingAnime, setTrendingAnime] = useState([]);
  const [latestAnime, setLatestAnime] = useState([]);
  const [topAnime, setTopAnime] = useState([]);
  const [trendingManga, setTrendingManga] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingManga, setLoadingManga] = useState(true);

  const [continueWatchingList, setContinueWatchingList] = useState([]);
  const [continueReadingList, setContinueReadingList] = useState([]);
  const [activeTab, setActiveTab] = useState(getStoredHomeTab);

  useEffect(() => {
    try {
      sessionStorage.setItem(HOME_ACTIVE_TAB_KEY, activeTab);
    } catch {
      // Ignore sessionStorage errors
    }
  }, [activeTab]);

  useEffect(() => {
    setContinueWatchingList(watchStorage.getHistory());
    setContinueReadingList(readStorage.getHistory());
  }, []);

  const handleRemoveHistory = (e, malId) => {
    e.preventDefault();
    e.stopPropagation();
    setContinueWatchingList(watchStorage.removeFromHistory(malId));
  };

  const handleClearHistory = () => {
    watchStorage.clearHistory();
    setContinueWatchingList([]);
  };

  const handleRemoveReadHistory = (e, malId) => {
    e.preventDefault();
    e.stopPropagation();
    setContinueReadingList(readStorage.removeFromHistory(malId));
  };

  const handleClearReadHistory = () => {
    readStorage.clearHistory();
    setContinueReadingList([]);
  };

  useEffect(() => {
    const fetchHomeData = async () => {
      try {
        setLoading(true);
        const [topOutcome, trendingOutcome, latestOutcome] = await Promise.allSettled([
          animeService.getTopAnime({ limit: 30 }),
          animeService.getTrendingAnime({ limit: 12 }),
          animeService.getAiringAnime({ limit: 18 }),
        ]);

        if (topOutcome.status === 'fulfilled' && topOutcome.value?.success && topOutcome.value?.data) {
          const safeTop = topOutcome.value.data.filter(isNotAdult);
          setTopAnime(safeTop);
          setSpotlightAnime(safeTop.slice(0, 5));
        } else if (topOutcome.status === 'rejected') {
          console.error('Error fetching top anime:', topOutcome.reason);
        }

        if (
          trendingOutcome.status === 'fulfilled' &&
          trendingOutcome.value?.success &&
          trendingOutcome.value?.data
        ) {
          setTrendingAnime(trendingOutcome.value.data.filter(isNotAdult));
        } else if (trendingOutcome.status === 'rejected') {
          console.error('Error fetching trending anime:', trendingOutcome.reason);
        }

        if (
          latestOutcome.status === 'fulfilled' &&
          latestOutcome.value?.success &&
          latestOutcome.value?.data
        ) {
          setLatestAnime(latestOutcome.value.data.filter(isNotAdult));
        } else if (latestOutcome.status === 'rejected') {
          console.error('Error fetching airing anime:', latestOutcome.reason);
        }
      } catch (error) {
        console.error('Error fetching home data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchHomeData();
  }, []);

  useEffect(() => {
    const fetchManga = async () => {
      try {
        setLoadingManga(true);
        const res = await mangaService.getTrending({ limit: 12 });
        if (res?.success && Array.isArray(res.data)) {
          setTrendingManga(res.data.filter(isNotAdult));
        }
      } catch (err) {
        console.warn('Could not load trending manga for home:', err);
      } finally {
        setLoadingManga(false);
      }
    };

    fetchManga();
  }, []);

  useEffect(() => {
    if (spotlightAnime.length === 0 || isSpotlightPaused) return;
    const interval = setInterval(() => {
      setCurrentSpotlight((prev) => (prev + 1) % spotlightAnime.length);
    }, 6000);
    return () => clearInterval(interval);
  }, [spotlightAnime.length, isSpotlightPaused]);

  const currentAnime = spotlightAnime[currentSpotlight] || {};
  const currentBanner = currentAnime.bannerImage || currentAnime.imageUrl;

  const activeShelfData = useMemo(() => {
    if (activeTab === 'airing') return latestAnime.slice(0, 12);
    if (activeTab === 'trending') return trendingAnime.slice(0, 12);
    return topAnime.slice(0, 12);
  }, [activeTab, latestAnime, trendingAnime, topAnime]);

  const activeTabLink = useMemo(() => {
    const found = DISCOVERY_TABS.find((t) => t.id === activeTab);
    return found ? found.href : '/browse';
  }, [activeTab]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0d0d0f] pt-6 sm:pt-8 pb-20">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-8 aspect-[16/9] rounded-xl bg-[#141417]" />
            <div className="lg:col-span-4 space-y-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-12 rounded-lg bg-[#141417]" />
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="aspect-[2/3] rounded-lg bg-[#141417]" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0d0d0f] text-[#f4f4f5] pt-4 sm:pt-6 pb-20">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 space-y-14">
        {/* 1. Spotlight + Top 10 Trending Ledger */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Spotlight (8 cols) */}
          <div className="lg:col-span-8">
            {spotlightAnime.length > 0 && (
              <div
                onMouseEnter={() => setIsSpotlightPaused(true)}
                onMouseLeave={() => setIsSpotlightPaused(false)}
                className="relative aspect-[16/10] sm:aspect-[16/9] rounded-xl overflow-hidden bg-[#141417] group"
              >
                <AnimatePresence initial={false}>
                  <motion.div
                    key={`banner-${currentAnime.malId || currentSpotlight}`}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-0 bg-cover bg-center"
                    style={{ backgroundImage: `url(${currentBanner})` }}
                  >
                    {/* Localized bottom & left scrims — keeps upper-right artwork bright while guaranteeing text contrast on white/bright banners */}
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background:
                          'linear-gradient(to top, rgba(13,13,15,0.96) 0%, rgba(13,13,15,0.78) 28%, rgba(13,13,15,0.34) 55%, transparent 78%)',
                      }}
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background:
                          'linear-gradient(to right, rgba(13,13,15,0.92) 0%, rgba(13,13,15,0.68) 38%, rgba(13,13,15,0.22) 62%, transparent 82%)',
                      }}
                    />
                  </motion.div>
                </AnimatePresence>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={`content-${currentAnime.malId || currentSpotlight}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                    className="relative h-full flex flex-col justify-end p-5 sm:p-8 lg:p-10 z-10"
                  >
                    {/* Quiet meta line */}
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#d4d4d9] mb-2.5 tabular-nums">
                      <span className="text-[#ff6b6b] font-medium">
                        Spotlight {currentSpotlight + 1}
                      </span>
                      {currentAnime.score && (
                        <>
                          <span className="text-[#8c8c96]">·</span>
                          <span className="inline-flex items-center gap-1 text-[#f4f4f5]">
                            <StarIcon className="w-3.5 h-3.5 text-[#ff6b6b]" />
                            {Number(currentAnime.score).toFixed(1)}
                          </span>
                        </>
                      )}
                      {currentAnime.type && (
                        <>
                          <span className="text-[#8c8c96]">·</span>
                          <span>{currentAnime.type}</span>
                        </>
                      )}
                      {currentAnime.year && (
                        <>
                          <span className="text-[#8c8c96]">·</span>
                          <span>{currentAnime.year}</span>
                        </>
                      )}
                      {currentAnime.episodes && (
                        <>
                          <span className="text-[#8c8c96]">·</span>
                          <span>{currentAnime.episodes} ep</span>
                        </>
                      )}
                    </div>

                    <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight text-[#f4f4f5] mb-2.5 line-clamp-2 max-w-xl">
                      {currentAnime.title || currentAnime.titleEnglish}
                    </h1>

                    {currentAnime.synopsis && (
                      <p className="text-[#d4d4d9] text-sm mb-6 line-clamp-2 max-w-lg leading-relaxed hidden sm:block">
                        {cleanSynopsis(currentAnime.synopsis, 145)}
                      </p>
                    )}

                    <div className="flex items-center gap-3">
                      <Link
                        to={`/watch/${currentAnime.malId}/1`}
                        className="inline-flex items-center gap-2 bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] px-5 py-2.5 rounded-lg text-sm font-medium transition-colors"
                      >
                        <PlayIcon className="w-4 h-4" />
                        <span>Watch now</span>
                      </Link>
                      <Link
                        to={`/anime/${currentAnime.malId}`}
                        className="inline-flex items-center gap-1.5 bg-[#0d0d0f]/55 hover:bg-[#0d0d0f]/80 text-[#f4f4f5] border border-white/15 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors"
                      >
                        <span>Details</span>
                      </Link>
                    </div>
                  </motion.div>
                </AnimatePresence>

                {/* Hover prev/next */}
                <button
                  type="button"
                  onClick={() =>
                    setCurrentSpotlight(
                      (prev) => (prev - 1 + spotlightAnime.length) % spotlightAnime.length
                    )
                  }
                  className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-[#0d0d0f]/70 hover:bg-[#0d0d0f]/90 text-[#f4f4f5] opacity-0 group-hover:opacity-100 transition-opacity z-20 cursor-pointer"
                  aria-label="Previous spotlight"
                >
                  <ChevronLeftIcon className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCurrentSpotlight((prev) => (prev + 1) % spotlightAnime.length)
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-[#0d0d0f]/70 hover:bg-[#0d0d0f]/90 text-[#f4f4f5] opacity-0 group-hover:opacity-100 transition-opacity z-20 cursor-pointer"
                  aria-label="Next spotlight"
                >
                  <ChevronRightIcon className="w-4 h-4" />
                </button>

                {/* Slide progress indicators */}
                <div className="absolute bottom-6 right-6 flex items-center gap-1.5 z-20">
                  {spotlightAnime.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setCurrentSpotlight(idx)}
                      className={`h-1 rounded-full transition-[width,background-color] duration-300 cursor-pointer ${
                        idx === currentSpotlight
                          ? 'w-6 bg-[#f4f4f5]'
                          : 'w-2 bg-white/35 hover:bg-white/60'
                      }`}
                      aria-label={`Show slide ${idx + 1}`}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Top 10 Trending Open Hairline Ledger (4 cols) */}
          <aside className="lg:col-span-4 min-w-0">
            <div className="flex items-baseline justify-between mb-3">
              <h2 className="text-lg font-medium text-[#f4f4f5]">Top 10 trending</h2>
              <Link
                to="/browse?sort=popularity_desc"
                className="text-xs text-[#8c8c96] hover:text-[#f4f4f5] transition-colors"
              >
                View all
              </Link>
            </div>

            <div className="divide-y divide-white/[0.06] max-h-[460px] overflow-y-auto scrollbar-thin pr-1">
              {trendingAnime.slice(0, 10).map((anime, index) => (
                <Link
                  key={anime.malId}
                  to={`/anime/${anime.malId}`}
                  className="flex items-center gap-3.5 py-2.5 group transition-colors hover:bg-[#141417]/70 px-1.5 -mx-1.5 rounded-lg"
                >
                  <span
                    className={`w-6 text-xs font-mono tabular-nums text-right shrink-0 ${
                      index < 3 ? 'text-[#ff6b6b] font-medium' : 'text-[#8c8c96]'
                    }`}
                  >
                    {String(index + 1).padStart(2, '0')}
                  </span>

                  <img
                    src={anime.imageUrl}
                    alt={anime.title}
                    loading="lazy"
                    className="w-10 h-14 object-cover rounded shrink-0 bg-[#19191d]"
                  />

                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-medium text-[#f4f4f5] truncate group-hover:text-[#ff6b6b] transition-colors">
                      {anime.title || anime.titleEnglish}
                    </h3>
                    <div className="flex items-center gap-2 mt-0.5 text-xs text-[#8c8c96] tabular-nums">
                      {anime.score && (
                        <span className="inline-flex items-center gap-1 text-[#b4b4bc]">
                          <StarIcon className="w-3 h-3 text-[#ff6b6b]" />
                          {Number(anime.score).toFixed(1)}
                        </span>
                      )}
                      <span>{anime.type || 'TV'}</span>
                      {anime.year && <span>{anime.year}</span>}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </aside>
        </section>

        {/* 2. Quick Genre Discovery Strip */}
        <section aria-label="Browse by genre" className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-1">
          {GENRE_CHIPS.map((genre) => (
            <Link
              key={genre}
              to={`/browse?genre=${encodeURIComponent(genre)}`}
              className="px-3.5 py-1.5 rounded-lg bg-[#141417] hover:bg-[#1f1f24] text-[#b4b4bc] hover:text-[#f4f4f5] text-sm shrink-0 transition-colors"
            >
              {genre}
            </Link>
          ))}
        </section>

        {/* 3. Continue Watching (localStorage) */}
        {continueWatchingList.length > 0 && (
          <section>
            <div className="flex items-baseline justify-between mb-5">
              <div className="flex items-baseline gap-2.5">
                <h2 className="text-xl font-medium text-[#f4f4f5]">Continue watching</h2>
                <span className="text-xs font-mono tabular-nums text-[#8c8c96]">
                  {continueWatchingList.length}
                </span>
              </div>
              <button
                type="button"
                onClick={handleClearHistory}
                className="text-xs text-[#8c8c96] hover:text-[#f4f4f5] transition-colors cursor-pointer"
              >
                Clear
              </button>
            </div>

            <div className="flex gap-5 overflow-x-auto scrollbar-thin pb-2">
              {continueWatchingList.map((item) => {
                const progressPct =
                  item.totalEpisodes && item.episode
                    ? Math.min(100, Math.round((item.episode / item.totalEpisodes) * 100))
                    : 0;

                return (
                  <div key={item.malId} className="group relative w-52 sm:w-56 shrink-0">
                    <Link
                      to={`/watch/${item.malId}/${item.episode}`}
                      className="block relative aspect-[16/10] rounded-lg overflow-hidden bg-[#19191d] mb-2.5"
                    >
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-[#0d0d0f]/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <span className="w-9 h-9 rounded-full bg-[#f4f4f5] text-[#0d0d0f] flex items-center justify-center">
                          <PlayIcon className="w-4 h-4 ml-0.5" />
                        </span>
                      </div>

                      <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-[#0d0d0f]/80 text-[11px] font-mono tabular-nums text-[#f4f4f5]">
                        Ep {item.episode}
                        {item.totalEpisodes ? ` / ${item.totalEpisodes}` : ''}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => handleRemoveHistory(e, item.malId)}
                        className="absolute top-2 right-2 p-1 rounded-full bg-[#0d0d0f]/75 hover:bg-[#ff6b6b] text-[#f4f4f5] opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        aria-label={`Remove ${item.title} from history`}
                      >
                        <XMarkIcon className="w-3.5 h-3.5" />
                      </button>

                      {progressPct > 0 && (
                        <div className="absolute inset-x-0 bottom-0 h-0.5 bg-white/15">
                          <div
                            className="h-full bg-[#ff6b6b]"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      )}
                    </Link>

                    <Link
                      to={`/watch/${item.malId}/${item.episode}`}
                      className="text-sm font-medium text-[#f4f4f5] truncate block group-hover:text-[#ff6b6b] transition-colors"
                      title={item.title}
                    >
                      {item.title}
                    </Link>
                    <Link
                      to={`/watch/${item.malId}/${item.episode}`}
                      className="inline-flex items-center gap-1 mt-0.5 text-xs text-[#8c8c96] hover:text-[#f4f4f5] transition-colors"
                    >
                      <span>Resume ep {item.episode}</span>
                      <ArrowRightIcon className="w-3 h-3" />
                    </Link>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 4. Explore Anime (Underline Tab Shelf) */}
        <section>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div className="flex items-center gap-6 border-b border-white/[0.08]">
              {DISCOVERY_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative pb-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'text-[#f4f4f5]'
                        : 'text-[#8c8c96] hover:text-[#d4d4d9]'
                    }`}
                  >
                    {tab.label}
                    {isActive && (
                      <span className="absolute inset-x-0 bottom-[-1px] h-[2px] bg-[#ff6b6b] rounded-full" />
                    )}
                  </button>
                );
              })}
            </div>

            <Link
              to={activeTabLink}
              className="text-xs text-[#b4b4bc] hover:text-[#f4f4f5] inline-flex items-center gap-1 transition-colors shrink-0"
            >
              <span>View all</span>
              <ArrowRightIcon className="w-3 h-3" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-5 gap-y-8">
            {activeShelfData.map((anime, index) => (
              <PosterCard
                key={anime.malId || index}
                to={`/anime/${anime.malId}`}
                imageUrl={anime.imageUrl}
                title={anime.title || anime.titleEnglish}
                score={anime.score}
                badge={anime.episodes ? `${anime.episodes} ep` : null}
                meta={[anime.type || 'TV', anime.year].filter(Boolean).join(' · ')}
              />
            ))}
          </div>
        </section>

        {/* 5. Continue Reading (localStorage) */}
        {continueReadingList.length > 0 && (
          <section>
            <div className="flex items-baseline justify-between mb-5">
              <div className="flex items-baseline gap-2.5">
                <h2 className="text-xl font-medium text-[#f4f4f5]">Continue reading</h2>
                <span className="text-xs font-mono tabular-nums text-[#8c8c96]">
                  {continueReadingList.length}
                </span>
              </div>
              <button
                type="button"
                onClick={handleClearReadHistory}
                className="text-xs text-[#8c8c96] hover:text-[#f4f4f5] transition-colors cursor-pointer"
              >
                Clear
              </button>
            </div>

            <div className="flex gap-5 overflow-x-auto scrollbar-thin pb-2">
              {continueReadingList.map((item) => {
                const progressPct =
                  item.totalChapters && item.chapter
                    ? Math.min(100, Math.round((item.chapter / item.totalChapters) * 100))
                    : 0;

                return (
                  <div key={item.malId} className="group relative w-40 sm:w-44 shrink-0">
                    <Link
                      to={`/read/${item.malId}/${item.chapter}`}
                      className="block relative aspect-[2/3] rounded-lg overflow-hidden bg-[#19191d] mb-2.5"
                    >
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-[#0d0d0f]/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <span className="w-9 h-9 rounded-full bg-[#f4f4f5] text-[#0d0d0f] flex items-center justify-center">
                          <BookOpenIcon className="w-4 h-4" />
                        </span>
                      </div>

                      <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-[#0d0d0f]/80 text-[11px] font-mono tabular-nums text-[#f4f4f5]">
                        Ch {item.chapter}
                        {item.totalChapters ? ` / ${item.totalChapters}` : ''}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => handleRemoveReadHistory(e, item.malId)}
                        className="absolute top-2 right-2 p-1 rounded-full bg-[#0d0d0f]/75 hover:bg-[#a78bfa] text-[#f4f4f5] opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        aria-label={`Remove ${item.title} from history`}
                      >
                        <XMarkIcon className="w-3.5 h-3.5" />
                      </button>

                      {progressPct > 0 && (
                        <div className="absolute inset-x-0 bottom-0 h-0.5 bg-white/15">
                          <div
                            className="h-full bg-[#a78bfa]"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      )}
                    </Link>

                    <Link
                      to={`/read/${item.malId}/${item.chapter}`}
                      className="text-sm font-medium text-[#f4f4f5] truncate block group-hover:text-[#a78bfa] transition-colors"
                      title={item.title}
                    >
                      {item.title}
                    </Link>
                    <Link
                      to={`/read/${item.malId}/${item.chapter}`}
                      className="inline-flex items-center gap-1 mt-0.5 text-xs text-[#8c8c96] hover:text-[#a78bfa] transition-colors"
                    >
                      <span>Resume ch {item.chapter}</span>
                      <ArrowRightIcon className="w-3 h-3" />
                    </Link>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 6. Trending Manga */}
        <section>
          <div className="flex items-baseline justify-between mb-5">
            <h2 className="text-xl font-medium text-[#f4f4f5]">Trending manga</h2>
            <Link
              to="/manga"
              className="text-xs text-[#a78bfa] hover:text-[#c4b5fd] inline-flex items-center gap-1 transition-colors"
            >
              <span>Explore manga</span>
              <ArrowRightIcon className="w-3 h-3" />
            </Link>
          </div>

          {loadingManga ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="aspect-[2/3] rounded-lg bg-[#141417]" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-x-5 gap-y-8">
              {trendingManga.slice(0, 6).map((manga) => (
                <PosterCard
                  key={manga.malId}
                  to={`/manga/${manga.malId}`}
                  imageUrl={manga.imageUrl}
                  title={manga.title || manga.titleEnglish}
                  score={manga.score}
                  badge={manga.chapters ? `${manga.chapters} ch` : null}
                  meta={manga.type || 'Manga'}
                  accent="manga"
                />
              ))}
            </div>
          )}
        </section>

        {/* 7. All-Time Top Anime */}
        {topAnime.length > 0 && (
          <section>
            <div className="flex items-baseline justify-between mb-5">
              <h2 className="text-xl font-medium text-[#f4f4f5]">All-time top anime</h2>
              <Link
                to="/anime/top"
                className="text-xs text-[#b4b4bc] hover:text-[#f4f4f5] inline-flex items-center gap-1 transition-colors"
              >
                <span>View top 100</span>
                <ArrowRightIcon className="w-3 h-3" />
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-5 gap-y-8">
              {topAnime.slice(0, 18).map((anime, index) => (
                <PosterCard
                  key={anime.malId}
                  to={`/anime/${anime.malId}`}
                  imageUrl={anime.imageUrl}
                  title={anime.title || anime.titleEnglish}
                  score={anime.score}
                  rank={index + 1}
                  meta={[anime.type || 'TV', anime.year].filter(Boolean).join(' · ')}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

export default Home;
