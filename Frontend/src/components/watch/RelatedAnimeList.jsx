import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { StarIcon } from '@heroicons/react/24/solid';

const RelatedAnimeList = ({ recommendations = [], loading = false }) => {
  const scrollRef = useRef(null);

  const handleScroll = (direction) => {
    if (scrollRef.current) {
      const offset = direction === 'left' ? -420 : 420;
      scrollRef.current.scrollBy({ left: offset, behavior: 'smooth' });
    }
  };

  if (loading) {
    return (
      <section className="pt-8 border-t border-white/[0.07]">
        <h3 className="text-lg font-display font-medium text-[#f4f4f5] mb-4">
          You might also like
        </h3>
        <div className="flex gap-4 overflow-hidden pb-1">
          {[...Array(6)].map((_, i) => (
            <div
              key={i}
              className="shrink-0 w-36 sm:w-40 aspect-[2/3] bg-white/[0.04] rounded-xl animate-pulse"
            />
          ))}
        </div>
      </section>
    );
  }

  if (!recommendations || recommendations.length === 0) {
    return null;
  }

  const items = recommendations.slice(0, 18).map((item) => {
    const anime = item.entry || item;
    const malId = anime.mal_id || anime.malId;
    const title = anime.title || anime.titleEnglish || 'Unknown Title';
    const imageUrl =
      anime.images?.jpg?.image_url ||
      anime.images?.jpg?.large_image_url ||
      anime.imageUrl ||
      '';
    const score = anime.score ? Number(anime.score).toFixed(1) : null;

    return { malId, title, imageUrl, score };
  });

  return (
    <section className="pt-8 border-t border-white/[0.07]">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-display font-medium text-[#f4f4f5]">
          You might also like
        </h3>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleScroll('left')}
            aria-label="Scroll left"
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#19191d] hover:bg-[#24242a] text-[#b4b4bc] hover:text-[#f4f4f5] transition-colors"
          >
            <ChevronLeftIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleScroll('right')}
            aria-label="Scroll right"
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#19191d] hover:bg-[#24242a] text-[#b4b4bc] hover:text-[#f4f4f5] transition-colors"
          >
            <ChevronRightIcon className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="flex gap-4 overflow-x-auto pb-2 scrollbar-none snap-x"
      >
        {items.map((item) => (
          <Link
            key={item.malId}
            to={`/watch/${item.malId}/1`}
            className="shrink-0 w-36 sm:w-40 snap-start group"
          >
            <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#16161a]">
              {item.imageUrl ? (
                <img
                  src={item.imageUrl}
                  alt={item.title}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[#8c8c96] text-xs">
                  No image
                </div>
              )}

              {item.score && (
                <div className="absolute top-2 right-2 bg-[#0d0d0f]/85 backdrop-blur-sm px-1.5 py-0.5 rounded-md text-[11px] text-[#f4f4f5] font-mono tabular-nums flex items-center gap-1">
                  <StarIcon className="w-3 h-3 text-[#ff6b6b]" />
                  <span>{item.score}</span>
                </div>
              )}
            </div>

            <h4
              className="mt-2 text-xs font-medium text-[#d4d4d9] line-clamp-2 leading-snug group-hover:text-[#ff6b6b] transition-colors"
              title={item.title}
            >
              {item.title}
            </h4>
          </Link>
        ))}
      </div>
    </section>
  );
};

export default RelatedAnimeList;
