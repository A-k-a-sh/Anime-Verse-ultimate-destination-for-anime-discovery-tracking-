import { useState } from 'react';
import { XMarkIcon, ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/solid';

const ImageGallery = ({ images }) => {
  const [selectedIndex, setSelectedIndex] = useState(null);

  if (!images || images.length === 0) {
    return (
      <div className="text-center py-12 bg-[#141728]/60 backdrop-blur-xl border border-white/[0.11] rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)]">
        <div className="text-5xl mb-3">🖼️</div>
        <p className="text-sm text-gray-400">No pictures available</p>
      </div>
    );
  }

  const openLightbox = (index) => setSelectedIndex(index);
  const closeLightbox = () => setSelectedIndex(null);
  const nextImage = () => setSelectedIndex((prev) => (prev + 1) % images.length);
  const prevImage = () => setSelectedIndex((prev) => (prev - 1 + images.length) % images.length);

  return (
    <>
      {/* Gallery Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {images.map((image, index) => (
          <div
            key={index}
            onClick={() => openLightbox(index)}
            className="relative aspect-[3/4] rounded-xl overflow-hidden cursor-pointer group bg-white/[0.045] border border-white/[0.10] hover:border-primary/45 hover:shadow-xl hover:shadow-primary/10 transition-all duration-300"
          >
            <img
              src={image.jpg?.image_url || image.webp?.image_url}
              alt={`Picture ${index + 1}`}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end justify-center p-4">
              <span className="px-3 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-white text-xs font-semibold">
                View Full
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Lightbox Modal */}
      {selectedIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xl flex items-center justify-center p-4"
          onClick={closeLightbox}
        >
          {/* Close Button */}
          <button
            onClick={closeLightbox}
            aria-label="Close gallery"
            className="absolute top-4 right-4 p-2 rounded-full bg-[#141728]/75 backdrop-blur-xl border border-white/[0.12] text-gray-200 hover:text-white hover:bg-white/10 transition-all z-10"
          >
            <XMarkIcon className="w-6 h-6" />
          </button>

          {/* Previous Button */}
          {images.length > 1 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                prevImage();
              }}
              aria-label="Previous image"
              className="absolute left-4 p-2.5 rounded-full bg-[#141728]/75 backdrop-blur-xl border border-white/[0.12] text-white hover:bg-primary/90 hover:border-primary/45 transition-all z-10 shadow-xl"
            >
              <ChevronLeftIcon className="w-6 h-6" />
            </button>
          )}

          {/* Image */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-5xl max-h-[88vh] flex items-center justify-center bg-[#141728]/60 backdrop-blur-xl border border-white/[0.12] rounded-2xl p-2 shadow-[0_8px_32px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)]"
          >
            <img
              src={images[selectedIndex].jpg?.large_image_url || images[selectedIndex].jpg?.image_url}
              alt={`Picture ${selectedIndex + 1}`}
              className="max-w-full max-h-[84vh] object-contain rounded-xl"
            />
          </div>

          {/* Next Button */}
          {images.length > 1 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                nextImage();
              }}
              aria-label="Next image"
              className="absolute right-4 p-2.5 rounded-full bg-[#141728]/75 backdrop-blur-xl border border-white/[0.12] text-white hover:bg-primary/90 hover:border-primary/45 transition-all z-10 shadow-xl"
            >
              <ChevronRightIcon className="w-6 h-6" />
            </button>
          )}

          {/* Counter */}
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-[#141728]/75 backdrop-blur-xl border border-white/[0.12] text-white text-xs font-semibold">
            {selectedIndex + 1} / {images.length}
          </div>
        </div>
      )}
    </>
  );
};

export default ImageGallery;
