import { useState, useEffect, useRef } from 'react';
import { useParams, Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { animeService } from '../services/animeService';
import { watchlistService } from '../services/watchlistService';
import { useAuth } from '../context/AuthContext';
import { watchStorage } from '../utils/watchStorage';
import InfoSidebar from '../components/InfoSidebar';
import RelatedSeasonsSection from '../components/RelatedSeasonsSection';
import ImageGallery from '../components/ImageGallery';
import CharacterCard from '../components/CharacterCard';
import Carousel from '../components/Carousel';
import AnimeCard from '../components/AnimeCard';
import Loader from '../components/Loader';
import AddToWatchlistModal from '../components/AddToWatchlistModal';
import AddToListButton from '../components/AddToListButton';
import RelatedPulsesSection from '../components/pulse/RelatedPulsesSection';
import ReviewsSection from '../components/ReviewsSection';
import { PlusIcon, ShareIcon, ChevronDownIcon, ChevronUpIcon, CheckIcon, ClockIcon, ArrowPathIcon } from '@heroicons/react/24/outline';
import { PlayIcon } from '@heroicons/react/24/solid';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { formatCountdownDetailed, isUpcomingAiring } from '../utils/countdown';

const VALID_COMMUNITY_TABS = ['reviews', 'pulses'];
const VALID_REVIEW_SOURCES = ['mal', 'animeverse'];

const AnimeDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const isAdmin = Boolean(user?.isAdmin);
  const [anime, setAnime] = useState(null);
  const [isRefreshingMeta, setIsRefreshingMeta] = useState(false);
  const [refreshNotice, setRefreshNotice] = useState(null);
  const refreshNoticeTimeoutRef = useRef(null);

  // Dynamic Browser Tab Title
  const animeTitle = anime?.title || anime?.titleEnglish || '';
  useDocumentTitle(animeTitle || 'Anime Details');
  const [characters, setCharacters] = useState([]);
  const [staff, setStaff] = useState([]);
  const [pictures, setPictures] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [relations, setRelations] = useState([]);
  const [loadingRelations, setLoadingRelations] = useState(true);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingCharacters, setLoadingCharacters] = useState(true);
  const [loadingStaff, setLoadingStaff] = useState(true);
  const [loadingRecommendations, setLoadingRecommendations] = useState(true);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [showFullSynopsis, setShowFullSynopsis] = useState(false);
  const [showStaff, setShowStaff] = useState(false);
  const rawCommunityTab = searchParams.get('tab');
  const communityTab = VALID_COMMUNITY_TABS.includes(rawCommunityTab) ? rawCommunityTab : 'reviews';
  const rawReviewSource = searchParams.get('source');
  const reviewSource = VALID_REVIEW_SOURCES.includes(rawReviewSource) ? rawReviewSource : 'mal';

  const setCommunityTab = (nextTab) => {
    const validTab = VALID_COMMUNITY_TABS.includes(nextTab) ? nextTab : 'reviews';
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (validTab === 'reviews') {
        next.delete('tab');
      } else {
        next.set('tab', validTab);
      }
      return next;
    }, { replace: true });
  };

  const setReviewSource = (nextSource) => {
    const validSource = VALID_REVIEW_SOURCES.includes(nextSource) ? nextSource : 'mal';
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (validSource === 'mal') {
        next.delete('source');
      } else {
        next.set('source', validSource);
      }
      return next;
    }, { replace: true });
  };
  const [showModal, setShowModal] = useState(false);
  const [showShareTooltip, setShowShareTooltip] = useState(false);
  const shareTimeoutRef = useRef(null);

  useEffect(() => {
    return () => {
      if (shareTimeoutRef.current) clearTimeout(shareTimeoutRef.current);
      if (refreshNoticeTimeoutRef.current) clearTimeout(refreshNoticeTimeoutRef.current);
    };
  }, []);

  const showRefreshNotice = (type, message) => {
    setRefreshNotice({ type, message });
    if (refreshNoticeTimeoutRef.current) clearTimeout(refreshNoticeTimeoutRef.current);
    refreshNoticeTimeoutRef.current = setTimeout(() => setRefreshNotice(null), 4000);
  };

  const handleAdminRefresh = async () => {
    if (!isAdmin || isRefreshingMeta) return;
    setIsRefreshingMeta(true);
    setRefreshNotice(null);
    try {
      const res = await animeService.refreshById(id, true);
      if (res?.data) {
        setAnime(res.data);
      }
      if (res?.extras) {
        const extras = res.extras;
        setCharacters(extras.characters || []);
        setStaff(extras.staff || []);
        setPictures(extras.pictures || []);
        setRelations(extras.relations || []);
        setRecommendations((extras.recommendations || []).slice(0, 10));
        setReviews((extras.reviews || []).slice(0, 5));
        setExtrasError(null);
      }
      showRefreshNotice('success', 'Metadata refreshed from AniList.');
    } catch (err) {
      const status = err?.response?.status;
      showRefreshNotice(
        'error',
        status === 429
          ? 'AniList rate limit reached. Try again shortly.'
          : (err?.response?.data?.message || 'Failed to refresh metadata.')
      );
    } finally {
      setIsRefreshingMeta(false);
    }
  };
  const [watchlistEntry, setWatchlistEntry] = useState(null);
  const [error, setError] = useState(null);
  const [extrasError, setExtrasError] = useState(null);
  const [retryCount, setRetryCount] = useState(0);
  const [, setCountdownTick] = useState(0);

  // Tick every 60s while there is an upcoming airing episode
  useEffect(() => {
    if (!isUpcomingAiring(anime?.nextAiringEpisode)) return undefined;
    const intervalId = setInterval(() => {
      setCountdownTick((t) => t + 1);
    }, 60000);
    return () => clearInterval(intervalId);
  }, [anime?.nextAiringEpisode?.airingAt]);

  const loadAnimeExtras = async (animeId, isActiveCheck = () => true) => {
    setExtrasError(null);
    setLoadingCharacters(true);
    setLoadingStaff(true);
    setLoadingRelations(true);
    setLoadingRecommendations(true);
    setLoadingReviews(true);

    try {
      const res = await animeService.getExtras(animeId);
      if (!isActiveCheck()) return;
      const extras = res?.data || {};
      setCharacters(extras.characters || []);
      setStaff(extras.staff || []);
      setPictures(extras.pictures || []);
      setRelations(extras.relations || []);
      setRecommendations((extras.recommendations || []).slice(0, 10));
      setReviews((extras.reviews || []).slice(0, 5));
    } catch (err) {
      if (!isActiveCheck()) return;
      const status = err?.response?.status;
      // 404 simply means AniList has no extras record for this title yet
      if (status === 404) return;
      setExtrasError({
        status,
        message: status === 429
          ? 'Extra details are temporarily rate-limited. Please wait a moment and retry.'
          : 'Could not load characters, staff, and reviews right now.'
      });
    } finally {
      if (isActiveCheck()) {
        setLoadingCharacters(false);
        setLoadingStaff(false);
        setLoadingRelations(false);
        setLoadingRecommendations(false);
        setLoadingReviews(false);
      }
    }
  };

  useEffect(() => {
    let isMounted = true;
    const fetchAnimeDetails = async () => {
      try {
        setLoading(true);
        setError(null);
        setExtrasError(null);
        setAnime(null);
        setCharacters([]);
        setStaff([]);
        setPictures([]);
        setRelations([]);
        setRecommendations([]);
        setReviews([]);

        // Fetch main anime data first
        let animeData;
        try {
          animeData = await animeService.getById(id);
        } catch (err) {
          if (!isMounted) return;
          setError({
            status: err?.response?.status || null,
            message: err?.response?.data?.message || err?.message || 'Unable to load anime details.',
          });
          setLoading(false);
          return;
        }
        if (!isMounted) return;
        setAnime(animeData.data);
        setLoading(false);

        // Fetch all sub-resources in 1 batched request (MongoDB SWR + 1 AniList query on miss)
        loadAnimeExtras(id, () => isMounted);
      } catch (error) {
        console.error('Error fetching anime details:', error);
        if (isMounted) setLoading(false);
      }
    };

    fetchAnimeDetails();
    return () => {
      isMounted = false;
    };
  }, [id, retryCount]);

  // Separate useEffect for watchlist status check
  useEffect(() => {
    let isMounted = true;
    const runCheck = async () => {
      if (!authLoading && isAuthenticated) {
        try {
          const entry = await watchlistService.checkInWatchlist(parseInt(id));
          if (isMounted) setWatchlistEntry(entry);
        } catch (error) {
          if (isMounted) console.error('Error checking watchlist:', error);
        }
      } else if (!authLoading && !isAuthenticated) {
        if (isMounted) setWatchlistEntry(null);
      }
    };
    runCheck();
    return () => {
      isMounted = false;
    };
  }, [id, isAuthenticated, authLoading]);

  // Scroll to hash anchor (e.g., #trailer) after page loads
  useEffect(() => {
    if (!loading && location.hash) {
      // Wait a bit for content to render, then scroll
      const timer = setTimeout(() => {
        const element = document.querySelector(location.hash);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [loading, location.hash]);

  const checkWatchlistStatus = async () => {
    try {
      const entry = await watchlistService.checkInWatchlist(parseInt(id));
      console.log('Watchlist check for malId:', parseInt(id), 'Result:', entry);
      setWatchlistEntry(entry);
    } catch (error) {
      console.error('Error checking watchlist:', error);
    }
  };

  const handleAddToList = () => {
    if (!isAuthenticated) {
      // Redirect to login with return URL
      navigate('/login', { state: { from: `/anime/${id}` } });
      return;
    }
    setShowModal(true);
  };

  if (loading) {
    return <Loader fullScreen />;
  }

  if (!anime) {
    const isNotFound = !error || error.status === 404;
    const isRateLimited = error?.status === 429;
    return (
      <div className="relative min-h-screen flex items-center justify-center px-4 overflow-hidden">
        <div className="w-96 h-96 bg-primary/10 rounded-full blur-[140px] pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
        <div className="relative overflow-hidden text-center max-w-md w-full bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] p-8 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)]">
          <div className="absolute top-0 inset-x-10 h-[1px] bg-gradient-to-r from-transparent via-primary/35 to-transparent pointer-events-none" />
          <div className="text-6xl mb-4">{isRateLimited ? '⏳' : isNotFound ? '😢' : '⚠️'}</div>
          <h2 className="text-2xl font-display font-bold text-white mb-2">
            {isRateLimited
              ? 'Too Many Requests'
              : isNotFound
              ? 'Anime Not Found'
              : 'Failed to Load Anime'}
          </h2>
          <p className="text-gray-400 text-sm mb-6">
            {isRateLimited
              ? "You've hit the request rate limit. Please wait a moment and try again."
              : isNotFound
              ? "The anime you're looking for doesn't exist."
              : error.message || "We couldn't load this page right now. Please try again."}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {!isNotFound && (
              <button
                type="button"
                onClick={() => setRetryCount((c) => c + 1)}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-primary to-secondary hover:shadow-glow-md text-white font-semibold text-sm transition-all hover:scale-105 active:scale-95 cursor-pointer"
              >
                Retry
              </button>
            )}
            <Link
              to="/browse"
              className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 backdrop-blur-md border border-white/15 text-white font-semibold text-sm transition-all"
            >
              Browse Anime →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const posterUrl = anime.imageUrl || anime.images?.jpg?.large_image_url || anime.images?.jpg?.image_url;
  const backdropUrl = anime.bannerImage || posterUrl;
  const trailerUrl = anime.trailerUrl || anime.trailer?.embed_url;
  const synopsis = anime.synopsis || 'No synopsis available.';
  const shouldTruncateSynopsis = synopsis.length > 300;

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: anime.title,
          text: `Check out ${anime.title} on AnimeVerse!`,
          url: url,
        });
      } catch (err) {
        console.log('Share canceled');
      }
    } else if (navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(url);
        setShowShareTooltip(true);
        if (shareTimeoutRef.current) clearTimeout(shareTimeoutRef.current);
        shareTimeoutRef.current = setTimeout(() => setShowShareTooltip(false), 2000);
      } catch (err) {
        console.warn('Failed to copy link:', err);
      }
    }
  };

  // Determine watch progress & target episode for "Watch Now" / "Continue"
  const isUpcoming = ['upcoming', 'not yet aired', 'not_yet_released'].includes(
    (anime?.status || '').toLowerCase()
  );
  const isMovie = anime?.type === 'Movie' || anime?.episodes === 1;
  const lastWatchedLocal = watchStorage.getLastWatched(id);
  const epFromWatchlist = watchlistEntry?.episodesWatched || 0;
  const totalEps = anime?.episodes || 0;
  const highestWatched = Math.max(lastWatchedLocal || 0, epFromWatchlist);

  let targetEpisode = 1;
  let watchButtonLabel = isMovie ? 'Watch Movie' : 'Watch Episode 1';

  if (isMovie) {
    targetEpisode = 1;
    watchButtonLabel = 'Watch Movie';
  } else if (highestWatched > 0) {
    if (totalEps > 0 && highestWatched >= totalEps) {
      targetEpisode = 1;
      watchButtonLabel = 'Re-watch (Ep 1)';
    } else {
      targetEpisode = highestWatched + 1;
      watchButtonLabel = `Continue Ep ${targetEpisode}`;
    }
  }

  return (
    <div className="relative min-h-screen overflow-x-clip">
      {/* Subtle Ambient Glow */}
      <div className="w-[28rem] h-[28rem] bg-primary/15 rounded-full blur-[150px] pointer-events-none absolute top-0 right-1/4 -z-10" />

      {/* Hero Header Section */}
      <div className="relative min-h-[420px] w-full overflow-hidden">
        {/* Background Image */}
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat scale-105"
          style={{ backgroundImage: `url(${backdropUrl})` }}
        >
          <div className="absolute inset-0 bg-gradient-to-r from-dark-100 via-dark-100/75 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-dark-100 via-dark-100/35 to-transparent" />
        </div>

        {/* Content Overlay */}
        <div className="relative h-full min-h-[420px] max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-end pb-10 pt-24">
          <div className="flex items-end gap-6 sm:gap-8 w-full">
            {/* Poster Thumbnail */}
            <div className="hidden md:block shrink-0 p-1.5 rounded-2xl bg-white/5 backdrop-blur-md border border-white/10 shadow-2xl">
              <img
                src={posterUrl}
                alt={anime.title}
                className="w-48 h-72 object-cover rounded-xl"
              />
            </div>

            {/* Title and Quick Stats */}
            <div className="flex-1 min-w-0 mb-1">
              <h1 className="text-3xl sm:text-4xl md:text-5xl font-display font-black tracking-tight text-white mb-2 drop-shadow-lg">
                {anime.title}
              </h1>
              {anime.titleRomaji && anime.titleRomaji.toLowerCase() !== (anime.title || '').toLowerCase() && (
                <p className="text-base md:text-lg text-gray-300/90 italic mb-1">{anime.titleRomaji}</p>
              )}
              {(anime.titleJapanese || anime.title_japanese) && (anime.titleJapanese || anime.title_japanese) !== anime.title && (
                <p className="text-sm text-gray-400 mb-4">{anime.titleJapanese || anime.title_japanese}</p>
              )}

              {/* Quick Stats Row */}
              <div className="flex flex-wrap items-center gap-2.5 mb-5">
                {anime.score && (
                  <div className="flex items-center gap-1.5 bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-full border border-yellow-400/30 text-sm">
                    <span className="text-yellow-400">⭐</span>
                    <span className="text-yellow-400 font-bold">{anime.score.toFixed(1)}</span>
                  </div>
                )}
                <span className="px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-gray-200 text-xs sm:text-sm font-medium">
                  📺 {anime.episodes || '?'} eps
                </span>
                <span className="px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-gray-200 text-xs sm:text-sm font-medium">
                  📅 {anime.year || 'N/A'}
                </span>
                {anime.status && (
                  <span className="px-3 py-1.5 rounded-full bg-primary/20 backdrop-blur-md border border-primary/30 text-primary text-xs sm:text-sm font-semibold">
                    {anime.status}
                  </span>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-3">
                {isUpcoming ? (
                  <button
                    type="button"
                    disabled
                    className="flex items-center gap-2 bg-white/[0.04] backdrop-blur-md text-gray-300 border border-white/[0.11] px-6 py-3 rounded-xl font-semibold text-sm cursor-not-allowed opacity-85"
                    title="This anime hasn't aired yet"
                  >
                    <span>{anime.year ? `Coming ${anime.year}` : 'Not Yet Aired'}</span>
                  </button>
                ) : (
                  <Link
                    to={`/watch/${id}/${targetEpisode}`}
                    className="inline-flex items-center gap-2 bg-gradient-to-r from-primary to-secondary text-white px-6 py-3 rounded-xl font-bold text-sm transition-all duration-200 hover:scale-105 active:scale-95 shadow-lg hover:shadow-glow-md"
                  >
                    <PlayIcon className="w-5 h-5 text-white" />
                    <span>{watchButtonLabel}</span>
                  </Link>
                )}

                <button 
                  onClick={handleAddToList}
                  className={`inline-flex items-center gap-2 px-5 py-3 rounded-xl font-semibold text-sm transition-all duration-200 hover:scale-105 active:scale-95 shadow-lg backdrop-blur-md border ${
                    watchlistEntry
                      ? watchlistEntry.status === 'watching'
                        ? 'bg-blue-500/85 hover:bg-blue-500 border-blue-400/40 text-white'
                        : watchlistEntry.status === 'completed'
                        ? 'bg-emerald-500/85 hover:bg-emerald-500 border-emerald-400/40 text-white'
                        : watchlistEntry.status === 'plan-to-watch'
                        ? 'bg-amber-500/85 hover:bg-amber-500 border-amber-400/40 text-white'
                        : 'bg-red-500/85 hover:bg-red-500 border-red-400/40 text-white'
                      : 'bg-white/10 hover:bg-white/15 text-white border-white/15 hover:border-white/25'
                  }`}
                >
                  {watchlistEntry ? (
                    <>
                      {watchlistEntry.status === 'watching' && (
                        <>
                          <span className="text-lg">👁️</span>
                          <span>Watching</span>
                        </>
                      )}
                      {watchlistEntry.status === 'completed' && (
                        <>
                          <CheckIcon className="w-5 h-5" />
                          <span>Completed</span>
                        </>
                      )}
                      {watchlistEntry.status === 'plan-to-watch' && (
                        <>
                          <span className="text-lg">📌</span>
                          <span>Plan to Watch</span>
                        </>
                      )}
                      {watchlistEntry.status === 'dropped' && (
                        <>
                          <span className="text-lg">💔</span>
                          <span>Dropped</span>
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      <PlusIcon className="w-5 h-5" />
                      <span>Add to List</span>
                    </>
                  )}
                </button>
                <AddToListButton
                  item={{
                    malId: parseInt(id),
                    isManga: false,
                    title: anime.titleEnglish || anime.title || anime.title_english,
                    imageUrl: anime.imageUrl || anime.images?.jpg?.large_image_url || anime.images?.jpg?.image_url,
                  }}
                />
                <div className="relative">
                  <button 
                    onClick={handleShare}
                    className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/15 backdrop-blur-md text-white px-4 py-3 rounded-xl text-sm font-semibold transition-all duration-200 border border-white/15 hover:border-white/25"
                  >
                    <ShareIcon className="w-5 h-5" />
                    <span>Share</span>
                  </button>
                  {showShareTooltip && (
                    <div className="absolute -top-11 left-1/2 transform -translate-x-1/2 bg-emerald-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold shadow-lg whitespace-nowrap flex items-center gap-1">
                      <CheckIcon className="w-4 h-4" />
                      Link copied!
                    </div>
                  )}
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={handleAdminRefresh}
                    disabled={isRefreshingMeta}
                    title="Admin: Force refresh metadata & extras from AniList"
                    className="inline-flex items-center gap-2 bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-60 disabled:cursor-wait backdrop-blur-md text-amber-200 hover:text-white px-4 py-3 rounded-xl text-sm font-semibold transition-all duration-200 border border-amber-400/30 hover:border-amber-300/50"
                  >
                    <ArrowPathIcon className={`w-4 h-4 ${isRefreshingMeta ? 'animate-spin' : ''}`} />
                    <span>{isRefreshingMeta ? 'Refreshing…' : 'Refresh'}</span>
                  </button>
                )}
              </div>
              {refreshNotice && (
                <div
                  className={`mt-3 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border backdrop-blur-md ${
                    refreshNotice.type === 'success'
                      ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200'
                      : 'bg-red-500/15 border-red-400/30 text-red-200'
                  }`}
                >
                  {refreshNotice.message}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Two-Column Layout */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column - Main Content */}
          <div className="lg:col-span-2 space-y-6">
            {/* Live Next Episode Countdown Banner */}
            {isUpcomingAiring(anime.nextAiringEpisode) && (
              <div className="relative overflow-hidden bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-primary/30 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/45 to-transparent" />
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-xl bg-primary/20 border border-primary/30 text-primary shrink-0">
                    <ClockIcon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wider text-primary font-semibold">
                      Next Episode
                    </p>
                    <p className="text-sm sm:text-base font-bold text-white truncate">
                      {anime.nextAiringEpisode.episode
                        ? `Episode ${anime.nextAiringEpisode.episode}`
                        : 'Upcoming Episode'}{' '}
                      <span className="font-normal text-gray-300">
                        airing in{' '}
                        <span className="font-semibold text-white">
                          {formatCountdownDetailed(anime.nextAiringEpisode.airingAt)}
                        </span>
                      </span>
                    </p>
                  </div>
                </div>
                <span className="text-xs font-medium text-gray-300 bg-white/[0.05] border border-white/[0.10] rounded-full px-3 py-1 whitespace-nowrap">
                  {new Date(anime.nextAiringEpisode.airingAt * 1000).toLocaleString(undefined, {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            )}

            {extrasError && (
              <div className="flex flex-wrap items-center justify-between gap-3 bg-amber-500/10 backdrop-blur-md border border-amber-500/25 rounded-2xl px-4 py-3 text-sm text-amber-200">
                <span>{extrasError.message}</span>
                <button
                  type="button"
                  onClick={() => loadAnimeExtras(id)}
                  className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 text-amber-100 font-semibold text-xs transition-colors cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}
            {/* Synopsis Card */}
            <section className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6">
              <h2 className="text-xl sm:text-2xl font-display font-bold text-white mb-4 pb-3 border-b border-white/10">
                Synopsis
              </h2>
              <p className="text-gray-300 leading-relaxed whitespace-pre-line">
                {shouldTruncateSynopsis && !showFullSynopsis
                  ? synopsis.slice(0, 300) + '...'
                  : synopsis}
              </p>
              {shouldTruncateSynopsis && (
                <button
                  onClick={() => setShowFullSynopsis(!showFullSynopsis)}
                  className="mt-4 text-primary hover:text-primary/80 font-semibold text-sm flex items-center gap-1 transition-colors"
                >
                  {showFullSynopsis ? 'Show Less' : 'Read More'}
                  {showFullSynopsis ? (
                    <ChevronUpIcon className="w-4 h-4" />
                  ) : (
                    <ChevronDownIcon className="w-4 h-4" />
                  )}
                </button>
              )}

              {anime.background && (
                <div className="mt-6 pt-6 border-t border-white/10">
                  <h3 className="text-lg font-display font-semibold text-white mb-3">Background</h3>
                  <p className="text-gray-300 leading-relaxed text-sm">{anime.background}</p>
                </div>
              )}
            </section>

            {/* Trailer Card */}
            {trailerUrl && (
              <section id="trailer" className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6">
                <h2 className="text-xl sm:text-2xl font-display font-bold text-white mb-4 pb-3 border-b border-white/10">
                  Trailer
                </h2>
                <div className="aspect-video rounded-xl overflow-hidden bg-black border border-white/10">
                  <iframe
                    src={trailerUrl}
                    title="Anime Trailer"
                    className="w-full h-full"
                    allowFullScreen
                    loading="lazy"
                  ></iframe>
                </div>
              </section>
            )}

            {/* Pictures/Screenshots Section */}
            {pictures.length > 0 && (
              <section className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6">
                <h2 className="text-xl sm:text-2xl font-display font-bold text-white mb-4 pb-3 border-b border-white/10">
                  Pictures & Artwork
                </h2>
                <ImageGallery images={pictures} />
              </section>
            )}

            {/* Characters Section */}
            <section className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6">
              <h2 className="text-xl sm:text-2xl font-display font-bold text-white mb-4 pb-3 border-b border-white/10">
                Characters
              </h2>
              {loadingCharacters ? (
                <div className="flex items-center justify-center py-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-2 border-white/10 border-t-primary"></div>
                </div>
              ) : characters.length > 0 ? (
                <Carousel
                  items={characters.slice(0, 12)}
                  slidesToShow={5}
                  renderItem={(character) => <CharacterCard character={character} />}
                />
              ) : (
                <p className="text-gray-400 text-center py-6 text-sm">No characters listed for this title.</p>
              )}
            </section>

            {/* Staff Section (Collapsible) */}
            <section className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6">
              <button
                onClick={() => setShowStaff(!showStaff)}
                className={`w-full flex items-center justify-between text-xl sm:text-2xl font-display font-bold text-white hover:text-primary transition-colors ${showStaff ? 'mb-4 pb-3 border-b border-white/10' : ''}`}
              >
                <span>Staff & Production {staff.length > 0 ? `(${staff.length})` : ''}</span>
                {showStaff ? (
                  <ChevronUpIcon className="w-6 h-6" />
                ) : (
                  <ChevronDownIcon className="w-6 h-6" />
                )}
              </button>
              {showStaff && (
                loadingStaff ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-2 border-white/10 border-t-primary"></div>
                  </div>
                ) : staff.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {staff.map((member, index) => {
                      const personName = member.person?.name || member.name || 'Unknown';
                      const personImg = member.person?.images?.jpg?.image_url || member.imageUrl;
                      const positions = Array.isArray(member.positions) ? member.positions.join(', ') : (member.position || member.role || 'Staff');
                      return (
                        <div key={index} className="flex items-center gap-3 p-3 bg-white/[0.04] border border-white/[0.11] hover:border-white/[0.15] rounded-xl transition-colors">
                          {personImg ? (
                            <img
                              src={personImg}
                              alt={personName}
                              className="w-12 h-12 rounded-full object-cover ring-1 ring-white/10"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-full bg-white/5 border border-white/10" />
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-white text-sm truncate">{personName}</p>
                            <p className="text-xs text-gray-400 truncate">{positions}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-gray-400 text-center py-6 text-sm">No staff information available for this title.</p>
                )
              )}
            </section>

            {/* Unified Community Panel (Reviews + Pulses & Theories) */}
            <section className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-4 border-b border-white/10">
                <div className="inline-flex p-1 rounded-xl bg-white/[0.05] border border-white/[0.10] gap-1">
                  <button
                    type="button"
                    onClick={() => setCommunityTab('reviews')}
                    className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                      communityTab === 'reviews'
                        ? 'bg-primary text-white shadow-glow-sm'
                        : 'text-gray-400 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    Reviews
                  </button>
                  <button
                    type="button"
                    onClick={() => setCommunityTab('pulses')}
                    className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                      communityTab === 'pulses'
                        ? 'bg-primary text-white shadow-glow-sm'
                        : 'text-gray-400 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    Pulses &amp; Theories
                  </button>
                </div>

                {communityTab === 'reviews' && (
                  <div className="inline-flex p-1 rounded-xl bg-[#121524]/60 border border-white/[0.10] gap-1">
                    <button
                      type="button"
                      onClick={() => setReviewSource('mal')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                        reviewSource === 'mal'
                          ? 'bg-white/15 text-white'
                          : 'text-gray-400 hover:text-white'
                      }`}
                    >
                      <img
                        src="https://cdn.myanimelist.net/img/sp/icon/apple-touch-icon-256.png"
                        alt="MAL"
                        className="w-3.5 h-3.5 rounded-sm"
                      />
                      <span>MAL{reviews.length > 0 ? ` (${reviews.length})` : ''}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setReviewSource('animeverse')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                        reviewSource === 'animeverse'
                          ? 'bg-white/15 text-white'
                          : 'text-gray-400 hover:text-white'
                      }`}
                    >
                      AnimeVerse
                    </button>
                  </div>
                )}
              </div>

              {communityTab === 'reviews' ? (
                reviewSource === 'animeverse' ? (
                  <ReviewsSection animeId={anime._id} />
                ) : loadingReviews ? (
                  <div className="flex items-center justify-center py-12">
                    <div className="animate-spin rounded-full h-10 w-10 border-2 border-white/10 border-t-primary"></div>
                  </div>
                ) : reviews.length > 0 ? (
                  <>
                    <div className="space-y-4">
                      {reviews.map((review, index) => (
                        <div key={index} className="p-4 bg-white/[0.04] border border-white/[0.11] hover:border-white/[0.15] rounded-xl transition-colors">
                          <div className="flex items-center gap-3 mb-3">
                            <img
                              src={review.user?.images?.jpg?.image_url || 'https://via.placeholder.com/40'}
                              alt={review.user?.username || 'Anonymous'}
                              className="w-10 h-10 rounded-full object-cover ring-1 ring-white/10"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="font-semibold text-white text-sm truncate">{review.user?.username || 'Anonymous'}</p>
                              <p className="text-xs text-gray-400">
                                {new Date(review.date).toLocaleDateString('en-US', {
                                  year: 'numeric',
                                  month: 'short',
                                  day: 'numeric',
                                })}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 bg-black/50 px-2.5 py-1 rounded-full border border-white/10">
                              <span className="text-yellow-400 text-xs">⭐</span>
                              <span className="text-yellow-400 font-bold text-xs">{review.score}/10</span>
                            </div>
                          </div>
                          <p className="text-gray-300 text-sm leading-relaxed line-clamp-4">{review.review}</p>
                          {review.reactions?.overall && (
                            <p className="text-xs text-gray-500 mt-3">
                              👍 {review.reactions.overall} found helpful
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                    <a
                      href={`https://myanimelist.net/anime/${id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center w-full mt-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-primary hover:text-white font-semibold text-sm transition-all"
                    >
                      View All Reviews on MyAnimeList →
                    </a>
                  </>
                ) : (
                  <p className="text-gray-400 text-center py-8 text-sm">No reviews available at the moment.</p>
                )
              ) : (
                <RelatedPulsesSection
                  mediaId={anime.malId}
                  mediaType="anime"
                  mediaTitle={anime.titleEnglish || anime.title}
                  mediaImage={anime.imageUrl}
                />
              )}
            </section>

            {/* Seasons & Related Section */}
            <RelatedSeasonsSection relations={relations} type="anime" loading={loadingRelations} />

            {/* Recommendations Section */}
            <section className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6">
              <h2 className="text-xl sm:text-2xl font-display font-bold text-white mb-4 pb-3 border-b border-white/10">
                You Might Also Like
              </h2>
              {loadingRecommendations ? (
                <div className="flex items-center justify-center py-12">
                  <div className="animate-spin rounded-full h-10 w-10 border-2 border-white/10 border-t-primary"></div>
                </div>
              ) : recommendations.length > 0 ? (
                <Carousel
                  items={recommendations}
                  slidesToShow={5}
                  renderItem={(rec) => <AnimeCard anime={rec.entry} />}
                />
              ) : (
                <p className="text-gray-400 text-center py-8 text-sm">No recommendations available at the moment.</p>
              )}
            </section>
          </div>

          {/* Right Column - Sidebar */}
          <div className="lg:col-span-1">
            <InfoSidebar anime={anime} />
          </div>
        </div>
      </div>

      <AddToWatchlistModal
        anime={anime}
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        onSuccess={async () => {
          await checkWatchlistStatus();
          setShowModal(false);
        }}
      />
    </div>
  );
};

export default AnimeDetails;
