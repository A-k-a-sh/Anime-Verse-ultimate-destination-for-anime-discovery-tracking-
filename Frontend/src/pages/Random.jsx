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
    } catch (err) {
      console.error('Error fetching random anime:', err);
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
      <div className="min-h-[calc(100vh-6rem)] bg-[#0d0d0f] flex items-center justify-center px-4 py-12">
        <div className="max-w-md w-full text-center">
          <SparklesIcon className="w-8 h-8 text-[#8c8c96] mx-auto mb-4" />
          <h1 className="text-2xl font-semibold tracking-tight text-[#f4f4f5] mb-2">
            Something went wrong
          </h1>
          <p className="text-sm text-[#8c8c96] mb-6">
            {error || 'No anime was returned. Give it another roll.'}
          </p>
          <button
            type="button"
            onClick={fetchRandomAnime}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] font-medium text-sm transition-colors cursor-pointer"
          >
            <ArrowPathIcon className="w-4 h-4" />
            <span>Try again</span>
          </button>
        </div>
      </div>
    );
  }

  const hasBanner = Boolean(anime.bannerImage);
  const backdropUrl =
    anime.bannerImage ||
    anime.imageUrl ||
    anime.images?.jpg?.large_image_url ||
    anime.images?.jpg?.image_url;
  const posterUrl =
    anime.imageUrl ||
    anime.images?.jpg?.large_image_url ||
    anime.images?.jpg?.image_url;
  const synopsis = anime.synopsis || 'No synopsis available.';

  return (
    <div className="min-h-[calc(100vh-6rem)] bg-[#0d0d0f] pt-4 sm:pt-6 pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative min-h-[68vh] w-full overflow-hidden rounded-xl bg-[#141417] flex items-end">
          {backdropUrl && (
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
              <img
                src={backdropUrl}
                alt={anime.title || 'Anime backdrop'}
                className={`w-full h-full object-cover object-center ${
                  hasBanner ? 'opacity-100' : 'blur-md opacity-60 scale-105'
                }`}
              />
              {/* Localized multi-stop scrims — keeps upper-right bright while guaranteeing text contrast */}
              <div
                aria-hidden="true"
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(to top, rgba(13,13,15,0.96) 0%, rgba(13,13,15,0.78) 32%, rgba(13,13,15,0.28) 62%, transparent 88%)',
                }}
              />
              <div
                aria-hidden="true"
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(to right, rgba(13,13,15,0.9) 0%, rgba(13,13,15,0.6) 42%, rgba(13,13,15,0.15) 72%, transparent 100%)',
                }}
              />
            </div>
          )}

          <div className="relative z-10 w-full p-6 sm:p-10 lg:p-12 flex flex-col md:flex-row items-start md:items-end gap-8">
            {posterUrl && (
              <img
                src={posterUrl}
                alt={anime.title}
                className="hidden md:block w-44 lg:w-48 aspect-[2/3] object-cover rounded-lg shrink-0 bg-[#19191d] shadow-2xl"
              />
            )}

            <div className="max-w-2xl min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#d4d4d9] mb-3 tabular-nums">
                <span className="text-[#ff6b6b] font-medium">Random pick</span>
                {anime.score && (
                  <>
                    <span className="text-[#8c8c96]">·</span>
                    <span className="inline-flex items-center gap-1 text-[#f4f4f5]">
                      <StarIcon className="w-3.5 h-3.5 text-[#ff6b6b]" />
                      {Number(anime.score).toFixed(1)}
                    </span>
                  </>
                )}
                {anime.type && (
                  <>
                    <span className="text-[#8c8c96]">·</span>
                    <span>{anime.type}</span>
                  </>
                )}
                {anime.year && (
                  <>
                    <span className="text-[#8c8c96]">·</span>
                    <span>{anime.year}</span>
                  </>
                )}
                {anime.episodes && (
                  <>
                    <span className="text-[#8c8c96]">·</span>
                    <span>{anime.episodes} ep</span>
                  </>
                )}
              </div>

              <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-[#f4f4f5] mb-2">
                {anime.title}
              </h1>
              {anime.titleJapanese && (
                <p className="text-sm text-[#b4b4bc] mb-4">{anime.titleJapanese}</p>
              )}

              <p className="text-sm sm:text-base text-[#d4d4d9] leading-relaxed mb-5 line-clamp-3">
                {synopsis}
              </p>

              {anime.genres && anime.genres.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-7">
                  {anime.genres.slice(0, 5).map((genre, index) => (
                    <span
                      key={typeof genre === 'string' ? `${genre}-${index}` : genre.mal_id || index}
                      className="px-2.5 py-1 rounded-md bg-[#0d0d0f]/60 border border-white/10 text-xs text-[#d4d4d9]"
                    >
                      {typeof genre === 'string' ? genre : genre.name}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate(`/anime/${anime.malId}`)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] font-medium text-sm transition-colors cursor-pointer"
                >
                  <PlayIcon className="w-4 h-4" />
                  <span>View details</span>
                </button>
                <button
                  type="button"
                  onClick={fetchRandomAnime}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0d0d0f]/60 hover:bg-[#0d0d0f]/85 text-[#f4f4f5] border border-white/15 font-medium text-sm transition-colors cursor-pointer"
                >
                  <ArrowPathIcon className="w-4 h-4" />
                  <span>Roll again</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Random;
