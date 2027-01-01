import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import aotBackdrop from '../assets/auth-aot.jpg';
import onePieceBackdrop from '../assets/auth-one-piece.jpg';
import demonSlayerBackdrop from '../assets/auth-demon-slayer.jpg';
import jjkBackdrop from '../assets/auth-jjk.jpg';

const ROTATE_INTERVAL_MS = 8000;

const SLIDES = [
  {
    malId: 16498,
    title: 'Attack on Titan',
    year: 2013,
    imageUrl: aotBackdrop,
    position: 'object-[center_26%]',
  },
  {
    malId: 21,
    title: 'One Piece',
    year: 1999,
    imageUrl: onePieceBackdrop,
    position: 'object-[center_22%]',
  },
  {
    malId: 38000,
    title: 'Demon Slayer',
    year: 2019,
    imageUrl: demonSlayerBackdrop,
    position: 'object-[center_20%]',
  },
  {
    malId: 40748,
    title: 'Jujutsu Kaisen',
    year: 2020,
    imageUrl: jjkBackdrop,
    position: 'object-[center_20%]',
  },
];

const AuthBackdrop = () => {
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.floor(Math.random() * SLIDES.length)
  );

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SLIDES.length);
    }, ROTATE_INTERVAL_MS);
    return () => clearInterval(timer);
  }, []);

  const current = SLIDES[activeIndex];

  return (
    <div className="hidden lg:block relative min-h-screen overflow-hidden bg-[#141417]">
      {SLIDES.map((slide, idx) => (
        <img
          key={slide.malId}
          src={slide.imageUrl}
          alt={idx === activeIndex ? slide.title : ''}
          aria-hidden={idx !== activeIndex}
          loading={idx === activeIndex ? 'eager' : 'lazy'}
          className={`absolute inset-0 w-full h-full object-cover ${slide.position} transition-opacity duration-1000 ${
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

      {/* Subtle bottom scrim so caption stays legible on bright scenes */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-44 pointer-events-none"
        style={{
          background:
            'linear-gradient(to top, rgba(13,13,15,0.92) 0%, rgba(13,13,15,0.5) 50%, transparent 100%)',
        }}
      />

      {/* Quiet Featured Caption + slide indicators */}
      <div className="absolute bottom-8 left-10 right-24 z-10 flex items-end justify-between gap-4">
        <Link
          to={`/anime/${current.malId}`}
          className="group min-w-0 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]"
        >
          <p className="text-[11px] text-[#d4d4d9] mb-0.5">
            Featured · {current.year}
          </p>
          <p className="text-sm font-medium text-[#f4f4f5] group-hover:text-white truncate transition-colors">
            {current.title}
          </p>
        </Link>

        <div className="flex items-center gap-1.5 shrink-0 pb-1">
          {SLIDES.map((slide, idx) => (
            <button
              key={slide.malId}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Show ${slide.title}`}
              className={`h-1 rounded-full transition-[width,background-color] duration-300 cursor-pointer ${
                idx === activeIndex
                  ? 'w-5 bg-[#f4f4f5]'
                  : 'w-1.5 bg-white/35 hover:bg-white/60'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

export default AuthBackdrop;
