import { Link } from 'react-router-dom';
import gintamaBackdrop from '../assets/auth-gintama-backdrop.jpg';

const AuthBackdrop = () => {
  return (
    <div className="hidden lg:block relative min-h-screen overflow-hidden bg-[#141417]">
      <img
        src={gintamaBackdrop}
        alt="Gintama — silver-haired samurai overlooking twilight Edo"
        loading="eager"
        className="absolute inset-0 w-full h-full object-cover object-[center_20%]"
      />

      {/* Soft wide multi-stop right-edge melt into the #0d0d0f form column */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 right-0 w-72 xl:w-[26rem] pointer-events-none"
        style={{
          background:
            'linear-gradient(to left, #0d0d0f 0%, rgba(13,13,15,0.88) 18%, rgba(13,13,15,0.52) 45%, rgba(13,13,15,0.16) 75%, transparent 100%)',
        }}
      />

      {/* Subtle bottom scrim so caption stays legible */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#0d0d0f]/90 via-[#0d0d0f]/45 to-transparent pointer-events-none"
      />

      {/* Quiet caption */}
      <div className="absolute bottom-8 left-10 right-24 z-10">
        <Link
          to="/anime/918"
          className="group inline-block drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]"
        >
          <p className="text-[11px] text-[#d4d4d9] mb-0.5">Featured · 2006</p>
          <p className="text-sm font-medium text-[#f4f4f5] group-hover:text-white transition-colors">
            Gintama
          </p>
        </Link>
      </div>
    </div>
  );
};

export default AuthBackdrop;
