import { Link } from 'react-router-dom';
import { HomeIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline';

const NotFound = () => {
  return (
    <div className="relative min-h-[80vh] flex items-center justify-center px-4 py-16 overflow-hidden">
      {/* Ambient Glow Portal Backdrop */}
      <div className="w-[28rem] h-[28rem] bg-primary/15 rounded-full blur-[150px] pointer-events-none absolute top-1/2 left-1/3 -translate-x-1/2 -translate-y-1/2 -z-10" />
      <div className="w-[24rem] h-[24rem] bg-secondary/15 rounded-full blur-[150px] pointer-events-none absolute top-1/2 right-1/3 translate-x-1/2 -translate-y-1/2 -z-10" />
      <div className="absolute inset-0 bg-[radial-gradient(#ffffff0d_1px,transparent_1px)] [background-size:28px_28px] pointer-events-none -z-10" />

      <div className="relative overflow-hidden text-center max-w-lg w-full bg-[#141728]/60 backdrop-blur-xl rounded-3xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-10 sm:p-14">
        <div className="absolute top-0 inset-x-10 h-[1px] bg-gradient-to-r from-transparent via-primary/35 to-transparent pointer-events-none" />
        <span className="inline-block px-3.5 py-1 rounded-full bg-white/5 border border-white/10 text-gray-300 text-xs font-extrabold uppercase tracking-widest mb-4">
          Lost in the Multiverse
        </span>
        <h1 className="text-8xl sm:text-9xl font-display font-black tracking-tight text-gradient leading-none mb-4">
          404
        </h1>
        <h2 className="text-2xl sm:text-3xl font-display font-bold text-white mb-3">
          Page Not Found
        </h2>
        <p className="text-gray-400 text-sm sm:text-base mb-8 leading-relaxed">
          The page you're looking for doesn't exist or has been moved to another arc.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-primary to-secondary text-white font-bold text-sm rounded-xl shadow-lg hover:shadow-glow-md transform hover:scale-105 active:scale-95 transition-all duration-200"
          >
            <HomeIcon className="w-5 h-5" />
            <span>Back to Home</span>
          </Link>
          <Link
            to="/browse"
            className="inline-flex items-center gap-2 px-6 py-3 bg-white/10 hover:bg-white/15 backdrop-blur-md border border-white/15 hover:border-white/25 text-white font-semibold text-sm rounded-xl transition-all duration-200"
          >
            <MagnifyingGlassIcon className="w-5 h-5" />
            <span>Browse Anime</span>
          </Link>
        </div>
      </div>
    </div>
  );
};

export default NotFound;
