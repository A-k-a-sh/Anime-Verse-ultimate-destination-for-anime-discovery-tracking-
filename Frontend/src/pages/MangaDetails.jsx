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
import { PlusIcon, ShareIcon, ChevronDownIcon, ChevronUpIcon, CheckIcon, ArrowPathIcon } from '@heroicons/react/24/outline';
import { StarIcon, BookOpenIcon } from '@heroicons/react/24/solid';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { readStorage } from '../utils/readStorage';
import MangaChapterSelector from '../components/MangaChapterSelector';
import RelatedSeasonsSection from '../components/RelatedSeasonsSection';

const VALID_COMMUNITY_TABS = ['comments', 'pulses'];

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

  // Dynamic Browser Tab Title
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
        setRecommendations((extras.recommendations || []).slice(0, 10));
        setRelations(extras.relations || []);
        setExtrasError(null);
      }
      showRefreshNotice('success', 'Metadata refreshed from AniList.');
    } catch (err) {
      const status = err?.response?.status;
      showRefreshNotice(
        'error',
        status === 429
          ? 'AniList rate limit reached. Try again shortly.'
          : (err?.response?.data?.message || 'Failed to refresh manga metadata.')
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
        `Chapters refreshed (${nextChapters.length} found${res?.data?.provider ? ` via ${res.data.provider}` : ''}).`
      );
    } catch (err) {
      showRefreshNotice(
        'error',
        err?.response?.data?.message || 'Failed to refresh chapters.'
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
      setRecommendations((extras.recommendations || []).slice(0, 10));
      setRelations(extras.relations || []);
    } catch (err) {
      if (!isActiveCheck()) return;
      const status = err?.response?.status;
      // 404 simply means AniList has no extras record for this title yet
      if (status === 404) return;
      setExtrasError({
        status,
        message: status === 429
          ? 'Extra details are temporarily rate-limited. Please wait a moment and retry.'
          : 'Could not load characters, pictures, and related manga right now.'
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

        // Fetch main manga data first
        let mangaData;
        try {
          mangaData = await mangaService.getById(id);
        } catch (err) {
          if (isMounted) {
            setError({
              status: err?.response?.status || null,
              message: err?.response?.data?.message || err?.message || 'Unable to load manga details.',
            });
            setLoadingChapters(false);
          }
          return;
        }
        if (!isMounted) return;
        setManga(mangaData.data);
        setLoading(false);

        // Fetch characters, pictures, recommendations, and relations in 1 batched request
        loadMangaExtras(id, () => isMounted);

        // Skip chapter fetch for unreleased manga
        const mangaStatus = (mangaData.data?.status || '').toLowerCase();
        const isMangaUpcoming =
          mangaStatus === 'upcoming' ||
          mangaStatus === 'not yet published' ||
          mangaStatus === 'not_yet_released';

        if (isMangaUpcoming) {
          setChapters([]);
          setLoadingChapters(false);
        } else {
          // Fetch chapters list in background with loading state
          mangaService.getChapters(id, mangaData.data?.title)
            .then(res => {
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

  const checkWatchlistStatus = async () => {
    try {
      const entry = await watchlistService.checkInWatchlist(parseInt(id));
      console.log('Watchlist check for manga malId:', parseInt(id), 'Result:', entry);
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
      <div className="relative min-h-screen flex items-center justify-center px-4 overflow-hidden">
        <div className="w-96 h-96 bg-purple-600/15 rounded-full blur-[140px] pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
        <div className="relative overflow-hidden text-center max-w-md w-full bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] p-8 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)]">
          <div className="absolute top-0 inset-x-10 h-[1px] bg-gradient-to-r from-transparent via-purple-500/35 to-transparent pointer-events-none" />
          <div className="text-6xl mb-4">{isRateLimited ? '⏳' : isNotFound ? '😢' : '⚠️'}</div>
          <h2 className="text-2xl font-display font-bold text-white mb-2">
            {isRateLimited
              ? 'Too Many Requests'
              : isNotFound
              ? 'Manga Not Found'
              : 'Failed to Load Manga'}
          </h2>
          <p className="text-gray-400 text-sm mb-6">
            {isRateLimited
              ? "You've hit the request rate limit. Please wait a moment and try again."
              : isNotFound
              ? "The manga you're looking for doesn't exist."
              : error.message || "We couldn't load this page right now. Please try again."}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {!isNotFound && (
              <button
                type="button"
                onClick={() => setRetryCount((c) => c + 1)}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-500 text-white font-semibold text-sm shadow-lg shadow-purple-500/25 hover:scale-105 active:scale-95 transition-all cursor-pointer"
              >
                Retry
              </button>
            )}
            <Link
              to="/manga"
              className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 backdrop-blur-md border border-white/15 text-white font-semibold text-sm transition-all"
            >
              Browse Manga →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const imageUrl = manga.imageUrl || manga.images?.jpg?.large_image_url || manga.images?.jpg?.image_url;
  const bannerUrl = manga.bannerImage || imageUrl;
  const synopsis = manga.synopsis || 'No synopsis available.';
  const shouldTruncateSynopsis = synopsis.length > 300;

  const isUpcoming = ['upcoming', 'not yet published', 'not_yet_released'].includes(
    (manga?.status || '').toLowerCase()
  );

  // Chapter Reading State
  const lastRead = readStorage.getLastReadChapter(id);
  const readList = readStorage.getReadChapters(id);
  const authWatched = watchlistEntry?.episodesWatched || 0;
  const resumeChapter = lastRead || (authWatched > 0 ? String(authWatched) : '1');
  const hasReadAny = Boolean(lastRead || authWatched > 0 || (readList && readList.length > 0));

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: manga.title,
          text: `Check out ${manga.title} on AnimeVerse!`,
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

  return (
    <div className="relative min-h-screen overflow-x-clip">
      {/* Subtle Ambient Glow (Manga Purple) */}
      <div className="w-[28rem] h-[28rem] bg-purple-600/15 rounded-full blur-[150px] pointer-events-none absolute top-0 right-1/4 -z-10" />

      {/* Hero Header */}
      <div className="relative min-h-[420px] w-full overflow-hidden">
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat scale-105"
          style={{ backgroundImage: `url(${bannerUrl})` }}
        >
          <div className="absolute inset-0 bg-gradient-to-r from-dark-100 via-dark-100/75 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-dark-100 via-dark-100/35 to-transparent" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full min-h-[420px] flex items-end pb-10 pt-24">
          <div className="flex items-end gap-6 sm:gap-8 w-full">
            <div className="hidden md:block shrink-0 p-1.5 rounded-2xl bg-white/5 backdrop-blur-md border border-white/10 shadow-2xl">
              <img
                src={imageUrl}
                alt={manga.title}
                className="w-48 h-72 object-cover rounded-xl"
              />
            </div>
            <div className="flex-1 min-w-0 mb-1">
              <h1 className="text-3xl sm:text-4xl md:text-5xl font-display font-black tracking-tight text-white mb-2 drop-shadow-lg">
                {manga.title}
              </h1>
              {manga.titleRomaji && manga.titleRomaji.toLowerCase() !== (manga.title || '').toLowerCase() && (
                <p className="text-base md:text-lg text-gray-300/90 italic mb-1">{manga.titleRomaji}</p>
              )}
              {manga.titleJapanese && <p className="text-sm text-gray-400 mb-4">{manga.titleJapanese}</p>}
              <div className="flex flex-wrap items-center gap-2.5">
                {manga.score && (
                  <div className="flex items-center gap-1.5 bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-full border border-yellow-400/30">
                    <StarIcon className="w-4 h-4 text-yellow-400" />
                    <span className="text-yellow-400 font-bold text-sm">{manga.score.toFixed(2)}</span>
                  </div>
                )}
                <span className="px-3 py-1.5 rounded-full bg-purple-500/20 backdrop-blur-md border border-purple-500/30 text-purple-300 text-xs sm:text-sm font-semibold">
                  {manga.type || 'Manga'}
                </span>
                {manga.chapters && (
                  <span className="px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-gray-200 text-xs sm:text-sm font-medium">
                    📖 {manga.chapters} chapters
                  </span>
                )}
                {manga.volumes && (
                  <span className="px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-gray-200 text-xs sm:text-sm font-medium">
                    📚 {manga.volumes} volumes
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            {extrasError && (
              <div className="flex flex-wrap items-center justify-between gap-3 bg-amber-500/10 backdrop-blur-md border border-amber-500/25 rounded-2xl px-4 py-3 text-sm text-amber-200">
                <span>{extrasError.message}</span>
                <button
                  type="button"
                  onClick={() => loadMangaExtras(id)}
                  className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 text-amber-100 font-semibold text-xs transition-colors cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}
            {/* Action Buttons */}
            <div className="flex flex-wrap gap-3">
              {/* Primary Read CTA Button */}
              {isUpcoming ? (
                <button
                  type="button"
                  disabled
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm bg-white/[0.04] backdrop-blur-md text-gray-300 border border-white/[0.11] cursor-not-allowed opacity-85"
                  title="This manga hasn't been published yet"
                >
                  <BookOpenIcon className="w-5 h-5 text-gray-400" />
                  <span>Not Yet Published</span>
                </button>
              ) : (
                <Link
                  to={`/read/${id}/${resumeChapter}`}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-bold text-sm bg-gradient-to-r from-purple-600 to-fuchsia-500 text-white transition-all duration-200 hover:scale-105 shadow-lg shadow-purple-500/25 hover:shadow-purple-500/40 active:scale-95"
                >
                  <BookOpenIcon className="w-5 h-5" />
                  <span>{hasReadAny ? `Continue Ch ${resumeChapter}` : 'Read Chapter 1'}</span>
                </Link>
              )}

              <button 
                onClick={handleAddToList}
                className={`inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm transition-all duration-200 hover:scale-105 active:scale-95 shadow-lg backdrop-blur-md border ${
                  watchlistEntry
                    ? watchlistEntry.status === 'watching'
                      ? 'bg-purple-500/85 hover:bg-purple-500 border-purple-400/40 text-white'
                      : watchlistEntry.status === 'completed'
                      ? 'bg-emerald-500/85 hover:bg-emerald-500 border-emerald-400/40 text-white'
                      : watchlistEntry.status === 'plan-to-watch'
                      ? 'bg-amber-500/85 hover:bg-amber-500 border-amber-400/40 text-white'
                      : 'bg-red-500/85 hover:bg-red-500 border-red-400/40 text-white'
                    : 'bg-white/10 hover:bg-white/15 border-white/15 hover:border-white/25 text-white'
                }`}
              >
                {watchlistEntry ? (
                  <>
                    {watchlistEntry.status === 'watching' && (
                      <>
                        <span className="text-lg">📖</span>
                        <span>Reading</span>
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
                        <span>Plan to Read</span>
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
                  isManga: true,
                  title: manga.titleEnglish || manga.title || manga.title_english,
                  imageUrl: manga.imageUrl || manga.images?.jpg?.large_image_url || manga.images?.jpg?.image_url,
                }}
              />
              <div className="relative">
                <button
                  onClick={handleShare}
                  className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/15 backdrop-blur-md border border-white/15 hover:border-white/25 text-white px-4 py-3 rounded-xl font-semibold text-sm transition-all duration-200"
                >
                  <ShareIcon className="w-5 h-5" />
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
                  onClick={handleAdminRefreshMeta}
                  disabled={isRefreshingMeta}
                  title="Admin: Force refresh metadata & extras from AniList"
                  className="inline-flex items-center gap-2 bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-60 disabled:cursor-wait backdrop-blur-md border border-amber-400/30 hover:border-amber-300/50 text-amber-200 hover:text-white px-4 py-3 rounded-xl font-semibold text-sm transition-all duration-200"
                >
                  <ArrowPathIcon className={`w-4 h-4 ${isRefreshingMeta ? 'animate-spin' : ''}`} />
                  <span>{isRefreshingMeta ? 'Refreshing…' : 'Refresh'}</span>
                </button>
              )}
            </div>
            {refreshNotice && (
              <div
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border backdrop-blur-md ${
                  refreshNotice.type === 'success'
                    ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200'
                    : 'bg-red-500/15 border-red-400/30 text-red-200'
                }`}
              >
                {refreshNotice.message}
              </div>
            )}

            {/* Synopsis */}
            <div className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6">
              <h2 className="text-xl sm:text-2xl font-display font-bold text-white mb-4 pb-3 border-b border-white/10">
                Synopsis
              </h2>
              <p className="text-gray-300 leading-relaxed whitespace-pre-line">
                {showFullSynopsis || !shouldTruncateSynopsis ? synopsis : `${synopsis.slice(0, 300)}...`}
              </p>
              {shouldTruncateSynopsis && (
                <button
                  onClick={() => setShowFullSynopsis(!showFullSynopsis)}
                  className="text-purple-400 hover:text-purple-300 font-semibold text-sm mt-4 flex items-center gap-1 transition-colors"
                >
                  {showFullSynopsis ? <><span>Show Less</span><ChevronUpIcon className="w-4 h-4" /></> : <><span>Read More</span><ChevronDownIcon className="w-4 h-4" /></>}
                </button>
              )}
            </div>

            {/* Chapters Directory Shelf */}
            {isUpcoming ? (
              <div className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl p-6 border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)]">
                <h2 className="text-xl sm:text-2xl font-display font-bold text-white mb-2 pb-3 border-b border-white/10">
                  Chapters
                </h2>
                <p className="text-gray-400 text-sm pt-2">
                  This manga hasn&apos;t been published yet. Chapters will appear here once it releases.
                </p>
              </div>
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
                      title="Admin: Clear chapter cache & re-resolve from live providers"
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-60 disabled:cursor-wait text-amber-200 hover:text-white border border-amber-400/30 text-xs font-semibold transition-all active:scale-95"
                    >
                      <ArrowPathIcon className={`w-3.5 h-3.5 ${isRefreshingChapters ? 'animate-spin' : ''}`} />
                      <span>{isRefreshingChapters ? 'Refreshing…' : 'Refresh Chapters'}</span>
                    </button>
                  ) : null
                }
              />
            )}

            {/* Pictures */}
            {pictures.length > 0 && (
              <div className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6">
                <h2 className="text-xl sm:text-2xl font-display font-bold text-white mb-4 pb-3 border-b border-white/10">
                  Pictures
                </h2>
                <ImageGallery images={pictures} />
              </div>
            )}

            {/* Characters */}
            {characters.length > 0 && (
              <div className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6">
                <h2 className="text-xl sm:text-2xl font-display font-bold text-white mb-4 pb-3 border-b border-white/10">
                  Characters
                </h2>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {characters.slice(0, 12).map((char, index) => {
                    const charData = char.character || char;
                    const charId = charData.mal_id || charData.malId || `char-${index}`;
                    return <CharacterCard key={charId} character={char} />;
                  })}
                </div>
              </div>
            )}

            {/* Unified Community Panel (Comments + Pulses & Theories) */}
            <section className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-4 border-b border-white/10">
                <div className="inline-flex p-1 rounded-xl bg-white/[0.05] border border-white/[0.10] gap-1">
                  <button
                    type="button"
                    onClick={() => setCommunityTab('comments')}
                    className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                      communityTab === 'comments'
                        ? 'bg-purple-600 text-white shadow-lg shadow-purple-500/20'
                        : 'text-gray-400 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    Comments
                  </button>
                  <button
                    type="button"
                    onClick={() => setCommunityTab('pulses')}
                    className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                      communityTab === 'pulses'
                        ? 'bg-purple-600 text-white shadow-lg shadow-purple-500/20'
                        : 'text-gray-400 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    Pulses &amp; Theories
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
                />
              )}
            </section>

            {/* Seasons & Related */}
            <RelatedSeasonsSection relations={relations} type="manga" loading={loadingRelations} />

            {/* Recommendations */}
            <div className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6">
              <h2 className="text-xl sm:text-2xl font-display font-bold text-white mb-4 pb-3 border-b border-white/10">
                You Might Also Like
              </h2>
              {recommendations.length > 0 ? (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                  {recommendations.map((rec, index) => {
                    const item = rec.entry || rec;
                    const recId = item.mal_id || item.malId;
                    const title = item.title || item.titleEnglish || 'Unknown Title';
                    const img = item.images?.jpg?.image_url || item.imageUrl || '';
                    if (!recId) return null;
                    return (
                      <Link key={`${recId}-${index}`} to={`/manga/${recId}`} className="group">
                        <div className="rounded-xl overflow-hidden border border-white/[0.11] group-hover:border-purple-500/40 transition-all duration-200 group-hover:-translate-y-1 shadow-lg group-hover:shadow-purple-500/15">
                          <img 
                            src={img} 
                            alt={title} 
                            className="w-full group-hover:scale-105 transition-transform duration-300 aspect-[2/3] object-cover"
                          />
                        </div>
                        <p className="text-xs font-semibold text-white group-hover:text-purple-400 transition-colors mt-2 truncate">{title}</p>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <p className="text-gray-400 text-center py-8 text-sm">No recommendations available at the moment.</p>
              )}
            </div>
          </div>

          {/* Info Sidebar */}
          <div className="lg:col-span-1">
            <div className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6 sticky top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto scrollbar-thin">
              <h3 className="text-xl font-display font-bold text-white mb-4 pb-3 border-b border-white/10">
                Information
              </h3>
              <dl className="space-y-3">
                <div><dt className="text-xs uppercase tracking-wider text-gray-400">Type</dt><dd className="text-white font-semibold text-sm mt-0.5">{manga.type}</dd></div>
                <div><dt className="text-xs uppercase tracking-wider text-gray-400">Chapters</dt><dd className="text-white font-semibold text-sm mt-0.5">{manga.chapters || '?'}</dd></div>
                <div><dt className="text-xs uppercase tracking-wider text-gray-400">Volumes</dt><dd className="text-white font-semibold text-sm mt-0.5">{manga.volumes || '?'}</dd></div>
                <div><dt className="text-xs uppercase tracking-wider text-gray-400">Status</dt><dd className="text-white font-semibold text-sm mt-0.5">{manga.status}</dd></div>
                {manga.authors && manga.authors.length > 0 && (
                  <div>
                    <dt className="text-xs uppercase tracking-wider text-gray-400">Authors</dt>
                    <dd className="text-white font-semibold text-sm mt-0.5">
                      {manga.authors.map(a => typeof a === 'string' ? a : a.name).filter(Boolean).join(', ')}
                    </dd>
                  </div>
                )}
              </dl>

              {manga.genres && manga.genres.length > 0 && (
                <div className="mt-6 pt-4 border-t border-white/10">
                  <h4 className="text-xs uppercase tracking-wider text-gray-400 mb-3">Genres</h4>
                  <div className="flex flex-wrap gap-2">
                    {manga.genres.map((g, index) => (
                      <span
                        key={typeof g === 'string' ? `${g}-${index}` : (g.mal_id ?? g.name ?? index)}
                        className="px-2.5 py-1 bg-purple-500/15 border border-purple-500/30 text-purple-300 text-xs font-medium rounded-full"
                      >
                        {typeof g === 'string' ? g : g.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-6 pt-4 border-t border-white/10">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs uppercase tracking-wider text-gray-400">Score</span>
                  <span className="text-2xl font-display font-bold text-yellow-400">⭐ {manga.score ? manga.score.toFixed(2) : 'N/A'}</span>
                </div>
                {manga.scoredBy && <p className="text-xs text-gray-500">{manga.scoredBy.toLocaleString()} users</p>}
                {manga.rank && <p className="text-sm text-purple-300 font-medium mt-2">Ranked #{manga.rank}</p>}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Add to Watchlist Modal */}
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
