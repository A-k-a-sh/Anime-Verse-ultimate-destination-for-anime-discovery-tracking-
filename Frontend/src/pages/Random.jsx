import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { animeService } from '../services/animeService';
import Loader from '../components/Loader';
import { ArrowPathIcon, PlayIcon, StarIcon } from '@heroicons/react/24/solid';
import { SparklesIcon } from '@heroicons/react/24/outline';

const Random = () => {
  const navigate = useNavigate();
  const [anime, setAnime] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchRandomAnime = async () => {
    try {
      setLoading(true);
      setError('');
      const response = await animeService.getRandomAnime();
      if (!response?.data) {
        setAnime(null);
        setError('Could not load a random anime right now. Please try again.');
        return;
      }
      setAnime(response.data);
    } catch (error) {
      console.error('Error fetching random anime:', error);
      setAnime(null);
      setError('Failed to fetch a random anime. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRandomAnime();
  }, []);

  if (loading) return <Loader fullScreen />;
  if (error || !anime) {
    return (
      <div className="min-h-[calc(100vh-6rem)] flex items-center justify-center px-4 py-6 sm:py-8">
        <div className="relative overflow-hidden max-w-md w-full bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-8 text-center">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/35 to-transparent" />
          <div className="absolute -top-24 -left-16 w-72 h-72 bg-primary/10 rounded-full blur-[120px] pointer-events-none" />
          <div className="relative">
            <div className="inline-flex p-3 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-300 mb-5">
              <SparklesIcon className="w-8 h-8" />
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-black tracking-tight text-white mb-2">
              Oops! Something went wrong
            </h1>
            <p className="text-gray-400 text-sm mb-6">
              {error || 'No anime was returned. Give it another roll!'}
            </p>
            <button
              type="button"
              onClick={fetchRandomAnime}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-primary to-secondary text-white font-bold text-sm shadow-lg hover:shadow-glow-md hover:scale-105 active:scale-95 transition-all duration-200"
            >
              <ArrowPathIcon className="w-5 h-5" />
              <span>Try Again</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const hasBanner = Boolean(anime.bannerImage);
  const backdropUrl = anime.bannerImage || anime.imageUrl || anime.images?.jpg?.large_image_url || anime.images?.jpg?.image_url;
  const synopsis = anime.synopsis || 'No synopsis available.';

  return (
    <div className="min-h-[calc(100vh-6rem)] py-6 sm:py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative min-h-[70vh] w-full overflow-hidden rounded-3xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] bg-[#141728]/60 backdrop-blur-xl">
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-px bg-gradient-to-r from-transparent via-primary/35 to-transparent" />
          {backdropUrl && (
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
              <img
                src={backdropUrl}
                alt={anime.title || 'Anime backdrop'}
                className={`w-full h-full object-cover object-center ${
                  hasBanner ? 'scale-105 opacity-75' : 'scale-110 blur-md opacity-55'
                }`}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-dark-100 via-dark-100/50 to-dark-100/25" />
              <div className="absolute inset-0 bg-gradient-to-r from-dark-100/75 via-dark-100/25 to-dark-100/75" />
            </div>
          )}

          {/* Ambient Radial Glow */}
          <div className="absolute -top-24 -left-16 w-72 h-72 bg-primary/15 rounded-full blur-[120px] pointer-events-none" />
          <div className="absolute -bottom-24 right-0 w-72 h-72 bg-secondary/10 rounded-full blur-[120px] pointer-events-none" />

          <div className="relative min-h-[70vh] max-w-4xl mx-auto px-6 sm:px-10 py-14 flex flex-col items-center justify-center text-center">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/20 text-primary border border-primary/20 text-xs font-bold uppercase tracking-wider mb-6">
              <SparklesIcon className="w-4 h-4" />
              <span>Random Pick</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl md:text-6xl font-black tracking-tight text-white mb-3 drop-shadow-lg">
              {anime.title}
            </h1>
            {anime.titleJapanese && (
              <p className="text-lg sm:text-xl text-gray-300 mb-6">{anime.titleJapanese}</p>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 mb-8">
              {anime.score && (
                <div className="inline-flex items-center gap-1.5 bg-yellow-400/15 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-yellow-400/30">
                  <StarIcon className="w-4 h-4 text-yellow-400" />
                  <span className="text-white font-bold text-sm">{anime.score.toFixed(1)}</span>
                </div>
              )}
              <span className="px-3.5 py-1.5 rounded-full bg-white/5 backdrop-blur-md border border-white/10 text-gray-200 text-sm font-medium">
                {anime.episodes || '?'} Episodes
              </span>
              <span className="px-3.5 py-1.5 rounded-full bg-white/5 backdrop-blur-md border border-white/10 text-gray-200 text-sm font-medium">
                {anime.year || 'N/A'}
              </span>
              <span className="px-3.5 py-1.5 rounded-full bg-white/5 backdrop-blur-md border border-white/10 text-gray-200 text-sm font-medium uppercase">
                {anime.type || 'TV'}
              </span>
            </div>

            <p className="text-gray-300 text-sm sm:text-base leading-relaxed mb-8 max-w-2xl line-clamp-4">
              {synopsis}
            </p>

            {anime.genres && anime.genres.length > 0 && (
              <div className="flex flex-wrap gap-2 justify-center mb-10">
                {anime.genres.slice(0, 5).map((genre, index) => (
                  <span
                    key={typeof genre === 'string' ? `${genre}-${index}` : genre.mal_id || index}
                    className="px-3.5 py-1.5 bg-white/5 backdrop-blur-md border border-white/10 rounded-xl text-gray-200 text-xs font-semibold"
                  >
                    {typeof genre === 'string' ? genre : genre.name}
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => navigate(`/anime/${anime.malId}`)}
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-gradient-to-r from-primary to-secondary text-white font-bold text-sm sm:text-base shadow-lg hover:shadow-glow-md hover:scale-105 active:scale-95 transition-all duration-200"
              >
                <PlayIcon className="w-5 h-5" />
                <span>View Details</span>
              </button>
              <button
                type="button"
                onClick={fetchRandomAnime}
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-white/5 hover:bg-white/10 text-gray-200 hover:text-white border border-white/10 backdrop-blur-md font-bold text-sm sm:text-base transition-all duration-200"
              >
                <ArrowPathIcon className="w-5 h-5" />
                <span>Roll Again</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Random;
