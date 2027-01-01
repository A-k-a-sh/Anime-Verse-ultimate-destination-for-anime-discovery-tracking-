import { useState, useEffect, useRef } from 'react';
import { useParams, Link, useNavigate, useSearchParams } from 'react-router-dom';
import { mangaService } from '../services/mangaService';
import { watchlistService } from '../services/watchlistService';
import { useAuth } from '../context/AuthContext';
import ImageGallery from '../components/ImageGallery';
import CharacterCard from '../components/CharacterCard';
import Loader from '../components/Loader';
import AddToWatchlistModal from '../components/AddToWatchlistModal';
import AddToListButton from '../components/AddToListButton';
import RelatedPulsesSection from '../components/pulse/RelatedPulsesSection';
import CommentsSection from '../components/CommentsSection';
import {
  PlusIcon,
  ShareIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CheckIcon,
  ArrowPathIcon,
  BookOpenIcon,
  BookmarkIcon,
  XMarkIcon,
  ExclamationTriangleIcon,
  ClockIcon,
} from '@heroicons/react/24/outline';
import { StarIcon } from '@heroicons/react/24/solid';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { readStorage } from '../utils/readStorage';
import MangaChapterSelector from '../components/MangaChapterSelector';
import RelatedSeasonsSection from '../components/RelatedSeasonsSection';

const VALID_COMMUNITY_TABS = ['comments', 'pulses'];

const WATCHLIST_STATUS_META = {
  watching: {
    label: 'Reading',
    Icon: BookOpenIcon,
    className: 'bg-[#1e1a2e] hover:bg-[#27223b] border-purple-400/30 text-purple-200',
  },
  completed: {
    label: 'Completed',
    Icon: CheckIcon,
    className: 'bg-[#162620] hover:bg-[#1c3028] border-emerald-400/30 text-emerald-200',
  },
  'plan-to-watch': {
    label: 'Plan to read',
    Icon: BookmarkIcon,
    className: 'bg-[#262015] hover:bg-[#31291b] border-amber-400/30 text-amber-200',
  },
  dropped: {
    label: 'Dropped',
    Icon: XMarkIcon,
    className: 'bg-[#28181b] hover:bg-[#331e22] border-red-400/30 text-red-200',
  },
};

const InfoRow = ({ label, value, mono = false }) => {
  if (!value) return null;
  return (
    <div className="py-2.5 flex items-baseline justify-between gap-4 border-b border-white/[0.06] last:border-b-0">
      <dt className="text-xs text-[#8c8c96] shrink-0">{label}</dt>
      <dd
        className={`text-[13px] text-[#f4f4f5] font-medium text-right ${
          mono ? 'font-mono tabular-nums' : ''
        }`}
      >
        {value}
      </dd>
    </div>
  );
};

const MangaDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const isAdmin = Boolean(user?.isAdmin);
  const [manga, setManga] = useState(null);
  const [isRefreshingMeta, setIsRefreshingMeta] = useState(false);
  const [isRefreshingChapters, setIsRefreshingChapters] = useState(false);
  const [refreshNotice, setRefreshNotice] = useState(null);
  const refreshNoticeTimeoutRef = useRef(null);

  const mangaTitle = manga?.title || manga?.titleEnglish || '';
  useDocumentTitle(mangaTitle || 'Manga Details');

  const [characters, setCharacters] = useState([]);
  const [pictures, setPictures] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [relations, setRelations] = useState([]);
  const [loadingRelations, setLoadingRelations] = useState(true);
  const [loading, setLoading] = useState(true);
  const [showFullSynopsis, setShowFullSynopsis] = useState(false);
  const rawCommunityTab = searchParams.get('tab');
  const communityTab = VALID_COMMUNITY_TABS.includes(rawCommunityTab) ? rawCommunityTab : 'comments';

  const setCommunityTab = (nextTab) => {
    const validTab = VALID_COMMUNITY_TABS.includes(nextTab) ? nextTab : 'comments';
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (validTab === 'comments') {
        next.delete('tab');
      } else {
        next.set('tab', validTab);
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

  const handleAdminRefreshMeta = async () => {
    if (!isAdmin || isRefreshingMeta) return;
    setIsRefreshingMeta(true);
    setRefreshNotice(null);
    try {
      const res = await mangaService.refreshById(id, true);
      if (res?.data) {
        setManga(res.data);
      }
      if (res?.extras) {
        const extras = res.extras;
        setCharacters(extras.characters || []);
        setPictures(extras.pictures || []);
        setRecommendations((extras.recommendations || []).slice(0, 12));
        setRelations(extras.relations || []);
        setExtrasError(null);
      }
      showRefreshNotice('success', 'Metadata refreshed from AniList');
    } catch (err) {
      const status = err?.response?.status;
      showRefreshNotice(
        'error',
        status === 429
          ? 'AniList rate limit reached. Try again shortly'
          : (err?.response?.data?.message || 'Failed to refresh manga metadata')
      );
    } finally {
      setIsRefreshingMeta(false);
    }
  };

  const handleAdminRefreshChapters = async () => {
    if (!isAdmin || isRefreshingChapters) return;
    setIsRefreshingChapters(true);
    setRefreshNotice(null);
    try {
      const res = await mangaService.refreshChapters(id, manga?.title || null);
      const nextChapters = res?.data?.chapters || [];
      setChapters(nextChapters);
      showRefreshNotice(
        'success',
        `Chapters refreshed (${nextChapters.length} found${res?.data?.provider ? ` via ${res.data.provider}` : ''})`
      );
    } catch (err) {
      showRefreshNotice(
        'error',
        err?.response?.data?.message || 'Failed to refresh chapters'
      );
    } finally {
      setIsRefreshingChapters(false);
    }
  };

  const [watchlistEntry, setWatchlistEntry] = useState(null);
  const [chapters, setChapters] = useState([]);
  const [loadingChapters, setLoadingChapters] = useState(true);
  const [error, setError] = useState(null);
  const [extrasError, setExtrasError] = useState(null);
  const [retryCount, setRetryCount] = useState(0);

  const loadMangaExtras = async (mangaId, isActiveCheck = () => true) => {
    setExtrasError(null);
    setLoadingRelations(true);
    try {
      const res = await mangaService.getExtras(mangaId);
      if (!isActiveCheck()) return;
      const extras = res?.data || {};
      setCharacters(extras.characters || []);
      setPictures(extras.pictures || []);
      setRecommendations((extras.recommendations || []).slice(0, 12));
      setRelations(extras.relations || []);
    } catch (err) {
      if (!isActiveCheck()) return;
      const status = err?.response?.status;
      if (status === 404) return;
      setExtrasError({
        status,
        message: status === 429
          ? 'Extra details are temporarily rate-limited. Wait a moment and retry'
          : 'Could not load characters, pictures, and related manga right now',
      });
    } finally {
      if (isActiveCheck()) setLoadingRelations(false);
    }
  };

  useEffect(() => {
    let isMounted = true;

    const fetchMangaDetails = async () => {
      try {
        setLoading(true);
        setError(null);
        setManga(null);
        setChapters([]);
        setLoadingChapters(true);

        let mangaData;
        try {
          mangaData = await mangaService.getById(id);
        } catch (err) {
          if (isMounted) {
            setError({
              status: err?.response?.status || null,
              message: err?.response?.data?.message || err?.message || 'Unable to load manga details',
            });
            setLoadingChapters(false);
          }
          return;
        }
        if (!isMounted) return;
        setManga(mangaData.data);
        setLoading(false);

        loadMangaExtras(id, () => isMounted);

        const mangaStatus = (mangaData.data?.status || '').toLowerCase();
        const isMangaUpcoming =
          mangaStatus === 'upcoming' ||
          mangaStatus === 'not yet published' ||
          mangaStatus === 'not_yet_released';

        if (isMangaUpcoming) {
          setChapters([]);
          setLoadingChapters(false);
        } else {
          mangaService.getChapters(id, mangaData.data?.title)
            .then((res) => {
              if (!isMounted) return;
              setChapters(res?.data?.chapters || []);
            })
            .catch(() => {
              if (!isMounted) return;
              setChapters([]);
            })
            .finally(() => {
              if (!isMounted) return;
              setLoadingChapters(false);
            });
        }
      } catch (error) {
        console.error('Error fetching manga details:', error);
        if (isMounted) setLoadingChapters(false);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchMangaDetails();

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
      navigate('/login', { state: { from: `/manga/${id}` } });
      return;
    }
    setShowModal(true);
  };

  if (loading) return <Loader fullScreen />;

  if (!manga) {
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
              ? 'Manga not found'
              : 'Failed to load manga'}
          </h2>
          <p className="text-[#b4b4bc] text-sm mb-6 leading-relaxed">
            {isRateLimited
              ? 'You have hit the request rate limit. Wait a moment and try again.'
              : isNotFound
              ? 'The manga you requested does not exist or has been removed.'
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
              to="/manga"
              className="h-10 inline-flex items-center px-5 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-[#f4f4f5] font-medium text-sm transition-colors"
            >
              Browse manga
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const imageUrl = manga.imageUrl || manga.images?.jpg?.large_image_url || manga.images?.jpg?.image_url;
  const bannerUrl = manga.bannerImage || imageUrl;
  const hasBanner = Boolean(manga.bannerImage);
  const synopsis = manga.synopsis || 'No synopsis available.';
  const shouldTruncateSynopsis = synopsis.length > 420;

  const isUpcoming = ['upcoming', 'not yet published', 'not_yet_released'].includes(
    (manga?.status || '').toLowerCase()
  );
  const isPublishing = ['publishing', 'releasing', 'ongoing'].includes(
    (manga?.status || '').toLowerCase()
  );

  const lastRead = readStorage.getLastReadChapter(id);
  const readList = readStorage.getReadChapters(id);
  const authWatched = watchlistEntry?.episodesWatched || 0;
  const resumeChapter = lastRead || (authWatched > 0 ? String(authWatched) : '1');
  const hasReadAny = Boolean(lastRead || authWatched > 0 || (readList && readList.length > 0));

  const watchlistStatusMeta = watchlistEntry ? WATCHLIST_STATUS_META[watchlistEntry.status] : null;
  const WatchlistIcon = watchlistStatusMeta?.Icon || PlusIcon;

  const allGenres = (manga.genres || [])
    .map((g) => (typeof g === 'string' ? g : g?.name))
    .filter(Boolean);

  const authorNames = (manga.authors || [])
    .map((a) => (typeof a === 'string' ? a : a?.name))
    .filter(Boolean);

  const metaItems = [
    manga.type || 'Manga',
    manga.chapters ? `${manga.chapters} chapters` : null,
    manga.volumes ? `${manga.volumes} volumes` : null,
  ].filter(Boolean);

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: manga.title,
          text: `Check out ${manga.title} on AnimeVerse`,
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

  return (
    <div className="min-h-screen bg-[#0d0d0f] text-[#f4f4f5] overflow-x-clip">
      {/* Cinematic Hero Header */}
      <header className="relative w-full min-h-[460px] md:min-h-[520px] flex items-end">
        <div className="absolute inset-0 overflow-hidden bg-[#0b0b0d]">
          {bannerUrl && (
            <img
              src={bannerUrl}
              alt=""
              aria-hidden="true"
              className={`w-full h-full object-cover object-center ${
                hasBanner ? 'opacity-95' : 'opacity-40 blur-lg scale-105'
              }`}
            />
          )}
          <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#0d0d0f]/75 via-[#0d0d0f]/25 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0d0d0f]/95 via-[#0d0d0f]/60 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#0d0d0f] via-[#0d0d0f]/65 to-transparent" />
        </div>

        <div className="relative w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-28 pb-10">
          <div className="flex flex-col md:flex-row md:items-end gap-6 lg:gap-9">
            {/* Cover Poster */}
            <div className="hidden md:block shrink-0 w-44 lg:w-52 aspect-[2/3] rounded-xl overflow-hidden bg-[#141417] shadow-[0_24px_56px_rgba(0,0,0,0.75)] ring-1 ring-white/[0.10]">
              <img
                src={imageUrl}
                alt={manga.title}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="flex-1 min-w-0 max-w-3xl">
              <div className="flex items-start gap-4 md:block mb-4 md:mb-0">
                <div className="md:hidden shrink-0 w-24 aspect-[2/3] rounded-lg overflow-hidden bg-[#141417] ring-1 ring-white/[0.10]">
                  <img
                    src={imageUrl}
                    alt={manga.title}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-[#b4b4bc] mb-2">
                    {manga.status && (
                      <span className="inline-flex items-center gap-1.5 text-[#f4f4f5] font-medium">
                        {isPublishing && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#4cc38a]" aria-hidden="true" />
                        )}
                        {manga.status}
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
                    {manga.title}
                  </h1>

                  {manga.titleRomaji && manga.titleRomaji.toLowerCase() !== (manga.title || '').toLowerCase() && (
                    <p className="text-sm sm:text-base text-[#b4b4bc] mb-0.5 truncate">
                      {manga.titleRomaji}
                    </p>
                  )}
                  {manga.titleJapanese && (
                    <p className="text-[13px] text-[#8c8c96] truncate" lang="ja">
                      {manga.titleJapanese}
                    </p>
                  )}
                </div>
              </div>

              {/* Score & Genre Inline Line */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-4 mb-7 text-sm">
                {manga.score && (
                  <div className="inline-flex items-center gap-1.5 tabular-nums">
                    <StarIcon className="w-4 h-4 text-[#a78bfa]" />
                    <span className="text-[#f4f4f5] font-medium">{manga.score.toFixed(2)}</span>
                    {manga.scoredBy && (
                      <span className="text-[#8c8c96] text-xs">
                        ({manga.scoredBy.toLocaleString()} ratings)
                      </span>
                    )}
                  </div>
                )}
                {manga.rank && (
                  <span className="text-[#b4b4bc] text-xs sm:text-[13px] tabular-nums">
                    Rank #{manga.rank}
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
                    title="This manga has not been published yet"
                  >
                    <BookOpenIcon className="w-4 h-4" />
                    <span>Not yet published</span>
                  </button>
                ) : (
                  <Link
                    to={`/read/${id}/${resumeChapter}`}
                    className="h-11 inline-flex items-center gap-2 px-5 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] font-semibold text-sm transition-colors duration-150 active:scale-[0.98]"
                  >
                    <BookOpenIcon className="w-4 h-4" />
                    <span>{hasReadAny ? `Continue ch ${resumeChapter}` : 'Read chapter 1'}</span>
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
                  <span>{watchlistStatusMeta ? watchlistStatusMeta.label : 'Add to reading list'}</span>
                </button>

                <AddToListButton
                  label="Save to list"
                  item={{
                    malId: parseInt(id),
                    isManga: true,
                    title: manga.titleEnglish || manga.title || manga.title_english,
                    imageUrl: manga.imageUrl || manga.images?.jpg?.large_image_url || manga.images?.jpg?.image_url,
                  }}
                />

                <div className="relative">
                  <button
                    type="button"
                    onClick={handleShare}
                    aria-label="Share this manga"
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
                    onClick={handleAdminRefreshMeta}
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
      <main className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24 space-y-16">
        {/* Band 1: Synopsis + Chapters + Artwork | Information Ledger */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_320px] gap-10 lg:gap-12 items-start">
          <div className="min-w-0 space-y-12">
            {extrasError && (
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#1d1912] rounded-xl px-4 py-3 text-sm text-amber-200">
                <span>{extrasError.message}</span>
                <button
                  type="button"
                  onClick={() => loadMangaExtras(id)}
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
                {showFullSynopsis || !shouldTruncateSynopsis
                  ? synopsis
                  : `${synopsis.slice(0, 420).trimEnd()}…`}
              </p>
              {shouldTruncateSynopsis && (
                <button
                  type="button"
                  onClick={() => setShowFullSynopsis(!showFullSynopsis)}
                  className="mt-3 inline-flex items-center gap-1 text-[#a78bfa] hover:text-[#c4b5fd] font-medium text-sm transition-colors"
                >
                  <span>{showFullSynopsis ? 'Show less' : 'Read more'}</span>
                  {showFullSynopsis ? (
                    <ChevronUpIcon className="w-4 h-4" />
                  ) : (
                    <ChevronDownIcon className="w-4 h-4" />
                  )}
                </button>
              )}
            </section>

            {/* Chapters */}
            {isUpcoming ? (
              <section>
                <h2 className="text-lg font-display font-medium text-[#f4f4f5] mb-2">
                  Chapters
                </h2>
                <p className="text-[#8c8c96] text-sm">
                  This manga has not been published yet. Chapters will appear once it releases.
                </p>
              </section>
            ) : (
              <MangaChapterSelector
                mangaId={id}
                mangaTitle={manga.title}
                mangaImage={imageUrl}
                chapters={chapters}
                resumeChapter={resumeChapter}
                loading={loadingChapters || isRefreshingChapters}
                headerActions={
                  isAdmin ? (
                    <button
                      type="button"
                      onClick={handleAdminRefreshChapters}
                      disabled={isRefreshingChapters}
                      title="Admin: Clear chapter cache and re-resolve from live providers"
                      className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 disabled:opacity-60 disabled:cursor-wait text-amber-200 text-xs font-medium transition-colors"
                    >
                      <ArrowPathIcon className={`w-3.5 h-3.5 ${isRefreshingChapters ? 'animate-spin' : ''}`} />
                      <span>{isRefreshingChapters ? 'Refreshing' : 'Refresh chapters'}</span>
                    </button>
                  ) : null
                }
              />
            )}

            {/* Pictures */}
            {pictures.length > 0 && (
              <section>
                <div className="flex items-baseline justify-between mb-4">
                  <h2 className="text-lg font-display font-medium text-[#f4f4f5]">
                    Pictures
                  </h2>
                  <span className="text-xs font-mono text-[#8c8c96] tabular-nums">
                    {pictures.length}
                  </span>
                </div>
                <ImageGallery images={pictures} />
              </section>
            )}
          </div>

          {/* Right Information Ledger */}
          <aside className="min-w-0 lg:border-l lg:border-white/[0.07] lg:pl-8 pt-4 lg:pt-0">
            <div className="space-y-6">
              {/* Score & Standing */}
              <div className="pb-5 border-b border-white/[0.07]">
                <p className="text-xs text-[#8c8c96] mb-1.5">Score</p>
                <div className="flex items-baseline justify-between gap-3">
                  <div className="inline-flex items-center gap-2 tabular-nums">
                    <StarIcon className="w-5 h-5 text-[#a78bfa]" />
                    <span className="text-3xl leading-none font-display font-medium text-[#f4f4f5]">
                      {manga.score ? manga.score.toFixed(2) : '—'}
                    </span>
                  </div>
                  {manga.scoredBy && (
                    <span className="text-xs text-[#8c8c96] tabular-nums">
                      {manga.scoredBy.toLocaleString()} users
                    </span>
                  )}
                </div>

                {manga.rank && (
                  <div className="mt-4 pt-3 border-t border-white/[0.06]">
                    <p className="text-[11px] text-[#8c8c96]">Ranked</p>
                    <p className="text-sm font-mono font-medium text-[#f4f4f5] tabular-nums mt-0.5">
                      #{manga.rank}
                    </p>
                  </div>
                )}
              </div>

              {/* Information Ledger */}
              <div>
                <h3 className="text-sm font-medium text-[#f4f4f5] mb-1.5">Information</h3>
                <dl>
                  <InfoRow label="Type" value={manga.type} />
                  <InfoRow label="Chapters" value={manga.chapters || '?'} mono />
                  <InfoRow label="Volumes" value={manga.volumes || '?'} mono />

                  {manga.status && (
                    <div className="py-2.5 flex items-center justify-between gap-4 border-b border-white/[0.06]">
                      <dt className="text-xs text-[#8c8c96] shrink-0">Status</dt>
                      <dd className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#f4f4f5]">
                        {isPublishing && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#4cc38a]" aria-hidden="true" />
                        )}
                        <span>{manga.status}</span>
                      </dd>
                    </div>
                  )}

                  {authorNames.length > 0 && (
                    <InfoRow label="Authors" value={authorNames.join(', ')} />
                  )}
                </dl>
              </div>

              {/* Genres */}
              {manga.genres && manga.genres.length > 0 && (
                <div className="pt-4 border-t border-white/[0.07]">
                  <h4 className="text-xs text-[#8c8c96] mb-2">Genres</h4>
                  <div className="flex flex-wrap gap-x-2 gap-y-1.5">
                    {manga.genres.map((g, index) => {
                      const name = typeof g === 'string' ? g : g?.name;
                      if (!name) return null;
                      return (
                        <Link
                          key={`${name}-${index}`}
                          to={`/manga?genre=${encodeURIComponent(name)}`}
                          className="text-[13px] text-[#f4f4f5] hover:text-[#a78bfa] transition-colors after:content-['·'] after:ml-2 after:text-white/20 last:after:content-none"
                        >
                          {name}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>

        {/* Band 2: Characters (Full Width) */}
        {characters.length > 0 && (
          <section>
            <div className="flex items-baseline justify-between mb-5">
              <h2 className="text-xl font-display font-medium text-[#f4f4f5]">
                Characters
              </h2>
              <span className="text-xs font-mono text-[#8c8c96] tabular-nums">
                {Math.min(characters.length, 12)} shown
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
              {characters.slice(0, 12).map((char, index) => {
                const charData = char.character || char;
                const charId = charData.mal_id || charData.malId || `char-${index}`;
                return <CharacterCard key={charId} character={char} />;
              })}
            </div>
          </section>
        )}

        {/* Band 3: Community (Comments & Pulses) */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 mb-6 border-b border-white/[0.07]">
            <div className="inline-flex items-center gap-6">
              <button
                type="button"
                onClick={() => setCommunityTab('comments')}
                className={`relative pb-4 -mb-[17px] text-base font-display font-medium transition-colors cursor-pointer ${
                  communityTab === 'comments'
                    ? 'text-[#f4f4f5]'
                    : 'text-[#8c8c96] hover:text-[#b4b4bc]'
                }`}
              >
                Comments
                {communityTab === 'comments' && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#a78bfa] rounded-full" />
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
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#a78bfa] rounded-full" />
                )}
              </button>
            </div>
          </div>

          {communityTab === 'comments' ? (
            <CommentsSection targetId={manga._id} type="manga" />
          ) : (
            <RelatedPulsesSection
              mediaId={manga.malId}
              mediaType="manga"
              mediaTitle={manga.titleEnglish || manga.title}
              mediaImage={manga.imageUrl}
              embedded
            />
          )}
        </section>

        {/* Band 4: Seasons & Related */}
        <RelatedSeasonsSection relations={relations} type="manga" loading={loadingRelations} />

        {/* Band 5: Recommendations */}
        <section>
          <h2 className="text-xl font-display font-medium text-[#f4f4f5] mb-5">
            You might also like
          </h2>
          {recommendations.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
              {recommendations.map((rec, index) => {
                const item = rec.entry || rec;
                const recId = item.mal_id || item.malId;
                const recTitle = item.title || item.titleEnglish || 'Unknown Title';
                const img = item.images?.jpg?.image_url || item.imageUrl || '';
                if (!recId) return null;
                return (
                  <Link key={`${recId}-${index}`} to={`/manga/${recId}`} className="group flex flex-col">
                    <div className="aspect-[2/3] rounded-xl overflow-hidden bg-[#16161a]">
                      <img
                        src={img}
                        alt={recTitle}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <p className="mt-2.5 text-sm font-medium text-[#f4f4f5] group-hover:text-[#a78bfa] transition-colors line-clamp-2 leading-snug">
                      {recTitle}
                    </p>
                  </Link>
                );
              })}
            </div>
          ) : (
            <p className="text-[#8c8c96] py-6 text-sm">No recommendations available at the moment.</p>
          )}
        </section>
      </main>

      <AddToWatchlistModal
        anime={manga}
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        onSuccess={async () => {
          await checkWatchlistStatus();
          setShowModal(false);
        }}
        isManga={true}
      />
    </div>
  );
};

export default MangaDetails;
