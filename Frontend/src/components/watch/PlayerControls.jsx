import {
  ChevronLeftIcon,
  ChevronRightIcon,
  TvIcon,
  LightBulbIcon,
  ForwardIcon,
  FilmIcon,
  ArrowsPointingOutIcon,
  ArrowsPointingInIcon,
} from '@heroicons/react/24/outline';

const PlayerControls = ({
  currentEpisode = 1,
  totalEpisodes = null,
  isMovie = false,
  onPrevEpisode,
  onNextEpisode,
  autoNext = true,
  onToggleAutoNext,
  autoSkip = true,
  onToggleAutoSkip,
  activeServer = 'native',
  isTheater = false,
  onToggleTheater,
  isLightsOff = false,
  onToggleLights,
  isCinema = false,
  onToggleCinema,
  isFullscreen = false,
  onToggleFullscreen,
}) => {
  const isFirst = currentEpisode <= 1;
  const isLast = totalEpisodes && currentEpisode >= totalEpisodes;
  const isNativeServer = activeServer === 'native';
  const isZokoServer = activeServer === 'server2';

  const autoSkipTitle = isNativeServer
    ? 'Auto-skip Intro and Outro (Active on AnimeVerse Native)'
    : isZokoServer
    ? 'Sends ?asi flag to Zoko iframe (full Auto-Skip works best on AnimeVerse Native)'
    : 'Cross-origin embed players block external auto-skip. Switch to AnimeVerse Native for guaranteed Auto-Skip.';

  const toggleClass = (active) =>
    `h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors duration-150 ${
      active
        ? 'bg-[#25252b] text-[#f4f4f5]'
        : 'text-[#8c8c96] hover:text-[#f4f4f5] hover:bg-white/[0.05]'
    }`;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-2">
      {/* Prev / Next Navigation */}
      {!isMovie ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPrevEpisode}
            disabled={isFirst}
            title="Previous Episode (P)"
            className={`h-8 inline-flex items-center gap-1 px-3 rounded-lg text-xs font-medium transition-colors ${
              isFirst
                ? 'text-[#52525b] cursor-not-allowed'
                : 'bg-[#19191d] hover:bg-[#24242a] text-[#f4f4f5]'
            }`}
          >
            <ChevronLeftIcon className="w-3.5 h-3.5" />
            <span>Prev</span>
          </button>

          <span className="text-xs text-[#8c8c96] tabular-nums px-1.5">
            Ep <span className="text-[#f4f4f5] font-medium">{currentEpisode}</span>
            {totalEpisodes ? ` / ${totalEpisodes}` : ''}
          </span>

          <button
            type="button"
            onClick={onNextEpisode}
            disabled={isLast}
            title="Next Episode (N)"
            className={`h-8 inline-flex items-center gap-1 px-3 rounded-lg text-xs font-medium transition-colors ${
              isLast
                ? 'text-[#52525b] cursor-not-allowed'
                : 'bg-[#19191d] hover:bg-[#24242a] text-[#f4f4f5]'
            }`}
          >
            <span>Next</span>
            <ChevronRightIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <span className="text-xs font-medium text-[#b4b4bc]">Feature film</span>
      )}

      {/* Quiet Feature Toggles */}
      <div className="flex flex-wrap items-center gap-1">
        {!isMovie && (
          <button
            type="button"
            onClick={onToggleAutoNext}
            title="Automatically play next episode when current finishes"
            className={toggleClass(autoNext)}
          >
            <ForwardIcon className="w-3.5 h-3.5" />
            <span>Auto-next</span>
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                autoNext ? 'bg-[#4cc38a]' : 'bg-white/20'
              }`}
            />
          </button>
        )}

        <button
          type="button"
          onClick={onToggleAutoSkip}
          title={autoSkipTitle}
          className={toggleClass(autoSkip)}
        >
          <span>Auto-skip</span>
          {!isNativeServer && (
            <span className="text-[10px] text-[#8c8c96]">
              {isZokoServer ? '(Zoko)' : '(Native)'}
            </span>
          )}
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              autoSkip ? (isNativeServer ? 'bg-[#4cc38a]' : 'bg-[#8c8c96]') : 'bg-white/20'
            }`}
          />
        </button>

        <button
          type="button"
          onClick={onToggleTheater}
          title="Theater Mode (T)"
          className={toggleClass(isTheater)}
        >
          <TvIcon className="w-3.5 h-3.5" />
          <span>Theater</span>
        </button>

        <button
          type="button"
          onClick={onToggleLights}
          title="Lights Off / On (L)"
          className={toggleClass(isLightsOff && !isCinema)}
        >
          <LightBulbIcon className="w-3.5 h-3.5" />
          <span>Light</span>
        </button>

        <button
          type="button"
          onClick={onToggleCinema}
          title="Cinema: Lights Off & Hide Browser Tabs (Esc)"
          className={toggleClass(isCinema)}
        >
          <FilmIcon className="w-3.5 h-3.5" />
          <span>Cinema</span>
        </button>

        <button
          type="button"
          onClick={onToggleFullscreen}
          title={isFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen (F)'}
          aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#8c8c96] hover:text-[#f4f4f5] hover:bg-white/[0.05] transition-colors"
        >
          {isFullscreen ? (
            <ArrowsPointingInIcon className="w-3.5 h-3.5" />
          ) : (
            <ArrowsPointingOutIcon className="w-3.5 h-3.5" />
          )}
        </button>
      </div>
    </div>
  );
};

export default PlayerControls;
