import { Link } from 'react-router-dom';
import { StarIcon, PlayIcon, PlusIcon } from '@heroicons/react/24/solid';
import { BookmarkIcon } from '@heroicons/react/24/outline';
import { motion } from 'framer-motion';
import { formatScore, getStatusColor } from '../utils/helpers';
import { formatCountdown, isUpcomingAiring } from '../utils/countdown';
import { ClockIcon } from '@heroicons/react/24/outline';
import { useState } from 'react';
import AddToWatchlistModal from './AddToWatchlistModal';

const AnimeCard = ({ anime, index = 0, type = 'anime' }) => {
  const [imageLoaded, setImageLoaded] = useState(false);
  const [showModal, setShowModal] = useState(false);

  const handleImageLoad = () => {
    setImageLoaded(true);
  };

  // Determine media type: prioritize explicit prop, or infer from item metadata
  const isManga =
    type === 'manga' ||
    anime.type === 'Manga' ||
    anime.type === 'Manhwa' ||
    anime.type === 'Manhua' ||
    anime.type === 'Novel' ||
    anime.type === 'One-shot' ||
    anime.chapters !== undefined ||
    anime.volumes !== undefined ||
    (Array.isArray(anime.authors) && anime.authors.length > 0);

  const mediaType = isManga ? 'manga' : (type || 'anime');

  const epOrChLabel = isManga
    ? anime.chapters ? `${anime.chapters} ch` : (anime.volumes ? `${anime.volumes} vol` : (anime.type || 'Manga'))
    : anime.episodes ? `${anime.episodes} ep` : (anime.year ? `${anime.year}` : null);

  const showCountdown = !isManga && isUpcomingAiring(anime?.nextAiringEpisode);
  const countdownText = showCountdown
    ? formatCountdown(anime.nextAiringEpisode.airingAt)
    : '';

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.04 }}
      className={`group relative bg-white/[0.045] backdrop-blur-xl border border-white/[0.10] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] rounded-xl overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${
        isManga
          ? 'hover:border-purple-500/45 hover:shadow-purple-500/10'
          : 'hover:border-primary/45 hover:shadow-primary/10'
      }`}
    >
      <Link to={`/${mediaType}/${anime.malId || anime.mal_id}`}>
        {/* Image Container */}
        <div className="relative aspect-[2/3] overflow-hidden bg-dark-100">
          {/* Skeleton loader */}
          {!imageLoaded && (anime.imageUrl || anime.images?.jpg?.large_image_url || anime.images?.jpg?.image_url) && (
            <div className="absolute inset-0 skeleton" />
          )}

          {/* Anime/Manga Image */}
          <img
            src={anime.imageUrl || anime.images?.jpg?.large_image_url || anime.images?.jpg?.image_url || 'https://via.placeholder.com/300x450?text=No+Cover'}
            alt={anime.title || anime.titleEnglish}
            onLoad={handleImageLoad}
            onError={() => setImageLoaded(true)}
            className={`w-full h-full object-cover transition-all duration-500 ${
              imageLoaded ? 'opacity-100 scale-100' : 'opacity-0 scale-105'
            } group-hover:scale-105`}
          />

          {/* Gradient Overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent opacity-60 group-hover:opacity-90 transition-opacity duration-300" />

          {/* Score Badge (Top-Right) */}
          {(anime.score || anime.rating) && (
            <div className="absolute top-2 right-2 bg-black/75 backdrop-blur-sm border border-white/10 rounded-md px-2 py-0.5 flex items-center gap-1">
              <StarIcon className="w-3 h-3 text-yellow-400" />
              <span className="text-[11px] font-bold text-yellow-400">
                {formatScore(anime.score || anime.rating)}
              </span>
            </div>
          )}

          {/* Status Badge (Top-Left) */}
          {anime.status && (
            <div className={`absolute top-2 left-2 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-sm border border-white/10 ${getStatusColor(anime.status)}`}>
              {anime.status}
            </div>
          )}

          {/* Ep/Ch Badge (Bottom-Left) */}
          {epOrChLabel && (
            <div className={`absolute bottom-2 left-2 px-2 py-0.5 rounded-md text-white text-[10px] font-extrabold uppercase tracking-wide shadow-md ${
              isManga ? 'bg-purple-600' : 'bg-primary'
            }`}>
              {epOrChLabel}
            </div>
          )}

          {/* Next Airing Countdown Pill (Bottom-Right) */}
          {showCountdown && countdownText && (
            <div
              className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0C0E18]/80 backdrop-blur-md border border-primary/40 text-white text-[10px] font-semibold shadow-md"
              title={`Episode ${anime.nextAiringEpisode.episode || '?'} airing in ${countdownText}`}
            >
              <ClockIcon className="w-3 h-3 text-primary shrink-0" />
              <span className="whitespace-nowrap">
                {anime.nextAiringEpisode.episode ? `Ep ${anime.nextAiringEpisode.episode} · ` : ''}
                {countdownText}
              </span>
            </div>
          )}

          {/* Quick Actions (on hover) */}
          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
            <div className="flex space-x-2">
              <button
                onClick={(e) => {
                  e.preventDefault();
                  setShowModal(true);
                }}
                aria-label="Add to watchlist"
                className={`p-3 backdrop-blur-md rounded-full text-white border border-white/20 transform hover:scale-110 active:scale-95 transition-all duration-200 shadow-lg ${
                  isManga
                    ? 'bg-purple-600/90 hover:bg-purple-500 hover:shadow-glow-purple-sm'
                    : 'bg-primary/90 hover:bg-primary hover:shadow-glow-sm'
                }`}
              >
                <PlusIcon className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Info Section */}
        <div className="p-3">
          <h3 className={`text-white font-semibold text-xs line-clamp-2 mb-1 transition-colors duration-200 ${
            isManga ? 'group-hover:text-purple-400' : 'group-hover:text-primary'
          }`}>
            {anime.title || anime.titleEnglish}
          </h3>
          {anime.titleRomaji &&
            anime.titleRomaji.toLowerCase() !== (anime.title || anime.titleEnglish || '').toLowerCase() && (
              <p className="text-[11px] text-gray-400 italic truncate mb-1.5" title={anime.titleRomaji}>
                {anime.titleRomaji}
              </p>
            )}

          <div className="flex items-center justify-between text-[11px] text-gray-400">
            <span>{anime.type || (isManga ? 'Manga' : 'TV')}</span>
            <span>{anime.year || (isManga ? (anime.volumes ? `${anime.volumes} vols` : (anime.chapters ? `${anime.chapters} ch` : '')) : 'N/A')}</span>
          </div>

          {/* Genres */}
          {anime.genres && anime.genres.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-2">
              {anime.genres.slice(0, 2).map((genre, idx) => (
                <span
                  key={idx}
                  className="text-[10px] font-medium px-1.5 py-0.5 bg-white/[0.05] border border-white/[0.10] text-gray-300 rounded-md"
                >
                  {typeof genre === 'string' ? genre : genre.name}
                </span>
              ))}
              {anime.genres.length > 2 && (
                <span className="text-[10px] font-medium px-1.5 py-0.5 bg-white/[0.05] border border-white/[0.10] text-gray-400 rounded-md">
                  +{anime.genres.length - 2}
                </span>
              )}
            </div>
          )}
        </div>
      </Link>

      <AddToWatchlistModal
        anime={anime}
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        onSuccess={() => setShowModal(false)}
        isManga={isManga}
      />
    </motion.div>
  );
};

export default AnimeCard;
