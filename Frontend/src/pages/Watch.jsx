import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { animeService } from '../services/animeService';
import { watchlistService } from '../services/watchlistService';
import { watchStorage } from '../utils/watchStorage';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

// Watch Sub-components
import VideoPlayer from '../components/watch/VideoPlayer';
import NativePlayer from '../components/watch/NativePlayer';
import ServerSwitcher from '../components/watch/ServerSwitcher';
import PlayerControls from '../components/watch/PlayerControls';
import EpisodeSelector from '../components/watch/EpisodeSelector';
import CinemaOverlay from '../components/watch/CinemaOverlay';
import RelatedAnimeList from '../components/watch/RelatedAnimeList';
import RelatedSeasonsSection from '../components/RelatedSeasonsSection';
import CommentsSection from '../components/CommentsSection';
import AdultStreamNotice from '../components/watch/AdultStreamNotice';

// Icons
import {
  ChevronLeftIcon,
  StarIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  InformationCircleIcon,
} from '@heroicons/react/24/solid';

const Watch = () => {
  const { id, episode } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated, loading: authLoading } = useAuth();
  const playerContainerRef = useRef(null);

  // Core Data States
  const [anime, setAnime] = useState(null);
  const [recommendations, setRecommendations] = useState([]);
  const [relations, setRelations] = useState([]);
  const [episodeList, setEpisodeList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [loadingRelations, setLoadingRelations] = useState(false);
  const [error, setError] = useState(null);
  const [showFullSynopsis, setShowFullSynopsis] = useState(false);

  // Player Configuration States
  const [activeServer, setActiveServer] = useState(() => watchStorage.getServerPreference());
  const [track, setTrack] = useState(() => watchStorage.getTrackPreference());
  const [autoNext, setAutoNext] = useState(() => watchStorage.getAutoNext());
  const [autoSkip, setAutoSkip] = useState(() => watchStorage.getAutoSkip());
  const [isTheater, setIsTheater] = useState(() => watchStorage.getTheaterMode());
  const [isLightsOff, setIsLightsOff] = useState(false);
  const [isCinema, setIsCinema] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const lightsOffEnteredFullscreenRef = useRef(false);

  // Sync fullscreen state for PlayerControls icon and Cinema exit
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(
        Boolean(
          document.fullscreenElement &&
            document.fullscreenElement !== document.documentElement &&
            playerContainerRef.current?.contains(document.fullscreenElement)
        )
      );
      if (lightsOffEnteredFullscreenRef.current && !document.fullscreenElement) {
        lightsOffEnteredFullscreenRef.current = false;
        if (playerContainerRef.current) {
          playerContainerRef.current.style.maxHeight = '';
          playerContainerRef.current.style.maxWidth = '';
        }
        setIsCinema(false);
        setIsLightsOff(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  // Watch Progress States
  const [watchedEpisodes, setWatchedEpisodes] = useState(() => watchStorage.getWatchedEpisodes(id));

  // Reset watched episodes whenever the anime changes
  useEffect(() => {
    setWatchedEpisodes(id ? watchStorage.getWatchedEpisodes(id) : []);
  }, [id]);

  // Current Episode Number
  const currentEpisode = useMemo(() => {
    const epNum = parseInt(episode, 10);
    return isNaN(epNum) || epNum < 1 ? 1 : epNum;
  }, [episode]);

  // Total Episodes & Movie detection
  const totalEpisodes = useMemo(() => {
    if (anime?.episodes > 0) return anime.episodes;
    if (Array.isArray(episodeList) && episodeList.length > 0) return episodeList.length;
    return null;
  }, [anime, episodeList]);

  const isMovie = useMemo(() => {
    if (!anime) return false;
    return anime.type === 'Movie' || anime.episodes === 1;
  }, [anime]);

  const currentEpisodeInfo = useMemo(() => {
    if (!episodeList || !Array.isArray(episodeList)) return null;
    return episodeList.find((ep) => (ep.episode || ep.mal_id) === currentEpisode);
  }, [episodeList, currentEpisode]);

  const currentEpisodeTitle = currentEpisodeInfo?.title || currentEpisodeInfo?.fullTitle || '';

  // Dynamic Browser Tab Title
  const animeTitle = anime?.title || anime?.titleEnglish || '';
  useDocumentTitle(animeTitle ? `${animeTitle} - Episode ${currentEpisode}` : 'Watch Anime');

  // Initial redirect if no episode param provided in URL
  useEffect(() => {
    if (!episode && id) {
      const lastEp = watchStorage.getLastWatched(id) || 1;
      navigate(`/watch/${id}/${lastEp}`, { replace: true });
    }
  }, [id, episode, navigate]);

  // Fetch Anime Details
  useEffect(() => {
    if (!id) return;
    let isCancelled = false;

    const fetchDetails = async () => {
      try {
        setLoading(true);
        setError(null);
        setAnime(null);
        const res = await animeService.getById(id);
        if (isCancelled) return;
        if (res.success && res.data) {
          setAnime(res.data);
        } else {
          setError('Failed to load anime details.');
        }
      } catch (err) {
        if (isCancelled) return;
        console.error('Error fetching anime details for watch page:', err);
        setError('Failed to load anime details.');
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    };

    fetchDetails();
    return () => {
      isCancelled = true;
    };
  }, [id]);

  // Fetch Recommendations (non-blocking)
  useEffect(() => {
    if (!id) return;
    let isCancelled = false;

    setRecommendations([]);
    setRelations([]);

    const fetchRecs = async () => {
      try {
        setLoadingRecs(true);
        setLoadingRelations(true);
        const res = await animeService.getExtras(id);
        if (isCancelled) return;
        if (res.success && res.data) {
          setRecommendations(res.data.recommendations || []);
          setRelations(res.data.relations || []);
        }
      } catch (err) {
        if (isCancelled) return;
        console.warn('Could not load anime extras:', err);
      } finally {
        if (!isCancelled) {
          setLoadingRecs(false);
          setLoadingRelations(false);
        }
      }
    };

    fetchRecs();
    return () => {
      isCancelled = true;
    };
  }, [id]);

  // Fetch Episode List with Titles
  useEffect(() => {
    if (!id) return;
    let isCancelled = false;

    setEpisodeList([]);

    const fetchEpisodes = async () => {
      try {
        const res = await animeService.getEpisodes(id);
        if (isCancelled) return;
        if (res?.success && Array.isArray(res.data)) {
          setEpisodeList(res.data);
        }
      } catch (err) {
        if (isCancelled) return;
        console.warn('Could not load episode list:', err);
      }
    };

    fetchEpisodes();
    return () => {
      isCancelled = true;
    };
  }, [id]);

  // Sync Watchlist History for Authenticated Users
  useEffect(() => {
    if (!id || authLoading || !isAuthenticated) return;
    let isCancelled = false;

    const syncWatchlist = async () => {
      try {
        const entry = await watchlistService.checkInWatchlist(id);
        if (isCancelled) return;
        if (entry && entry.episodesWatched > 0) {
          const list = [];
          for (let i = 1; i <= entry.episodesWatched; i++) {
            list.push(i);
          }
          // Merge remote watched with local storage for the current anime (avoids leaking prior-anime state)
          const localForAnime = watchStorage.getWatchedEpisodes(id);
          setWatchedEpisodes(Array.from(new Set([...localForAnime, ...list])));
        }
      } catch (err) {
        if (isCancelled) return;
        console.warn('Watchlist sync check failed:', err);
      }
    };

    syncWatchlist();
    return () => {
      isCancelled = true;
    };
  }, [id, isAuthenticated, authLoading]);

  // Mark Episode Watched (Local & Remote)
  const markEpisodeWatched = useCallback(
    (epNum) => {
      if (!id || !epNum) return;
      const num = Number(epNum);

      // Update Local Storage
      watchStorage.markEpisodeWatched(id, num);
      setWatchedEpisodes((prev) => (prev.includes(num) ? prev : [...prev, num]));

      // Update Remote Watchlist if authenticated
      if (isAuthenticated) {
        watchlistService.updateProgress(id, num, anime, totalEpisodes);
      }
    },
    [id, isAuthenticated, anime, totalEpisodes]
  );

  // Set last watched when navigating to an episode & record to history
  useEffect(() => {
    if (id && currentEpisode) {
      watchStorage.setLastWatched(id, currentEpisode);
      if (anime) {
        watchStorage.recordHistory({
          malId: id,
          title: anime.title || anime.titleEnglish || 'Unknown Anime',
          imageUrl: anime.imageUrl,
          episode: currentEpisode,
          totalEpisodes: totalEpisodes || anime.episodes,
        });
      }
    }
  }, [id, currentEpisode, anime, totalEpisodes]);

  // Episode Selection Handler
  const handleSelectEpisode = useCallback(
    (epNum) => {
      if (epNum === currentEpisode) return;
      navigate(`/watch/${id}/${epNum}`);
    },
    [id, currentEpisode, navigate]
  );

  // Next / Previous Navigation
  const handleNextEpisode = useCallback(() => {
    if (totalEpisodes && currentEpisode >= totalEpisodes) return;
    const nextEp = currentEpisode + 1;
    handleSelectEpisode(nextEp);
  }, [currentEpisode, totalEpisodes, handleSelectEpisode]);

  const handlePrevEpisode = useCallback(() => {
    if (currentEpisode <= 1) return;
    const prevEp = currentEpisode - 1;
    handleSelectEpisode(prevEp);
  }, [currentEpisode, handleSelectEpisode]);

  // Episode Completion (Auto-Next trigger)
  const handleEpisodeComplete = useCallback(() => {
    markEpisodeWatched(currentEpisode);

    if (autoNext) {
      if (!totalEpisodes || currentEpisode < totalEpisodes) {
        handleNextEpisode();
      }
    }
  }, [markEpisodeWatched, currentEpisode, autoNext, totalEpisodes, handleNextEpisode]);

  // Progress Logger (Auto-mark as watched at 85% progress)
  const handleProgress = useCallback(
    (currentTime, duration) => {
      if (!duration || duration <= 0) return;
      if (currentTime / duration >= 0.85) {
        if (!watchedEpisodes.includes(currentEpisode)) {
          markEpisodeWatched(currentEpisode);
        }
      }
    },
    [currentEpisode, watchedEpisodes, markEpisodeWatched]
  );

  // Toggle Handlers
  const handleServerChange = useCallback(
    (server) => {
      setActiveServer(server);
      watchStorage.setServerPreference(server);
      if (server !== 'server2' && track === 'hsub') {
        setTrack('sub');
        watchStorage.setTrackPreference('sub');
      }
    },
    [track]
  );

  const handleTrackChange = useCallback((newTrack) => {
    setTrack(newTrack);
    watchStorage.setTrackPreference(newTrack);
  }, []);

  const handleToggleAutoNext = useCallback(() => {
    setAutoNext((prev) => {
      const nextVal = !prev;
      watchStorage.setAutoNext(nextVal);
      return nextVal;
    });
  }, []);

  const handleToggleAutoSkip = useCallback(() => {
    setAutoSkip((prev) => {
      const nextVal = !prev;
      watchStorage.setAutoSkip(nextVal);
      return nextVal;
    });
  }, []);

  const handleToggleTheater = useCallback(() => {
    setIsTheater((prev) => {
      const nextVal = !prev;
      watchStorage.setTheaterMode(nextVal);
      if (nextVal) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return nextVal;
    });
  }, []);

  const handleCloseLights = useCallback(() => {
    setIsLightsOff(false);
    setIsCinema(false);
    if (playerContainerRef.current) {
      playerContainerRef.current.style.maxHeight = '';
      playerContainerRef.current.style.maxWidth = '';
    }
    if (
      lightsOffEnteredFullscreenRef.current &&
      document.fullscreenElement === document.documentElement
    ) {
      lightsOffEnteredFullscreenRef.current = false;
      document.exitFullscreen?.().catch?.(() => {});
    }
  }, []);

  const handleToggleLights = useCallback(() => {
    if (isCinema) {
      // Switch from Cinema (fullscreen) back to normal Lights Off? Or turn off?
      // Turning off completely keeps behavior predictable.
      handleCloseLights();
      return;
    }
    setIsLightsOff((prev) => !prev);
  }, [isCinema, handleCloseLights]);

  const handleToggleCinema = useCallback(() => {
    if (isCinema) {
      handleCloseLights();
      return;
    }
    if (playerContainerRef.current) {
      const rect = playerContainerRef.current.getBoundingClientRect();
      if (rect.height > 0 && rect.width > 0) {
        playerContainerRef.current.style.maxHeight = `${Math.round(rect.height)}px`;
        playerContainerRef.current.style.maxWidth = `${Math.round(rect.width)}px`;
      }
    }
    setIsLightsOff(true);
    setIsCinema(true);
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement
        .requestFullscreen()
        .then(() => {
          lightsOffEnteredFullscreenRef.current = true;
        })
        .catch(() => {});
    }
  }, [isCinema, handleCloseLights]);

  const handleToggleFullscreen = useCallback(() => {
    if (!playerContainerRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch?.(() => {});
    } else {
      playerContainerRef.current.requestFullscreen?.().catch?.(() => {});
    }
  }, []);

  // Keyboard Shortcuts Listener
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Ignore keystrokes inside input / textarea or browser modifier shortcuts
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) ||
        e.target.isContentEditable
      ) {
        return;
      }

      switch (e.key.toLowerCase()) {
        case 'n':
          e.preventDefault();
          handleNextEpisode();
          break;
        case 'p':
          e.preventDefault();
          handlePrevEpisode();
          break;
        case 's':
          e.preventDefault();
          {
            const serverCycle = {
              native: 'server1',
              server1: 'server2',
              server2: 'server3',
              server3: 'server4',
              server4: 'native',
            };
            handleServerChange(serverCycle[activeServer] || 'native');
          }
          break;
        case 't':
          e.preventDefault();
          handleToggleTheater();
          break;
        case 'l':
          e.preventDefault();
          handleToggleLights();
          break;
        case 'f':
          if (activeServer === 'native') break;
          e.preventDefault();
          handleToggleFullscreen();
          break;
        case 'escape':
          if (isLightsOff) handleCloseLights();
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleNextEpisode,
    handlePrevEpisode,
    handleServerChange,
    handleToggleTheater,
    handleToggleLights,
    handleCloseLights,
    handleToggleFullscreen,
    activeServer,
    isLightsOff,
  ]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0d0d0f]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-white/10 border-t-[#f4f4f5] rounded-full animate-spin" />
          <p className="text-[#8c8c96] text-sm">Loading stream</p>
        </div>
      </div>
    );
  }

  if (error || !anime) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0d0d0f] px-4">
        <div className="text-center max-w-md py-8">
          <InformationCircleIcon className="w-10 h-10 text-[#8c8c96] mx-auto mb-3" />
          <h2 className="text-xl font-display font-medium text-[#f4f4f5] mb-2">Anime not found</h2>
          <p className="text-[#8c8c96] text-sm mb-6">
            {error || 'Unable to load episode information for this anime.'}
          </p>
          <Link
            to="/browse"
            className="h-10 inline-flex items-center gap-1.5 bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] px-5 rounded-lg text-sm font-semibold transition-colors"
          >
            <ChevronLeftIcon className="w-4 h-4" />
            <span>Browse anime</span>
          </Link>
        </div>
      </div>
    );
  }

  const title = anime.title || anime.titleEnglish || 'Unknown Anime';
  const synopsis = anime.synopsis || 'No synopsis available.';
  const shouldTruncate = synopsis.length > 320;
  const genreNames = (anime.genres || [])
    .map((g) => (typeof g === 'string' ? g : g?.name || g?.title))
    .filter(Boolean);

  return (
    <div className="min-h-screen bg-[#0d0d0f] text-[#f4f4f5] pb-20">
      {/* Lights-Off Cinema Backdrop */}
      <CinemaOverlay isLightsOff={isLightsOff} onClose={handleCloseLights} />

      {/* Main Container */}
      <div
        className={`mx-auto px-4 sm:px-6 lg:px-8 pt-20 ${
          isTheater ? 'max-w-[1680px]' : 'max-w-[1400px]'
        }`}
      >
        {/* Breadcrumb Navigation */}
        <div className="flex items-center justify-between py-3 mb-2 text-xs text-[#8c8c96]">
          <div className="flex items-center gap-2 overflow-hidden whitespace-nowrap">
            <Link to="/" className="hover:text-[#f4f4f5] transition-colors">
              Home
            </Link>
            <span className="text-white/20">/</span>
            <Link to="/browse" className="hover:text-[#f4f4f5] transition-colors">
              Anime
            </Link>
            <span className="text-white/20">/</span>
            <Link to={`/anime/${id}`} className="hover:text-[#f4f4f5] transition-colors truncate max-w-[200px] sm:max-w-xs">
              {title}
            </Link>
            <span className="text-white/20">/</span>
            <span className="text-[#f4f4f5] font-medium tabular-nums">
              {isMovie ? 'Movie' : `Episode ${currentEpisode}`}
            </span>
          </div>

          <Link
            to={`/anime/${id}`}
            className="flex items-center gap-1 text-[#8c8c96] hover:text-[#f4f4f5] text-xs transition-colors shrink-0"
          >
            <ChevronLeftIcon className="w-3.5 h-3.5" />
            <span>Details</span>
          </Link>
        </div>

        {/* =========================================================================
            THEATER MODE LAYOUT (Single Column Player, Controls & Episodes below)
        ========================================================================= */}
        {isTheater ? (
          <div className="space-y-4">
            {/* Currently Playing Episode Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1 text-sm">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-xs font-mono text-[#ff6b6b] font-medium shrink-0 tabular-nums">
                  {isMovie ? 'Movie' : `Ep ${currentEpisode}`}
                </span>
                <span className="text-white/20">·</span>
                {currentEpisodeTitle ? (
                  <span className="text-[#f4f4f5] font-medium text-sm sm:text-base truncate" title={currentEpisodeTitle}>
                    {currentEpisodeTitle}
                  </span>
                ) : (
                  <span className="text-[#d4d4d9] font-medium text-sm truncate">
                    {title} — Episode {currentEpisode}
                  </span>
                )}
              </div>
              {totalEpisodes && !isMovie && (
                <span className="text-xs font-mono text-[#8c8c96] tabular-nums shrink-0">
                  {currentEpisode} / {totalEpisodes}
                </span>
              )}
            </div>

            {/* Player Container */}
            {activeServer === 'native' ? (
              <NativePlayer
                containerRef={playerContainerRef}
                malId={id}
                anilistId={anime?.anilistId || anime?.id}
                currentEpisode={currentEpisode}
                track={track}
                autoSkip={autoSkip}
                autoNext={autoNext}
                onEpisodeComplete={handleEpisodeComplete}
                onProgress={handleProgress}
                onServerSwitch={handleServerChange}
                isLightsOff={isLightsOff}
                isTheater={isTheater}
              />
            ) : (
              <VideoPlayer
                containerRef={playerContainerRef}
                malId={id}
                anilistId={anime?.anilistId || anime?.id}
                currentEpisode={currentEpisode}
                activeServer={activeServer}
                track={track}
                autoSkip={autoSkip}
                autoNext={autoNext}
                onEpisodeComplete={handleEpisodeComplete}
                onProgress={handleProgress}
                onServerSwitch={handleServerChange}
                isLightsOff={isLightsOff}
                isTheater={isTheater}
              />
            )}

            {/* Server Switcher Bar */}
            <ServerSwitcher
              activeServer={activeServer}
              onServerChange={handleServerChange}
              track={track}
              onTrackChange={handleTrackChange}
            />

            {/* Player Controls Bar */}
            <PlayerControls
              currentEpisode={currentEpisode}
              totalEpisodes={totalEpisodes}
              isMovie={isMovie}
              onPrevEpisode={handlePrevEpisode}
              onNextEpisode={handleNextEpisode}
              autoNext={autoNext}
              onToggleAutoNext={handleToggleAutoNext}
              autoSkip={autoSkip}
              onToggleAutoSkip={handleToggleAutoSkip}
              activeServer={activeServer}
              isTheater={isTheater}
              onToggleTheater={handleToggleTheater}
              isLightsOff={isLightsOff}
              onToggleLights={handleToggleLights}
              isCinema={isCinema}
              onToggleCinema={handleToggleCinema}
              isFullscreen={isFullscreen}
              onToggleFullscreen={handleToggleFullscreen}
            />

            {/* Adult 18+ Streaming Helper (shown only for Rx / Hentai) */}
            <AdultStreamNotice anime={anime} />

            {/* Below Player in Theater Mode: 2 Columns (Meta + Episodes) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4">
              <div className="lg:col-span-8 space-y-6">
                {/* Anime Details (Borderless Editorial) */}
                <div className="pt-4 border-t border-white/[0.07]">
                  <div className="flex flex-wrap items-baseline justify-between gap-3 mb-2">
                    <h1 className="text-2xl sm:text-3xl font-display font-medium text-[#f4f4f5] tracking-[-0.02em]">
                      {title}
                    </h1>
                    {anime.score && (
                      <div className="inline-flex items-center gap-1.5 text-sm font-mono tabular-nums">
                        <StarIcon className="w-4 h-4 text-[#ff6b6b]" />
                        <span className="text-[#f4f4f5] font-medium">{Number(anime.score).toFixed(2)}</span>
                      </div>
                    )}
                  </div>

                  {anime.title_japanese && (
                    <p className="text-xs text-[#8c8c96] mb-3" lang="ja">{anime.title_japanese}</p>
                  )}

                  {/* Clean inline metadata */}
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mb-4 text-xs text-[#b4b4bc] tabular-nums">
                    {anime.year && <span>{anime.year}</span>}
                    {anime.status && (
                      <>
                        <span className="text-white/20">·</span>
                        <span>{anime.status}</span>
                      </>
                    )}
                    {totalEpisodes && (
                      <>
                        <span className="text-white/20">·</span>
                        <span>{totalEpisodes} episodes</span>
                      </>
                    )}
                    {genreNames.length > 0 && (
                      <>
                        <span className="text-white/20">·</span>
                        <span className="text-[#8c8c96]">{genreNames.join(' · ')}</span>
                      </>
                    )}
                  </div>

                  <p className="text-[#d4d4d9] text-sm leading-[1.7] max-w-[70ch] whitespace-pre-line">
                    {shouldTruncate && !showFullSynopsis
                      ? `${synopsis.slice(0, 320).trimEnd()}…`
                      : synopsis}
                  </p>
                  {shouldTruncate && (
                    <button
                      type="button"
                      onClick={() => setShowFullSynopsis(!showFullSynopsis)}
                      className="mt-2.5 text-xs text-[#ff6b6b] hover:text-[#ff8585] font-medium inline-flex items-center gap-1"
                    >
                      <span>{showFullSynopsis ? 'Show less' : 'Read more'}</span>
                      {showFullSynopsis ? (
                        <ChevronUpIcon className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDownIcon className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}

                  <div id="disqus_thread" className="mt-8 pt-6 border-t border-white/[0.07]" />
                </div>

                {/* Per-Episode Comments */}
                {anime?._id && (
                  <CommentsSection
                    targetId={anime._id}
                    type="anime"
                    episode={isMovie ? null : currentEpisode}
                  />
                )}

                {/* Seasons & Related */}
                <RelatedSeasonsSection
                  relations={relations}
                  type="anime"
                  loading={loadingRelations}
                />

                {/* Recommendations */}
                <RelatedAnimeList
                  recommendations={recommendations}
                  loading={loadingRecs}
                />
              </div>

              {/* Episode Selector (Right Column in Theater Mode) */}
              <div className="lg:col-span-4 self-start">
                <EpisodeSelector
                  totalEpisodes={totalEpisodes}
                  currentEpisode={currentEpisode}
                  watchedEpisodes={watchedEpisodes}
                  episodeList={episodeList}
                  onSelectEpisode={handleSelectEpisode}
                  isMovie={isMovie}
                />
              </div>
            </div>
          </div>
        ) : (
          /* =========================================================================
              DEFAULT 2-COLUMN DESKTOP LAYOUT (Player 70%, Episode Selector 30%)
          ========================================================================= */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Column: Player & Meta (~70%) */}
            <div className="lg:col-span-8 xl:col-span-8 space-y-4">
              {/* Currently Playing Episode Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1 text-sm">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xs font-mono text-[#ff6b6b] font-medium shrink-0 tabular-nums">
                    {isMovie ? 'Movie' : `Ep ${currentEpisode}`}
                  </span>
                  <span className="text-white/20">·</span>
                  {currentEpisodeTitle ? (
                    <span className="text-[#f4f4f5] font-medium text-sm sm:text-base truncate" title={currentEpisodeTitle}>
                      {currentEpisodeTitle}
                    </span>
                  ) : (
                    <span className="text-[#d4d4d9] font-medium text-sm truncate">
                      {title} — Episode {currentEpisode}
                    </span>
                  )}
                </div>
                {totalEpisodes && !isMovie && (
                  <span className="text-xs font-mono text-[#8c8c96] tabular-nums shrink-0">
                    {currentEpisode} / {totalEpisodes}
                  </span>
                )}
              </div>

              {/* Player Container */}
              {activeServer === 'native' ? (
                <NativePlayer
                  containerRef={playerContainerRef}
                  malId={id}
                  anilistId={anime?.anilistId || anime?.id}
                  currentEpisode={currentEpisode}
                  track={track}
                  autoSkip={autoSkip}
                  autoNext={autoNext}
                  onEpisodeComplete={handleEpisodeComplete}
                  onProgress={handleProgress}
                  onServerSwitch={handleServerChange}
                  isLightsOff={isLightsOff}
                  isTheater={isTheater}
                />
              ) : (
                <VideoPlayer
                  containerRef={playerContainerRef}
                  malId={id}
                  anilistId={anime?.anilistId || anime?.id}
                  currentEpisode={currentEpisode}
                  activeServer={activeServer}
                  track={track}
                  autoSkip={autoSkip}
                  autoNext={autoNext}
                  onEpisodeComplete={handleEpisodeComplete}
                  onProgress={handleProgress}
                  onServerSwitch={handleServerChange}
                  isLightsOff={isLightsOff}
                  isTheater={isTheater}
                />
              )}

              {/* Server Switcher Bar */}
              <ServerSwitcher
                activeServer={activeServer}
                onServerChange={handleServerChange}
                track={track}
                onTrackChange={handleTrackChange}
              />

              {/* Controls Bar */}
              <PlayerControls
                currentEpisode={currentEpisode}
                totalEpisodes={totalEpisodes}
                isMovie={isMovie}
                onPrevEpisode={handlePrevEpisode}
                onNextEpisode={handleNextEpisode}
                autoNext={autoNext}
                onToggleAutoNext={handleToggleAutoNext}
                autoSkip={autoSkip}
                onToggleAutoSkip={handleToggleAutoSkip}
                activeServer={activeServer}
                isTheater={isTheater}
                onToggleTheater={handleToggleTheater}
                isLightsOff={isLightsOff}
                onToggleLights={handleToggleLights}
                isCinema={isCinema}
                onToggleCinema={handleToggleCinema}
                isFullscreen={isFullscreen}
                onToggleFullscreen={handleToggleFullscreen}
              />

              {/* Adult 18+ Streaming Helper (shown only for Rx / Hentai) */}
              <AdultStreamNotice anime={anime} />

              {/* Mobile Episode Selector (appears here only on small screens) */}
              <div className="block lg:hidden">
                <EpisodeSelector
                  totalEpisodes={totalEpisodes}
                  currentEpisode={currentEpisode}
                  watchedEpisodes={watchedEpisodes}
                  episodeList={episodeList}
                  onSelectEpisode={handleSelectEpisode}
                  isMovie={isMovie}
                />
              </div>

              {/* Anime Meta Details (Borderless Editorial) */}
              <div className="pt-6 border-t border-white/[0.07] space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <h1 className="text-xl sm:text-2xl font-display font-medium text-[#f4f4f5] tracking-[-0.02em]">
                    {title}
                  </h1>
                  {anime.score && (
                    <div className="inline-flex items-center gap-1.5 text-sm font-mono tabular-nums">
                      <StarIcon className="w-4 h-4 text-[#ff6b6b]" />
                      <span className="text-[#f4f4f5] font-medium">{Number(anime.score).toFixed(2)}</span>
                    </div>
                  )}
                </div>

                {anime.title_japanese && (
                  <p className="text-xs text-[#8c8c96]" lang="ja">{anime.title_japanese}</p>
                )}

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#b4b4bc] tabular-nums">
                  {anime.year && <span>{anime.year}</span>}
                  {anime.status && (
                    <>
                      <span className="text-white/20">·</span>
                      <span>{anime.status}</span>
                    </>
                  )}
                  {totalEpisodes && (
                    <>
                      <span className="text-white/20">·</span>
                      <span>{totalEpisodes} episodes</span>
                    </>
                  )}
                  {genreNames.length > 0 && (
                    <>
                      <span className="text-white/20">·</span>
                      <span className="text-[#8c8c96]">{genreNames.join(' · ')}</span>
                    </>
                  )}
                </div>

                <p className="text-[#d4d4d9] text-sm leading-[1.7] max-w-[70ch] whitespace-pre-line pt-1">
                  {shouldTruncate && !showFullSynopsis
                    ? `${synopsis.slice(0, 320).trimEnd()}…`
                    : synopsis}
                </p>
                {shouldTruncate && (
                  <button
                    type="button"
                    onClick={() => setShowFullSynopsis(!showFullSynopsis)}
                    className="text-xs text-[#ff6b6b] hover:text-[#ff8585] font-medium inline-flex items-center gap-1"
                  >
                    <span>{showFullSynopsis ? 'Show less' : 'Read more'}</span>
                    {showFullSynopsis ? (
                      <ChevronUpIcon className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDownIcon className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>

              {/* Per-Episode Comments */}
              {anime?._id && (
                <CommentsSection
                  targetId={anime._id}
                  type="anime"
                  episode={isMovie ? null : currentEpisode}
                />
              )}

              {/* Seasons & Related */}
              <RelatedSeasonsSection
                relations={relations}
                type="anime"
                loading={loadingRelations}
              />

              {/* Related / Recommendations */}
              <RelatedAnimeList
                recommendations={recommendations}
                loading={loadingRecs}
              />
            </div>

            {/* Right Column: Sticky Episode Selector (~30%) */}
            <div className="hidden lg:block lg:col-span-4 xl:col-span-4 self-start">
              <div className="sticky top-20">
                <EpisodeSelector
                  totalEpisodes={totalEpisodes}
                  currentEpisode={currentEpisode}
                  watchedEpisodes={watchedEpisodes}
                  episodeList={episodeList}
                  onSelectEpisode={handleSelectEpisode}
                  isMovie={isMovie}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Watch;

