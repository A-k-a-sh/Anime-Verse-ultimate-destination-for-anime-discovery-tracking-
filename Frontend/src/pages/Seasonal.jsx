import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { animeService } from '../services/animeService';
import AnimeGrid from '../components/AnimeGrid';
import Loader from '../components/Loader';
import { CalendarDaysIcon } from '@heroicons/react/24/outline';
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

  // Dynamic Browser Tab Title according to selected season & year
  const seasonName = (selectedSeason || '').charAt(0).toUpperCase() + (selectedSeason || '').slice(1);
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
    <div className="min-h-screen py-6 sm:py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Ambient Header Banner */}
        <div className="relative overflow-hidden rounded-2xl bg-[#141728]/60 backdrop-blur-xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6 sm:p-8 mb-8">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/35 to-transparent" />
          <div className="absolute -top-24 -left-16 w-72 h-72 bg-primary/10 rounded-full blur-[120px] pointer-events-none" />
          <div className="absolute -bottom-24 right-0 w-64 h-64 bg-secondary/10 rounded-full blur-[120px] pointer-events-none" />
          <div className="relative flex items-start gap-4">
            <div className="p-2.5 rounded-xl bg-primary/20 text-primary border border-primary/20 shrink-0">
              <CalendarDaysIcon className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-display font-black tracking-tight text-3xl sm:text-4xl text-white">
                Seasonal Anime
              </h1>
              <p className="text-gray-400 text-sm sm:text-base mt-1">
                Explore anime releases by season and year — currently airing cards show live next-episode countdowns.
              </p>
            </div>
          </div>
        </div>

        {/* Glass Season/Year Selector */}
        <div className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-4 sm:p-5 mb-8 inline-flex flex-wrap items-end gap-4">
          <div className="min-w-[150px]">
            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">Season</label>
            <select
              value={selectedSeason}
              onChange={(e) => setSelectedSeason(e.target.value)}
              className="w-full bg-[#121524]/60 border border-white/[0.10] text-white placeholder-gray-500 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/25 transition-all"
            >
              {VALID_SEASONS.map((season) => (
                <option key={season} value={season}>
                  {season.charAt(0).toUpperCase() + season.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-[130px]">
            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">Year</label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(parseInt(e.target.value))}
              className="w-full bg-[#121524]/60 border border-white/[0.10] text-white placeholder-gray-500 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/25 transition-all"
            >
              {years.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <Loader />
        ) : anime.length === 0 ? (
          <div className="bg-[#141728]/60 backdrop-blur-xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] rounded-2xl text-center py-16 px-6">
            <div className="text-5xl mb-4">📺</div>
            <h3 className="font-display text-2xl font-bold text-white mb-2">No Anime Found</h3>
            <p className="text-gray-400 text-sm">Try selecting a different season or year</p>
          </div>
        ) : (
          <AnimeGrid anime={anime} loading={false} columns={5} />
        )}
      </div>
    </div>
  );
};

export default Seasonal;
