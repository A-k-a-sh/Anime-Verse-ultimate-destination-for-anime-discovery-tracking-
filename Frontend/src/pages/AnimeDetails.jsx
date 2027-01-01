import { useState, useEffect, useRef, useMemo } from 'react';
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
import {
  PlusIcon,
  ShareIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CheckIcon,
  ClockIcon,
  ArrowPathIcon,
  EyeIcon,
  BookmarkIcon,
  XMarkIcon,
  HandThumbUpIcon,
  ExclamationTriangleIcon,
  ArrowTopRightOnSquareIcon,
} from '@heroicons/react/24/outline';
import { PlayIcon, StarIcon } from '@heroicons/react/24/solid';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { formatCountdownDetailed, isUpcomingAiring } from '../utils/countdown';

const VALID_COMMUNITY_TABS = ['reviews', 'pulses'];
const VALID_REVIEW_SOURCES = ['mal', 'animeverse'];

const WATCHLIST_STATUS_META = {
  watching: {
    label: 'Watching',
    Icon: EyeIcon,
    className: 'bg-[#1a2234] hover:bg-[#222c42] border-sky-400/30 text-sky-200',
  },
  completed: {
    label: 'Completed',
    Icon: CheckIcon,
    className: 'bg-[#162620] hover:bg-[#1c3028] border-emerald-400/30 text-emerald-200',
  },
  'plan-to-watch': {
    label: 'Plan to watch',
    Icon: BookmarkIcon,
    className: 'bg-[#262015] hover:bg-[#31291b] border-amber-400/30 text-amber-200',
  },
  dropped: {
    label: 'Dropped',
    Icon: XMarkIcon,
    className: 'bg-[#28181b] hover:bg-[#331e22] border-red-400/30 text-red-200',
  },
};

const getRolePriority = (roleText = '') => {
  const r = roleText.toLowerCase();
  if (r.includes('original creator') || r.includes('original story')) return 1;
  if (r === 'director' || r.startsWith('director,') || (r.includes('director') && !r.includes('adr') && !r.includes('episode') && !r.includes('art') && !r.includes('sound') && !r.includes('animation') && !r.includes('photography'))) return 2;
  if (r.includes('series composition') || r.includes('script')) return 3;
  if (r.includes('music') || r.includes('composer')) return 4;
  if (r.includes('character design')) return 5;
  if (r.includes('art director') || r.includes('chief animation')) return 6;
  if (r.includes('sound director')) return 7;
  if (r.includes('adr') || r.includes('endcard') || r.includes('theme song')) return 20;
  return 10;
};

