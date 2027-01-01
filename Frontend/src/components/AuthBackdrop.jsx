import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { animeService } from '../services/animeService';

const ROTATE_INTERVAL_MS = 8000;

const AuthBackdrop = () => {
  const [slides, setSlides] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    let isMounted = true;

    const loadBanners = async () => {
      try {
        const res = await animeService.getTopAnime({ limit: 20 });
        const raw = Array.isArray(res?.data) ? res.data : [];
        const withPosters = raw
          .map((item) => {
            const poster =
              item?.images?.jpg?.large_image_url ||
              item?.imageUrl ||
              item?.images?.jpg?.image_url ||
              null;
            return {
              malId: item?.malId || item?.mal_id,
              title: item?.titleEnglish || item?.title || 'Featured anime',
              year: item?.year || null,
              imageUrl: poster,
            };
          })
          .filter((item) => item.malId && item.imageUrl);

        if (isMounted && withPosters.length > 0) {
          setSlides(withPosters);
          setActiveIndex(Math.floor(Math.random() * withPosters.length));
        }
      } catch {
        // Silent fallback to solid neutral dark canvas
      }
    };

    loadBanners();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (slides.length <= 1) return undefined;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, ROTATE_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [slides.length]);

  const current = slides[activeIndex] || null;

  return (
    <div className="hidden lg:block relative min-h-screen overflow-hidden bg-[#141417]">
      {slides.map((slide, idx) => (
        <img
          key={slide.malId}
          src={slide.imageUrl}
          alt={idx === activeIndex ? slide.title : ''}
          aria-hidden={idx !== activeIndex}
          loading={idx === activeIndex ? 'eager' : 'lazy'}
          className={`absolute inset-0 w-full h-full object-cover object-top transition-opacity duration-1000 ${
            idx === activeIndex ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        />
      ))}

      {/* Soft wide multi-stop right-edge melt into the #0d0d0f form column */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 right-0 w-72 xl:w-[26rem] pointer-events-none"
        style={{
          background:
            'linear-gradient(to left, #0d0d0f 0%, rgba(13,13,15,0.88) 18%, rgba(13,13,15,0.52) 45%, rgba(13,13,15,0.16) 75%, transparent 100%)',
        }}
      />

      {/* Stronger bottom scrim so Featured caption stays legible on bright banners */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-[#0d0d0f]/95 via-[#0d0d0f]/55 to-transparent pointer-events-none"
      />

      {/* Quiet Featured Caption */}
      {current && (
        <div className="absolute bottom-8 left-10 right-24 z-10 flex items-end justify-between gap-4">
          <Link
            to={`/anime/${current.malId}`}
            className="group min-w-0 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]"
          >
            <p className="text-[11px] text-[#d4d4d9] mb-0.5">
              Featured{current.year ? ` · ${current.year}` : ''}
            </p>
            <p className="text-sm font-medium text-[#f4f4f5] group-hover:text-white truncate transition-colors">
              {current.title}
            </p>
          </Link>

          {slides.length > 1 && (
            <div className="flex items-center gap-1.5 shrink-0 pb-1">
              {slides.slice(0, 6).map((slide, idx) => (
                <button
                  key={slide.malId}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Show ${slide.title}`}
                  className={`h-1 rounded-full transition-[width,background-color] duration-300 cursor-pointer ${
                    idx === activeIndex % Math.min(slides.length, 6)
                      ? 'w-5 bg-[#f4f4f5]'
                      : 'w-1.5 bg-white/35 hover:bg-white/60'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AuthBackdrop;
