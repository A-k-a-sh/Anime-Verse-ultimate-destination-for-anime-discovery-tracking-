import { useState, useRef, useEffect } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/solid';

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
      {/* Previous Button */}
      {currentIndex > 0 && (
        <button
          onClick={prev}
          className="absolute left-2 top-1/2 -translate-y-1/2 z-10 bg-[#0B0C15]/90 hover:bg-primary/90 backdrop-blur-xl border border-white/[0.08] hover:border-primary/45 text-white p-2.5 rounded-full shadow-xl opacity-0 group-hover:opacity-100 transition-all duration-200 hover:scale-105 active:scale-95"
          aria-label="Previous"
        >
          <ChevronLeftIcon className="w-5 h-5" />
        </button>
      )}

      {/* Carousel Container */}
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

      {/* Next Button */}
      {currentIndex < maxIndex && (
        <button
          onClick={next}
          className="absolute right-2 top-1/2 -translate-y-1/2 z-10 bg-[#0B0C15]/90 hover:bg-primary/90 backdrop-blur-xl border border-white/[0.08] hover:border-primary/45 text-white p-2.5 rounded-full shadow-xl opacity-0 group-hover:opacity-100 transition-all duration-200 hover:scale-105 active:scale-95"
          aria-label="Next"
        >
          <ChevronRightIcon className="w-5 h-5" />
        </button>
      )}
    </div>
  );
};

export default Carousel;