const deduplicateStaff = (rawStaff) => {
  if (!Array.isArray(rawStaff) || rawStaff.length === 0) return [];
  const map = new Map();

  for (const member of rawStaff) {
    const personName = member.person?.name || member.name || 'Unknown';
    const personImg = member.person?.images?.jpg?.image_url || member.imageUrl || null;
    const key = String(member.person?.mal_id || member.id || personName).toLowerCase();
    const roleList = Array.isArray(member.positions)
      ? member.positions
      : [member.position || member.role || 'Staff'];

    if (!map.has(key)) {
      map.set(key, {
        name: personName,
        imageUrl: personImg,
        roles: new Set(roleList.filter(Boolean)),
      });
    } else {
      const existing = map.get(key);
      if (!existing.imageUrl && personImg) existing.imageUrl = personImg;
      for (const r of roleList) {
        if (r) existing.roles.add(r);
      }
    }
  }

  return Array.from(map.values())
    .map((entry) => {
      const sortedRoles = Array.from(entry.roles).sort(
        (a, b) => getRolePriority(a) - getRolePriority(b)
      );
      return {
        name: entry.name,
        imageUrl: entry.imageUrl,
        positions: sortedRoles.join(', '),
        priority: getRolePriority(sortedRoles[0] || ''),
      };
    })
    .sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name));
};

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

  const uniqueStaff = useMemo(() => deduplicateStaff(staff), [staff]);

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
        setRecommendations((extras.recommendations || []).slice(0, 12));
        setReviews((extras.reviews || []).slice(0, 5));
        setExtrasError(null);
      }
      showRefreshNotice('success', 'Metadata refreshed from AniList');
    } catch (err) {
      const status = err?.response?.status;
      showRefreshNotice(
        'error',
        status === 429
          ? 'AniList rate limit reached. Try again shortly'
          : (err?.response?.data?.message || 'Failed to refresh metadata')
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

  useEffect(() => {
    if (!isUpcomingAiring(anime?.nextAiringEpisode)) return undefined;
    const intervalId = setInterval(() => {
      setCountdownTick((t) => t + 1);
    }, 60000);
    return () => clearInterval(intervalId);
  }, [anime?.nextAiringEpisode]);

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
      setRecommendations((extras.recommendations || []).slice(0, 12));
      setReviews((extras.reviews || []).slice(0, 5));
    } catch (err) {
      if (!isActiveCheck()) return;
      const status = err?.response?.status;
      if (status === 404) return;
      setExtrasError({
        status,
        message: status === 429
          ? 'Extra details are temporarily rate-limited. Wait a moment and retry'
          : 'Could not load characters, staff, and reviews right now',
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

        let animeData;
        try {
          animeData = await animeService.getById(id);
        } catch (err) {
          if (!isMounted) return;
          setError({
            status: err?.response?.status || null,
            message: err?.response?.data?.message || err?.message || 'Unable to load anime details',
          });
          setLoading(false);
          return;
        }
        if (!isMounted) return;
        setAnime(animeData.data);
        setLoading(false);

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

  useEffect(() => {
    if (!loading && location.hash) {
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
      setWatchlistEntry(entry);
    } catch (error) {
      console.error('Error checking watchlist:', error);
    }
  };

  const handleAddToList = () => {
    if (!isAuthenticated) {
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
      <div className="min-h-screen flex items-center justify-center px-6 bg-[#0d0d0f]">
        <div className="text-center max-w-md w-full py-8">
          <div className="w-10 h-10 rounded-full bg-white/[0.06] flex items-center justify-center mx-auto mb-4 text-[#b4b4bc]">
            {isRateLimited ? (
              <ClockIcon className="w-5 h-5" />
            ) : (
              <ExclamationTriangleIcon className="w-5 h-5" />
            )}
          </div>
          <h2 className="text-xl font-display font-medium text-[#f4f4f5] mb-2">
            {isRateLimited
              ? 'Too many requests'
              : isNotFound
              ? 'Anime not found'
              : 'Failed to load anime'}
          </h2>
          <p className="text-[#b4b4bc] text-sm mb-6 leading-relaxed">
            {isRateLimited
              ? 'You have hit the request rate limit. Wait a moment and try again.'
              : isNotFound
              ? 'The title you requested does not exist or has been removed.'
              : error.message || 'We could not load this page right now. Try again in a moment.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {!isNotFound && (
              <button
                type="button"
                onClick={() => setRetryCount((c) => c + 1)}
                className="h-10 px-5 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] font-medium text-sm transition-colors cursor-pointer"
              >
                Retry
              </button>
            )}
            <Link
              to="/browse"
              className="h-10 inline-flex items-center px-5 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-[#f4f4f5] font-medium text-sm transition-colors"
            >
              Browse anime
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
  const shouldTruncateSynopsis = synopsis.length > 420;
  const hasBanner = Boolean(anime.bannerImage);

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: anime.title,
          text: `Check out ${anime.title} on AnimeVerse`,
          url,
        });
      } catch {
        // share canceled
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

  const isUpcoming = ['upcoming', 'not yet aired', 'not_yet_released'].includes(
    (anime?.status || '').toLowerCase()
  );
  const isMovie = anime?.type === 'Movie' || anime?.episodes === 1;
  const lastWatchedLocal = watchStorage.getLastWatched(id);
  const epFromWatchlist = watchlistEntry?.episodesWatched || 0;
  const totalEps = anime?.episodes || 0;
  const highestWatched = Math.max(lastWatchedLocal || 0, epFromWatchlist);

  let targetEpisode = 1;
  let watchButtonLabel = isMovie ? 'Watch movie' : 'Watch episode 1';

  if (isMovie) {
    targetEpisode = 1;
    watchButtonLabel = 'Watch movie';
  } else if (highestWatched > 0) {
    if (totalEps > 0 && highestWatched >= totalEps) {
      targetEpisode = 1;
      watchButtonLabel = 'Rewatch episode 1';
    } else {
      targetEpisode = highestWatched + 1;
      watchButtonLabel = `Continue episode ${targetEpisode}`;
    }
  }

  const watchlistStatusMeta = watchlistEntry ? WATCHLIST_STATUS_META[watchlistEntry.status] : null;
  const WatchlistIcon = watchlistStatusMeta?.Icon || PlusIcon;

  const isAiringNow = ['currently airing', 'airing'].includes((anime.status || '').toLowerCase());
  const allGenres = (anime.genres || [])
    .map((g) => (typeof g === 'string' ? g : g?.name))
    .filter(Boolean);

  const metaItems = [
    anime.type || null,
    anime.year ? String(anime.year) : null,
    anime.episodes ? `${anime.episodes} episodes` : null,
  ].filter(Boolean);

  return (
    <div className="min-h-screen bg-[#0d0d0f] text-[#f4f4f5] overflow-x-clip">
      {/* Cinematic Hero Header — Seamless full-bleed into page canvas */}
      <header className="relative w-full min-h-[460px] md:min-h-[520px] flex items-end">
        <div className="absolute inset-0 overflow-hidden bg-[#0b0b0d]">
          {backdropUrl && (
            <img
              src={backdropUrl}
              alt=""
              aria-hidden="true"
              className={`w-full h-full object-cover object-center ${
                hasBanner ? 'opacity-95' : 'opacity-40 blur-lg scale-105'
              }`}
            />
          )}
          {/* Light top fade keeps navbar seamless without darkening the whole banner */}
          <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#0d0d0f]/75 via-[#0d0d0f]/25 to-transparent" />
          {/* Localized left scrim keeps text razor-sharp while leaving right artwork bright */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#0d0d0f]/95 via-[#0d0d0f]/60 to-transparent" />
          {/* Smooth bottom fade into the open canvas */}
          <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#0d0d0f] via-[#0d0d0f]/65 to-transparent" />
        </div>

        {/* Hero Foreground */}
        <div className="relative w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-28 pb-10">
          <div className="flex flex-col md:flex-row md:items-end gap-6 lg:gap-9">
            {/* Key Art Poster */}
            <div className="hidden md:block shrink-0 w-44 lg:w-52 aspect-[2/3] rounded-xl overflow-hidden bg-[#141417] shadow-[0_24px_56px_rgba(0,0,0,0.75)] ring-1 ring-white/[0.10]">
              <img
                src={posterUrl}
                alt={anime.title}
                className="w-full h-full object-cover"
              />
            </div>

            {/* Title, Metadata & Actions */}
            <div className="flex-1 min-w-0 max-w-3xl">
              <div className="flex items-start gap-4 md:block mb-4 md:mb-0">
                <div className="md:hidden shrink-0 w-24 aspect-[2/3] rounded-lg overflow-hidden bg-[#141417] ring-1 ring-white/[0.10]">
                  <img
                    src={posterUrl}
                    alt={anime.title}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-[#b4b4bc] mb-2">
                    {anime.status && (
                      <span className="inline-flex items-center gap-1.5 text-[#f4f4f5] font-medium">
                        {isAiringNow && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#4cc38a]" aria-hidden="true" />
                        )}
                        {anime.status}
                      </span>
                    )}
                    {metaItems.map((item) => (
                      <span key={item} className="inline-flex items-center gap-2.5 tabular-nums">
                        <span className="text-white/20" aria-hidden="true">/</span>
                        <span>{item}</span>
                      </span>
                    ))}
                  </div>

                  <h1 className="text-3xl sm:text-4xl lg:text-[46px] leading-[1.06] tracking-[-0.025em] font-display font-medium text-[#f4f4f5] mb-2">
                    {anime.title}
                  </h1>

                  {anime.titleRomaji && anime.titleRomaji.toLowerCase() !== (anime.title || '').toLowerCase() && (
                    <p className="text-sm sm:text-base text-[#b4b4bc] mb-0.5 truncate">
                      {anime.titleRomaji}
                    </p>
                  )}
                  {(anime.titleJapanese || anime.title_japanese) && (anime.titleJapanese || anime.title_japanese) !== anime.title && (
                    <p className="text-[13px] text-[#8c8c96] truncate" lang="ja">
                      {anime.titleJapanese || anime.title_japanese}
                    </p>
                  )}
                </div>
              </div>

              {/* Score & Genre Line (borderless inline text) */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-4 mb-7 text-sm">
                {anime.score && (
                  <div className="inline-flex items-center gap-1.5 tabular-nums">
                    <StarIcon className="w-4 h-4 text-[#ff6b6b]" />
                    <span className="text-[#f4f4f5] font-medium">{anime.score.toFixed(2)}</span>
                    {(anime.scored_by || anime.scoredBy) && (
                      <span className="text-[#8c8c96] text-xs">
                        ({(anime.scored_by || anime.scoredBy).toLocaleString()} ratings)
                      </span>
                    )}
                  </div>
                )}
                {anime.rank && (
                  <span className="text-[#b4b4bc] text-xs sm:text-[13px] tabular-nums">
                    Rank #{anime.rank}
                  </span>
                )}
                {allGenres.length > 0 && (
                  <span className="text-[#b4b4bc] text-xs sm:text-[13px]">
                    {allGenres.join(' · ')}
                  </span>
                )}
              </div>

              {/* Actions Row */}
              <div className="flex flex-wrap items-center gap-2.5">
                {isUpcoming ? (
                  <button
                    type="button"
                    disabled
                    className="h-11 inline-flex items-center gap-2 px-5 rounded-lg bg-white/[0.06] text-[#8c8c96] font-medium text-sm cursor-not-allowed"
                    title="This anime has not aired yet"
                  >
                    <ClockIcon className="w-4 h-4" />
                    <span>{anime.year ? `Airs ${anime.year}` : 'Not yet aired'}</span>
                  </button>
                ) : (
                  <Link
                    to={`/watch/${id}/${targetEpisode}`}
                    className="h-11 inline-flex items-center gap-2 px-5 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] font-semibold text-sm transition-colors duration-150 active:scale-[0.98]"
                  >
                    <PlayIcon className="w-4 h-4" />
                    <span>{watchButtonLabel}</span>
                  </Link>
                )}

                <button
                  type="button"
                  onClick={handleAddToList}
                  className={`h-11 inline-flex items-center gap-2 px-4 rounded-lg border font-medium text-sm transition-colors duration-150 active:scale-[0.98] ${
                    watchlistStatusMeta
                      ? watchlistStatusMeta.className
                      : 'bg-white/[0.08] hover:bg-white/[0.13] border-white/[0.12] text-[#f4f4f5]'
                  }`}
                >
                  <WatchlistIcon className="w-4 h-4 shrink-0" />
                  <span>{watchlistStatusMeta ? watchlistStatusMeta.label : 'Add to watchlist'}</span>
                </button>

                <AddToListButton
                  label="Save to list"
                  item={{
                    malId: parseInt(id),
                    isManga: false,
                    title: anime.titleEnglish || anime.title || anime.title_english,
                    imageUrl: anime.imageUrl || anime.images?.jpg?.large_image_url || anime.images?.jpg?.image_url,
                  }}
                />

                <div className="relative">
                  <button
                    type="button"
                    onClick={handleShare}
                    aria-label="Share this anime"
                    className="h-11 inline-flex items-center gap-2 px-3.5 rounded-lg bg-transparent hover:bg-white/[0.06] text-[#b4b4bc] hover:text-[#f4f4f5] text-sm font-medium transition-colors duration-150"
                  >
                    <ShareIcon className="w-4 h-4" />
                    <span className="hidden sm:inline">Share</span>
                  </button>
                  {showShareTooltip && (
                    <div className="absolute -top-10 left-1/2 -translate-x-1/2 bg-[#24242a] text-[#f4f4f5] px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap flex items-center gap-1 shadow-lg">
                      <CheckIcon className="w-3.5 h-3.5 text-[#4cc38a]" />
                      Link copied
                    </div>
                  )}
                </div>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={handleAdminRefresh}
                    disabled={isRefreshingMeta}
                    title="Admin: Refresh metadata and extras from AniList"
                    className="h-11 inline-flex items-center gap-2 px-3.5 rounded-lg bg-transparent hover:bg-amber-500/10 disabled:opacity-60 disabled:cursor-wait text-amber-200 text-sm font-medium transition-colors duration-150"
                  >
                    <ArrowPathIcon className={`w-4 h-4 ${isRefreshingMeta ? 'animate-spin' : ''}`} />
                    <span>{isRefreshingMeta ? 'Refreshing' : 'Refresh'}</span>
                  </button>
                )}
              </div>

              {refreshNotice && (
                <div
                  className={`mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium ${
                    refreshNotice.type === 'success'
                      ? 'bg-[#162620] text-emerald-200'
                      : 'bg-[#28181b] text-red-200'
                  }`}
                >
                  {refreshNotice.message}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Open Editorial Main Content */}
      <main className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-20 space-y-12">
        {/* Band 1: Synopsis + Trailer + Artwork | Information Ledger (no right-column void!) */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_320px] gap-10 lg:gap-12 items-start">
          <div className="min-w-0 space-y-10">
            {/* Next Episode Airing Line */}
            {isUpcomingAiring(anime.nextAiringEpisode) && (
              <div className="flex flex-wrap items-center justify-between gap-4 py-3.5 px-4 rounded-xl bg-white/[0.04]">
                <div className="flex items-center gap-3 min-w-0">
                  <ClockIcon className="w-4 h-4 text-[#ff6b6b] shrink-0" />
                  <p className="text-sm text-[#f4f4f5] font-medium tabular-nums truncate">
                    {anime.nextAiringEpisode.episode
                      ? `Episode ${anime.nextAiringEpisode.episode}`
                      : 'Upcoming episode'}{' '}
                    <span className="font-normal text-[#b4b4bc]">
                      airs in{' '}
                      <span className="text-[#f4f4f5] font-medium">
                        {formatCountdownDetailed(anime.nextAiringEpisode.airingAt)}
                      </span>
                    </span>
                  </p>
                </div>
                <span className="text-xs font-mono text-[#8c8c96] tabular-nums whitespace-nowrap">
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

            {/* Extras Warning */}
            {extrasError && (
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#1d1912] rounded-xl px-4 py-3 text-sm text-amber-200">
                <span>{extrasError.message}</span>
                <button
                  type="button"
                  onClick={() => loadAnimeExtras(id)}
                  className="px-3 py-1 rounded-md bg-amber-400/15 hover:bg-amber-400/25 text-amber-100 font-medium text-xs transition-colors cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Synopsis */}
            <section>
              <h2 className="text-lg font-display font-medium text-[#f4f4f5] mb-3">
                Synopsis
              </h2>
              <p className="text-[15px] text-[#d4d4d9] leading-[1.75] max-w-[68ch] whitespace-pre-line">
                {shouldTruncateSynopsis && !showFullSynopsis
                  ? `${synopsis.slice(0, 420).trimEnd()}…`
                  : synopsis}
              </p>
              {shouldTruncateSynopsis && (
                <button
                  type="button"
                  onClick={() => setShowFullSynopsis(!showFullSynopsis)}
                  className="mt-3 inline-flex items-center gap-1 text-[#ff6b6b] hover:text-[#ff8585] font-medium text-sm transition-colors"
                >
                  <span>{showFullSynopsis ? 'Show less' : 'Read more'}</span>
                  {showFullSynopsis ? (
                    <ChevronUpIcon className="w-4 h-4" />
                  ) : (
                    <ChevronDownIcon className="w-4 h-4" />
                  )}
                </button>
              )}

              {anime.background && (
                <div className="mt-8 pt-6 border-t border-white/[0.07]">
                  <h3 className="text-sm font-medium text-[#f4f4f5] mb-2">Background</h3>
                  <p className="text-sm text-[#b4b4bc] leading-relaxed max-w-[68ch]">
                    {anime.background}
                  </p>
                </div>
              )}
            </section>

            {/* Trailer */}
            {trailerUrl && (
              <section id="trailer" className="pt-8 border-t border-white/[0.07]">
                <h2 className="text-lg font-display font-medium text-[#f4f4f5] mb-4">
                  Trailer
                </h2>
                <div className="aspect-video rounded-xl overflow-hidden bg-black">
                  <iframe
                    src={trailerUrl}
                    title={`${anime.title} trailer`}
                    className="w-full h-full"
                    allowFullScreen
                    loading="lazy"
                  />
                </div>
              </section>
            )}

            {/* Pictures & Artwork — sized naturally for 1–2 items vs 3+ items */}
            {pictures.length > 0 && (
              <section className="pt-8 border-t border-white/[0.07]">
                <div className="flex items-baseline justify-between mb-4">
                  <h2 className="text-lg font-display font-medium text-[#f4f4f5]">
                    Pictures &amp; artwork
                  </h2>
                  <span className="text-xs font-mono text-[#8c8c96] tabular-nums">
                    {pictures.length}
                  </span>
                </div>
                <ImageGallery images={pictures} />
              </section>
            )}
          </div>

          {/* Right Information Ledger — single left hairline, zero clipping */}
          <aside className="min-w-0 lg:border-l lg:border-white/[0.07] lg:pl-8 pt-8 lg:pt-0 border-t lg:border-t-0 border-white/[0.07]">
            <InfoSidebar anime={anime} />
          </aside>
        </div>

        {/* Band 2: Characters (Full Width — roomier cards so VA names breathe) */}
        <section className="pt-10 border-t border-white/[0.07]">
          <div className="flex items-baseline justify-between mb-5">
            <h2 className="text-xl font-display font-medium text-[#f4f4f5]">
              Characters
            </h2>
            {!loadingCharacters && characters.length > 0 && (
              <span className="text-xs font-mono text-[#8c8c96] tabular-nums">
                {Math.min(characters.length, 12)} shown
              </span>
            )}
          </div>
          {loadingCharacters ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="aspect-[3/4] rounded-xl bg-white/[0.04] animate-pulse" />
              ))}
            </div>
          ) : characters.length > 0 ? (
            <Carousel
              items={characters.slice(0, 12)}
              slidesToShow={6}
              renderItem={(character) => <CharacterCard character={character} />}
            />
          ) : (
            <p className="text-[#8c8c96] py-6 text-sm">No characters listed for this title.</p>
          )}
        </section>

        {/* Band 3: Staff & Production (Full Width, Deduplicated, Borderless List) */}
        <section className="pt-8 border-t border-white/[0.07]">
          <button
            type="button"
            onClick={() => setShowStaff(!showStaff)}
            className="w-full flex items-center justify-between text-left group py-1"
          >
            <div className="flex items-baseline gap-2.5">
              <h2 className="text-xl font-display font-medium text-[#f4f4f5] group-hover:text-[#ff6b6b] transition-colors">
                Staff &amp; production
              </h2>
              {uniqueStaff.length > 0 && (
                <span className="text-xs font-mono text-[#8c8c96] tabular-nums">
                  {uniqueStaff.length}
                </span>
              )}
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs text-[#8c8c96] group-hover:text-[#f4f4f5] transition-colors">
              <span>{showStaff ? 'Hide' : 'Show'}</span>
              {showStaff ? (
                <ChevronUpIcon className="w-4 h-4" />
              ) : (
                <ChevronDownIcon className="w-4 h-4" />
              )}
            </span>
          </button>

          {showStaff && (
            <div className="mt-5">
              {loadingStaff ? (
                <div className="flex items-center justify-center py-8">
                  <div className="animate-spin rounded-full h-6 w-6 border-2 border-white/10 border-t-[#ff6b6b]" />
                </div>
              ) : uniqueStaff.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 divide-y divide-white/[0.06] sm:divide-y-0">
                  {uniqueStaff.map((member, index) => (
                    <div
                      key={`${member.name}-${index}`}
                      className="flex items-center gap-3 py-3 border-b border-white/[0.06]"
                    >
                      {member.imageUrl ? (
                        <img
                          src={member.imageUrl}
                          alt={member.name}
                          loading="lazy"
                          className="w-10 h-10 rounded-full object-cover shrink-0 bg-white/[0.04]"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-white/[0.06] shrink-0" />
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-[#f4f4f5] text-sm truncate">
                          {member.name}
                        </p>
                        <p className="text-xs text-[#8c8c96] truncate">{member.positions}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[#8c8c96] py-6 text-sm">No staff information available for this title.</p>
              )}
            </div>
          )}
        </section>

        {/* Band 4: Community (Reviews & Pulses — Full Width, Open Canvas) */}
        <section className="pt-10 border-t border-white/[0.07]">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 mb-6 border-b border-white/[0.07]">
            <div className="inline-flex items-center gap-6">
              <button
                type="button"
                onClick={() => setCommunityTab('reviews')}
                className={`relative pb-4 -mb-[17px] text-base font-display font-medium transition-colors cursor-pointer ${
                  communityTab === 'reviews'
                    ? 'text-[#f4f4f5]'
                    : 'text-[#8c8c96] hover:text-[#b4b4bc]'
                }`}
              >
                Reviews
                {communityTab === 'reviews' && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#ff6b6b] rounded-full" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setCommunityTab('pulses')}
                className={`relative pb-4 -mb-[17px] text-base font-display font-medium transition-colors cursor-pointer ${
                  communityTab === 'pulses'
                    ? 'text-[#f4f4f5]'
                    : 'text-[#8c8c96] hover:text-[#b4b4bc]'
                }`}
              >
                Pulses &amp; theories
                {communityTab === 'pulses' && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#ff6b6b] rounded-full" />
                )}
              </button>
            </div>

            {communityTab === 'reviews' && (
              <div className="inline-flex p-0.5 rounded-lg bg-white/[0.05] gap-0.5">
                <button
                  type="button"
                  onClick={() => setReviewSource('mal')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    reviewSource === 'mal'
                      ? 'bg-white/[0.12] text-[#f4f4f5]'
                      : 'text-[#8c8c96] hover:text-[#b4b4bc]'
                  }`}
                >
                  <img
                    src="https://cdn.myanimelist.net/img/sp/icon/apple-touch-icon-256.png"
                    alt="MyAnimeList"
                    className="w-3.5 h-3.5 rounded-[3px]"
                  />
                  <span className="tabular-nums">
                    MAL{reviews.length > 0 ? ` (${reviews.length})` : ''}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setReviewSource('animeverse')}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    reviewSource === 'animeverse'
                      ? 'bg-white/[0.12] text-[#f4f4f5]'
                      : 'text-[#8c8c96] hover:text-[#b4b4bc]'
                  }`}
                >
                  AnimeVerse
                </button>
              </div>
            )}
          </div>

          {communityTab === 'reviews' ? (
            reviewSource === 'animeverse' ? (
              <ReviewsSection animeId={anime._id} embedded />
            ) : loadingReviews ? (
              <div className="flex items-center justify-center py-10">
                <div className="animate-spin rounded-full h-6 w-6 border-2 border-white/10 border-t-[#ff6b6b]" />
              </div>
            ) : reviews.length > 0 ? (
              <div className="max-w-4xl">
                <div className="divide-y divide-white/[0.07]">
                  {reviews.map((review, index) => (
                    <article key={index} className="py-5 first:pt-0">
                      <div className="flex items-center gap-3 mb-2.5">
                        <img
                          src={review.user?.images?.jpg?.image_url || 'https://via.placeholder.com/40'}
                          alt={review.user?.username || 'Anonymous'}
                          className="w-9 h-9 rounded-full object-cover shrink-0 bg-white/[0.05]"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-[#f4f4f5] text-sm truncate">
                            {review.user?.username || 'Anonymous'}
                          </p>
                          <p className="text-xs text-[#8c8c96] tabular-nums">
                            {new Date(review.date).toLocaleDateString('en-US', {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                            })}
                          </p>
                        </div>
                        <div className="inline-flex items-center gap-1 tabular-nums text-xs">
                          <StarIcon className="w-3.5 h-3.5 text-[#ff6b6b]" />
                          <span className="text-[#f4f4f5] font-medium">
                            {review.score}/10
                          </span>
                        </div>
                      </div>
                      <p className="text-[#d4d4d9] text-sm leading-relaxed line-clamp-4">
                        {review.review}
                      </p>
                      {review.reactions?.overall && (
                        <p className="inline-flex items-center gap-1.5 text-xs text-[#8c8c96] mt-2.5 tabular-nums">
                          <HandThumbUpIcon className="w-3.5 h-3.5" />
                          <span>{review.reactions.overall} found helpful</span>
                        </p>
                      )}
                    </article>
                  ))}
                </div>
                <a
                  href={`https://myanimelist.net/anime/${id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 mt-4 text-sm font-medium text-[#b4b4bc] hover:text-[#f4f4f5] transition-colors"
                >
                  <span>View all reviews on MyAnimeList</span>
                  <ArrowTopRightOnSquareIcon className="w-3.5 h-3.5" />
                </a>
              </div>
            ) : (
              <p className="text-[#8c8c96] py-8 text-sm">No reviews available at the moment.</p>
            )
          ) : (
            <RelatedPulsesSection
              mediaId={anime.malId}
              mediaType="anime"
              mediaTitle={anime.titleEnglish || anime.title}
              mediaImage={anime.imageUrl}
              embedded
            />
          )}
        </section>

        {/* Band 5: Seasons & Related (Full Width, Open Canvas) */}
        <RelatedSeasonsSection relations={relations} type="anime" loading={loadingRelations} />

        {/* Band 6: Recommendations (Full Width, Open Canvas) */}
        <section className="pt-10 border-t border-white/[0.07]">
          <h2 className="text-xl font-display font-medium text-[#f4f4f5] mb-5">
            You might also like
          </h2>
          {loadingRecommendations ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="aspect-[2/3] rounded-xl bg-white/[0.04] animate-pulse" />
              ))}
            </div>
          ) : recommendations.length > 0 ? (
            <Carousel
              items={recommendations}
              slidesToShow={6}
              renderItem={(rec) => <AnimeCard anime={rec.entry} />}
            />
          ) : (
            <p className="text-[#8c8c96] py-6 text-sm">No recommendations available at the moment.</p>
          )}
        </section>
      </main>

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
