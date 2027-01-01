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
    <div className="space-y-3 pt-4 border-t border-white/[0.07]">
      <div className="flex items-center justify-between">
        <div className="flex items-baseline gap-2">
          <label className="text-xs font-medium text-[#b4b4bc]">Genres</label>
          {selectedGenres.length > 0 && (
            <span className="text-[11px] font-mono text-[#ff6b6b] tabular-nums">
              {selectedGenres.length}
            </span>
          )}
        </div>
        {selectedGenres.length > 0 && (
          <button
            type="button"
            onClick={() => onSelectGenre('')}
            className="text-xs text-[#8c8c96] hover:text-[#f4f4f5] inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <XMarkIcon className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {displayedGenres.map((genre) => {
          const active = isGenreSelected(genre);
          return (
            <button
              key={genre}
              type="button"
              onClick={() => handleToggleGenre(genre)}
              aria-pressed={active}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors duration-150 cursor-pointer ${
                active
                  ? 'bg-[#f4f4f5] text-[#0d0d0f]'
                  : 'bg-[#19191d] text-[#b4b4bc] hover:text-[#f4f4f5] hover:bg-[#24242a]'
              }`}
            >
              {active && <CheckIcon className="w-3 h-3 stroke-[2.5]" />}
              <span>{genre}</span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full h-8 flex items-center justify-center gap-1.5 rounded-lg text-xs text-[#8c8c96] hover:text-[#f4f4f5] hover:bg-white/[0.04] font-medium transition-colors cursor-pointer"
      >
        <span>{isExpanded ? 'Show fewer' : `Show all ${ALL_GENRES.length} genres`}</span>
        {isExpanded ? (
          <ChevronUpIcon className="w-3.5 h-3.5" />
        ) : (
          <ChevronDownIcon className="w-3.5 h-3.5" />
        )}
      </button>
    </div>
  );
};

export default CollapsibleGenreFilter;
