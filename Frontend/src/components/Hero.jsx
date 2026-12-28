import { Link } from 'react-router-dom';
import { PlayIcon, PlusIcon, InformationCircleIcon } from '@heroicons/react/24/solid';

const Hero = ({ anime }) => {
  if (!anime) return null;

  const backdropUrl = anime.bannerImage || anime.imageUrl || anime.images?.jpg?.large_image_url || anime.images?.jpg?.image_url;
  const score = anime.score ? anime.score.toFixed(1) : 'N/A';
  const year = anime.year || new Date(anime.aired?.from).getFullYear() || 'N/A';
  const episodes = anime.episodes || '?';
  const status = anime.status || 'Unknown';

  return (
    <div className="relative h-[500px] md:h-[600px] w-full overflow-hidden">
      {/* Background Image with Gradient Overlay */}
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat"
        style={{
          backgroundImage: `url(${backdropUrl})`,
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-r from-dark-100 via-dark-100/80 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-dark-100 via-dark-100/20 to-transparent" />
      </div>

      {/* Content */}
      <div className="relative h-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center">
        <div className="max-w-2xl">
          {/* Title */}
          <h1 className="text-4xl md:text-6xl font-display font-black tracking-tight text-white mb-3 drop-shadow-lg">
            {anime.title}
          </h1>

          {/* Japanese Title */}
          {anime.title_japanese && anime.title_japanese !== anime.title && (
            <p className="text-base md:text-lg text-gray-300/90 mb-4 font-medium">{anime.title_japanese}</p>
          )}

          {/* Stats */}
          <div className="flex flex-wrap items-center gap-3 mb-6 text-xs md:text-sm">
            <div className="flex items-center gap-1.5 bg-black/75 backdrop-blur-sm px-3 py-1 rounded-full border border-white/10">
              <span className="text-yellow-400">⭐</span>
              <span className="text-yellow-400 font-bold">{score}</span>
            </div>
            <div className="flex items-center gap-1.5 bg-black/60 backdrop-blur-sm px-3 py-1 rounded-full border border-white/10 text-gray-200 font-medium">
              <span>📺</span>
              <span>{episodes} eps</span>
            </div>
            <div className="flex items-center gap-1.5 bg-black/60 backdrop-blur-sm px-3 py-1 rounded-full border border-white/10 text-gray-200 font-medium">
              <span>📅</span>
              <span>{year}</span>
            </div>
            <div className="px-3 py-1 rounded-full bg-primary/20 backdrop-blur-sm border border-primary/30 text-primary text-xs font-extrabold uppercase tracking-wider">
              {status}
            </div>
          </div>

          {/* Synopsis */}
          <p className="text-gray-300 text-sm md:text-base leading-relaxed mb-8 line-clamp-3">
            {anime.synopsis || 'No synopsis available.'}
          </p>

          {/* Action Buttons */}
          <div className="flex flex-wrap gap-3">
            <Link
              to={`/watch/${anime.mal_id || anime.malId}/1`}
              className="btn-primary"
            >
              <PlayIcon className="w-5 h-5" />
              <span>Watch Now</span>
            </Link>
            <Link
              to={`/anime/${anime.mal_id || anime.malId}`}
              className="btn-secondary"
            >
              <InformationCircleIcon className="w-5 h-5" />
              <span>Details</span>
            </Link>
          </div>

          {/* Genres */}
          {anime.genres && anime.genres.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-6">
              {anime.genres.slice(0, 5).map((genre) => (
                <span
                  key={genre.mal_id}
                  className="px-3 py-1 bg-white/[0.05] backdrop-blur-md border border-white/[0.10] rounded-full text-xs font-medium text-gray-200"
                >
                  {genre.name}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Hero;
