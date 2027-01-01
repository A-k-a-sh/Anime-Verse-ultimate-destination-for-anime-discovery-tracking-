import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ArrowLeftIcon, ExclamationCircleIcon } from '@heroicons/react/24/outline';
import authArtwork from '../assets/auth-tokyo-twilight.jpg';

const Login = () => {
  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from || '/';

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const result = await login(formData);
      if (result.success) {
        navigate(from, { replace: true });
      } else {
        setError(result.message || 'Invalid email or password');
      }
    } catch {
      setError('An error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'w-full h-11 bg-[#19191d] rounded-lg px-4 text-sm text-[#f4f4f5] placeholder-[#8c8c96] focus:outline-none focus:ring-1 focus:ring-white/25 transition-colors';

  return (
    <div className="relative min-h-screen w-full bg-[#0d0d0f] text-[#f4f4f5] flex flex-col lg:grid lg:grid-cols-[60%_40%] overflow-hidden">
      {/* Left 60%: Seamless Tokyo Twilight Artwork */}
      <div className="hidden lg:block relative min-h-screen overflow-hidden bg-[#0d0d0f]">
        <img
          src={authArtwork}
          alt="Painted Tokyo rooftop skyline at twilight"
          className="absolute inset-0 w-full h-full object-cover object-right"
        />
        {/* Seamless horizontal merge into the #0d0d0f right canvas — zero hard divider */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-l from-[#0d0d0f] via-[#0d0d0f]/55 via-[22%] to-transparent"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#0d0d0f]/55 to-transparent"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#0d0d0f]/80 to-transparent"
        />
      </div>

      {/* Right 40%: Open Form Canvas */}
      <div className="relative z-10 flex flex-col justify-between min-h-screen lg:min-h-0 px-6 sm:px-12 lg:px-12 xl:px-16 py-10">
        {/* Top Bar: Brand + Back link */}
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="text-base font-display font-semibold tracking-tight text-[#f4f4f5] hover:text-white transition-colors"
          >
            AnimeVerse
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs text-[#8c8c96] hover:text-[#f4f4f5] transition-colors"
          >
            <ArrowLeftIcon className="w-3.5 h-3.5" />
            <span>Home</span>
          </Link>
        </div>

        {/* Center Form */}
        <div className="w-full max-w-sm mx-auto lg:mx-0 py-12">
          <h1 className="text-3xl sm:text-[34px] font-display font-medium tracking-[-0.025em] text-[#f4f4f5] mb-2">
            Sign in
          </h1>
          <p className="text-sm text-[#8c8c96] mb-8">
            Pick up where you left off in your watchlist.
          </p>

          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="bg-[#28181b] rounded-lg px-3.5 py-3 flex items-start gap-2.5">
                <ExclamationCircleIcon className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
                <p className="text-xs text-red-200 leading-relaxed">{error}</p>
              </div>
            )}

            <div>
              <label htmlFor="email" className="block text-xs text-[#b4b4bc] mb-1.5">
                Email address
              </label>
              <input
                type="email"
                id="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                required
                autoComplete="email"
                className={inputClass}
                placeholder="you@example.com"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs text-[#b4b4bc] mb-1.5">
                Password
              </label>
              <input
                type="password"
                id="password"
                name="password"
                value={formData.password}
                onChange={handleChange}
                required
                autoComplete="current-password"
                className={inputClass}
                placeholder="Enter your password"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 mt-2 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] font-semibold text-sm transition-colors duration-150 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Signing in' : 'Sign in'}
            </button>
          </form>

          <p className="mt-7 text-sm text-[#8c8c96]">
            New to AnimeVerse?{' '}
            <Link
              to="/register"
              className="text-[#f4f4f5] hover:text-[#ff6b6b] font-medium transition-colors"
            >
              Create an account
            </Link>
          </p>
        </div>

        {/* Bottom Quiet Caption */}
        <p className="text-xs text-[#6e6e77]">
          Anime &amp; manga tracking, streaming, and reading.
        </p>
      </div>
    </div>
  );
};

export default Login;
