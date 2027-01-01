import { useState, useRef, useEffect } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';

const Carousel = ({ items, renderItem, slidesToShow = 5, className = '' }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const carouselRef = useRef(null);

  const maxIndex = Math.max(0, items.length - slidesToShow);

  const next = () => {
    setCurrentIndex((prev) => Math.min(prev + 1, maxIndex));
  };

  const prev = () => {
    setCurrentIndex((prev) => Math.max(prev - 1, 0));
  };

  useEffect(() => {
    if (carouselRef.current) {
      const itemWidth = carouselRef.current.scrollWidth / items.length;
      carouselRef.current.scrollTo({
        left: currentIndex * itemWidth,
        behavior: 'smooth',
      });
    }
  }, [currentIndex, items.length]);

  if (!items || items.length === 0) {
    return null;
  }

  return (
    <div className={`relative group ${className}`}>
      {currentIndex > 0 && (
        <button
          type="button"
          onClick={prev}
          className="absolute left-2 top-1/2 -translate-y-1/2 z-10 w-9 h-9 flex items-center justify-center bg-[#0d0d0f]/90 hover:bg-[#1f1f24] border border-white/[0.12] text-[#f4f4f5] rounded-lg opacity-0 group-hover:opacity-100 transition-opacity duration-150"
          aria-label="Previous"
        >
          <ChevronLeftIcon className="w-4 h-4" />
        </button>
      )}

      <div
        ref={carouselRef}
        className="flex gap-4 overflow-x-auto scrollbar-none scroll-smooth"
      >
        {items.map((item, index) => (
          <div
            key={index}
            className="flex-shrink-0"
            style={{ width: `calc((100% - ${(slidesToShow - 1) * 16}px) / ${slidesToShow})` }}
          >
            {renderItem(item, index)}
          </div>
        ))}
      </div>

      {currentIndex < maxIndex && (
        <button
          type="button"
          onClick={next}
          className="absolute right-2 top-1/2 -translate-y-1/2 z-10 w-9 h-9 flex items-center justify-center bg-[#0d0d0f]/90 hover:bg-[#1f1f24] border border-white/[0.12] text-[#f4f4f5] rounded-lg opacity-0 group-hover:opacity-100 transition-opacity duration-150"
          aria-label="Next"
        >
          <ChevronRightIcon className="w-4 h-4" />
        </button>
      )}
    </div>
  );
};

export default Carousel;
