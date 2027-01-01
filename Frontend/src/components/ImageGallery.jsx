import { useState, useEffect } from 'react';
import { XMarkIcon, ChevronLeftIcon, ChevronRightIcon, PhotoIcon } from '@heroicons/react/24/outline';

const ImageGallery = ({ images }) => {
  const [selectedIndex, setSelectedIndex] = useState(null);

  useEffect(() => {
    if (selectedIndex === null) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') setSelectedIndex(null);
      if (e.key === 'ArrowRight') setSelectedIndex((prev) => (prev + 1) % images.length);
      if (e.key === 'ArrowLeft') setSelectedIndex((prev) => (prev - 1 + images.length) % images.length);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [selectedIndex, images]);

  if (!images || images.length === 0) {
    return (
      <div className="text-center py-12 bg-[#19191d] border border-white/[0.08] rounded-xl">
        <PhotoIcon className="w-8 h-8 text-[#8c8c96] mx-auto mb-2" />
        <p className="text-sm text-[#8c8c96]">No pictures available</p>
      </div>
    );
  }

  const openLightbox = (index) => setSelectedIndex(index);
  const closeLightbox = () => setSelectedIndex(null);
  const nextImage = () => setSelectedIndex((prev) => (prev + 1) % images.length);
  const prevImage = () => setSelectedIndex((prev) => (prev - 1 + images.length) % images.length);

  const gridClass =
    images.length === 1
      ? 'grid grid-cols-1 max-w-xs gap-3'
      : images.length === 2
      ? 'grid grid-cols-2 max-w-lg gap-3'
      : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3';

  return (
    <>
      <div className={gridClass}>
        {images.map((image, index) => (
          <button
            key={index}
            type="button"
            onClick={() => openLightbox(index)}
            className="relative aspect-[3/4] rounded-xl overflow-hidden cursor-pointer group bg-[#16161a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff6b6b]"
          >
            <img
              src={image.jpg?.image_url || image.webp?.image_url}
              alt={`Artwork ${index + 1}`}
              loading="lazy"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-[#0d0d0f]/45 opacity-0 group-hover:opacity-100 transition-opacity duration-150 flex items-center justify-center">
              <span className="px-3 py-1 rounded-md bg-[#0d0d0f]/85 border border-white/[0.14] text-[#f4f4f5] text-xs font-medium">
                View full
              </span>
            </div>
          </button>
        ))}
      </div>

      {selectedIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-[#070709]/95 backdrop-blur-md flex items-center justify-center p-4"
          onClick={closeLightbox}
        >
          <button
            type="button"
            onClick={closeLightbox}
            aria-label="Close gallery"
            className="absolute top-4 right-4 w-10 h-10 rounded-lg bg-[#19191d] border border-white/[0.10] text-[#b4b4bc] hover:text-[#f4f4f5] hover:bg-[#24242a] flex items-center justify-center transition-colors z-10"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>

          {images.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                prevImage();
              }}
              aria-label="Previous image"
              className="absolute left-4 w-10 h-10 rounded-lg bg-[#19191d] border border-white/[0.10] text-[#f4f4f5] hover:bg-[#24242a] flex items-center justify-center transition-colors z-10"
            >
              <ChevronLeftIcon className="w-5 h-5" />
            </button>
          )}

          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-5xl max-h-[88vh] flex items-center justify-center bg-[#141417] border border-white/[0.10] rounded-2xl p-2"
          >
            <img
              src={images[selectedIndex].jpg?.large_image_url || images[selectedIndex].jpg?.image_url}
              alt={`Artwork ${selectedIndex + 1}`}
              className="max-w-full max-h-[84vh] object-contain rounded-xl"
            />
          </div>

          {images.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                nextImage();
              }}
              aria-label="Next image"
              className="absolute right-4 w-10 h-10 rounded-lg bg-[#19191d] border border-white/[0.10] text-[#f4f4f5] hover:bg-[#24242a] flex items-center justify-center transition-colors z-10"
            >
              <ChevronRightIcon className="w-5 h-5" />
            </button>
          )}

          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-md bg-[#19191d] border border-white/[0.10] text-[#b4b4bc] text-xs font-mono tabular-nums">
            {selectedIndex + 1} / {images.length}
          </div>
        </div>
      )}
    </>
  );
};

export default ImageGallery;
