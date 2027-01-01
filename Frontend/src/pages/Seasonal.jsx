import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { animeService } from '../services/animeService';
import AnimeGrid from '../components/AnimeGrid';
import Loader from '../components/Loader';
import { TvIcon } from '@heroicons/react/24/outline';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const VALID_SEASONS = ['winter', 'spring', 'summer', 'fall'];

const getCurrentSeason = () => {
  const month = new Date().getMonth() + 1;
  if (month >= 1 && month <= 3) return 'winter';
  if (month >= 4 && month <= 6) return 'spring';
  if (month >= 7 && month <= 9) return 'summer';
  return 'fall';
};

const Seasonal = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentYear = new Date().getFullYear();
  const defaultSeason = getCurrentSeason();
  const years = Array.from({ length: 10 }, (_, i) => currentYear - i);

  const rawSeason = searchParams.get('season');
  const selectedSeason = VALID_SEASONS.includes(rawSeason) ? rawSeason : defaultSeason;

  const rawYear = searchParams.get('year');
  const parsedYear = rawYear && /^\d{4}$/.test(rawYear) ? Number.parseInt(rawYear, 10) : NaN;
  const selectedYear = years.includes(parsedYear) ? parsedYear : currentYear;

  const setSelectedSeason = (season) => {
    const nextSeason = VALID_SEASONS.includes(season) ? season : defaultSeason;
    const nextParams = new URLSearchParams(searchParams);
    if (nextSeason === defaultSeason) {
      nextParams.delete('season');
    } else {
      nextParams.set('season', nextSeason);
    }
    setSearchParams(nextParams, { replace: true });
  };

  const setSelectedYear = (year) => {
    const nextYear = years.includes(year) ? year : currentYear;
    const nextParams = new URLSearchParams(searchParams);
    if (nextYear === currentYear) {
      nextParams.delete('year');
    } else {
      nextParams.set('year', String(nextYear));
    }
    setSearchParams(nextParams, { replace: true });
  };

  const [anime, setAnime] = useState([]);
  const [loading, setLoading] = useState(true);

  const seasonName = selectedSeason.charAt(0).toUpperCase() + selectedSeason.slice(1);
  useDocumentTitle(`${seasonName} ${selectedYear} Seasonal Anime`);

  useEffect(() => {
    let isMounted = true;
    const fetchSeasonalAnime = async () => {
      try {
        setLoading(true);
        const response = await animeService.getSeasonalAnime(selectedYear, selectedSeason);
        if (isMounted) setAnime(response.data || []);
      } catch (error) {
        if (!isMounted) return;
        console.error('Error fetching seasonal anime:', error);
        setAnime([]);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchSeasonalAnime();
    return () => {
      isMounted = false;
    };
  }, [selectedYear, selectedSeason]);

  return (
    <div className="min-h-screen bg-[#0d0d0f] pt-6 sm:pt-8 pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <header className="mb-8">
          <div className="flex items-baseline justify-between gap-4">
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#f4f4f5]">
              Seasonal anime
            </h1>
            {!loading && anime.length > 0 && (
              <span className="text-xs font-mono tabular-nums text-[#8c8c96]">
                {anime.length} titles
              </span>
            )}
          </div>
          <p className="text-sm text-[#8c8c96] mt-1.5">
            {seasonName} {selectedYear} lineup — currently airing titles show next-episode countdowns
          </p>
        </header>

        {/* Underline season tabs + compact year select */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div className="flex items-center gap-6 border-b border-white/[0.08] overflow-x-auto scrollbar-none">
            {VALID_SEASONS.map((season) => {
              const isActive = selectedSeason === season;
              const label = season.charAt(0).toUpperCase() + season.slice(1);
              return (
                <button
                  key={season}
                  type="button"
                  onClick={() => setSelectedSeason(season)}
                  className={`relative pb-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'text-[#f4f4f5]'
                      : 'text-[#8c8c96] hover:text-[#d4d4d9]'
                  }`}
                >
                  {label}
                  {isActive && (
                    <span className="absolute inset-x-0 bottom-[-1px] h-[2px] bg-[#ff6b6b] rounded-full" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <label htmlFor="seasonal-year" className="text-xs text-[#8c8c96]">
              Year
            </label>
            <select
              id="seasonal-year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
              className="bg-[#141417] border border-white/[0.08] text-[#f4f4f5] rounded-lg px-3 py-1.5 text-sm font-mono tabular-nums focus:outline-none focus:border-white/25 transition-colors cursor-pointer"
            >
              {years.map((year) => (
                <option key={year} value={year} className="bg-[#141417] text-[#f4f4f5]">
                  {year}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <Loader />
        ) : anime.length === 0 ? (
          <div className="py-20 text-center">
            <TvIcon className="w-8 h-8 text-[#8c8c96] mx-auto mb-3" />
            <h2 className="text-lg font-medium text-[#f4f4f5] mb-1">No anime found</h2>
            <p className="text-sm text-[#8c8c96]">Try selecting a different season or year</p>
          </div>
        ) : (
          <AnimeGrid anime={anime} loading={false} columns={5} />
        )}
      </div>
    </div>
  );
};

export default Seasonal;
