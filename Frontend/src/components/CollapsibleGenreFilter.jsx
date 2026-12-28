import { useState, useMemo, useEffect } from 'react';
import { ChevronDownIcon, ChevronUpIcon, XMarkIcon, CheckIcon } from '@heroicons/react/24/outline';
import { ALL_GENRES, POPULAR_GENRES } from '../constants/genres';

const parseSelectedGenres = (value) => {
  if (!value) return [];
  return String(value)
    .split(',')
    .map((g) => g.trim())
    .filter(Boolean);
};

const CollapsibleGenreFilter = ({ selectedGenre, onSelectGenre }) => {
  const selectedGenres = useMemo(() => parseSelectedGenres(selectedGenre), [selectedGenre]);

  const hasNonPopularSelected = useMemo(() => {
    return selectedGenres.some(
      (sel) => !POPULAR_GENRES.some((g) => g.toLowerCase() === sel.toLowerCase())
    );
  }, [selectedGenres]);

  const [isExpanded, setIsExpanded] = useState(hasNonPopularSelected);

  useEffect(() => {
    if (hasNonPopularSelected && !isExpanded) {
      setIsExpanded(true);
    }
  }, [hasNonPopularSelected]);

  const isGenreSelected = (genre) =>
    selectedGenres.some((sel) => sel.toLowerCase() === genre.toLowerCase());

  const handleToggleGenre = (genre) => {
    const exists = isGenreSelected(genre);
    const next = exists
      ? selectedGenres.filter((sel) => sel.toLowerCase() !== genre.toLowerCase())
      : [...selectedGenres, genre];
    onSelectGenre(next.join(','));
  };

  const displayedGenres = isExpanded ? ALL_GENRES : POPULAR_GENRES;

  return (
    <div className="space-y-3 pt-1 border-t border-white/[0.10]">
      <div className="flex items-center justify-between pt-2">
        <div className="flex items-center gap-2">
          <label className="text-sm font-semibold text-gray-200">Genres</label>
          {selectedGenres.length > 0 && (
            <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-primary/20 border border-primary/40 text-[11px] font-bold text-primary">
              {selectedGenres.length}
            </span>
          )}
        </div>
        {selectedGenres.length > 0 && (
          <button
            type="button"
            onClick={() => onSelectGenre('')}
            className="text-xs font-medium text-gray-400 hover:text-primary flex items-center gap-1 transition-colors cursor-pointer"
          >
            <XMarkIcon className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        )}
      </div>

      {/* Selected Summary Hint */}
      {selectedGenres.length === 0 && (
        <p className="text-[11px] text-gray-500 -mt-1">Select one or more genres</p>
      )}

      {/* Genre Pills */}
      <div className="flex flex-wrap gap-2">
        {displayedGenres.map((genre) => {
          const active = isGenreSelected(genre);
          return (
            <button
              key={genre}
              type="button"
              onClick={() => handleToggleGenre(genre)}
              aria-pressed={active}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium transition-all duration-150 cursor-pointer border ${
                active
                  ? 'bg-primary text-white border-primary shadow-glow-sm font-semibold'
                  : 'bg-white/[0.05] text-gray-300 border-white/[0.10] hover:border-primary/45 hover:text-white hover:bg-white/[0.10]'
              }`}
            >
              {active && <CheckIcon className="w-3 h-3 stroke-[2.5]" />}
              <span>{genre}</span>
            </button>
          );
        })}
      </div>

      {/* Expand / Collapse Button */}
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.10] text-xs text-gray-300 hover:text-white font-medium transition-colors cursor-pointer"
      >
        <span>{isExpanded ? 'Show Fewer' : `Show All ${ALL_GENRES.length} Genres`}</span>
        {isExpanded ? (
          <ChevronUpIcon className="w-3.5 h-3.5 text-primary" />
        ) : (
          <ChevronDownIcon className="w-3.5 h-3.5 text-primary" />
        )}
      </button>
    </div>
  );
};

export default CollapsibleGenreFilter;
