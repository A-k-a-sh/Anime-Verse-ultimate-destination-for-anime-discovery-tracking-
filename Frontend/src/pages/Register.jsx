import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ArrowLeftIcon, ExclamationCircleIcon } from '@heroicons/react/24/outline';
import authArtwork from '../assets/auth-tokyo-twilight.jpg';

const Register = () => {
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { register } = useAuth();
  const navigate = useNavigate();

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

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      setLoading(false);
      return;
    }

    if (formData.password.length < 6) {
      setError('Password must be at least 6 characters');
      setLoading(false);
      return;
    }

    try {
      const registerData = {
        username: formData.username,
        email: formData.email,
        password: formData.password,
      };
      const result = await register(registerData);

      if (result.success) {
        navigate('/');
      } else {
        setError(result.message || 'Registration failed');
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
    <div className="relative min-h-screen w-full bg-[#0d0d0f] text-[#f4f4f5] flex flex-col lg:grid lg:grid-cols-[45%_55%] overflow-hidden">
      {/* Left 45%: Open Form Canvas */}
      <div className="relative z-10 flex flex-col justify-between min-h-screen lg:min-h-0 px-6 sm:px-12 lg:px-14 xl:px-20 py-10">
        {/* Top Bar */}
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
        <div className="w-full max-w-sm mx-auto lg:mx-0 py-10">
          <h1 className="text-3xl sm:text-[34px] font-display font-medium tracking-[-0.025em] text-[#f4f4f5] mb-2">
            Create account
          </h1>
          <p className="text-sm text-[#8c8c96] mb-7">
            Start tracking anime, manga, and custom lists.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="bg-[#28181b] rounded-lg px-3.5 py-3 flex items-start gap-2.5">
                <ExclamationCircleIcon className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
                <p className="text-xs text-red-200 leading-relaxed">{error}</p>
              </div>
            )}

            <div>
              <label htmlFor="username" className="block text-xs text-[#b4b4bc] mb-1.5">
                Username
              </label>
              <input
                type="text"
                id="username"
                name="username"
                value={formData.username}
                onChange={handleChange}
                required
                autoComplete="username"
                className={inputClass}
                placeholder="Choose a username"
              />
            </div>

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
                autoComplete="new-password"
                className={inputClass}
                placeholder="Minimum 6 characters"
              />
            </div>

            <div>
              <label htmlFor="confirmPassword" className="block text-xs text-[#b4b4bc] mb-1.5">
                Confirm password
              </label>
              <input
                type="password"
                id="confirmPassword"
                name="confirmPassword"
                value={formData.confirmPassword}
                onChange={handleChange}
                required
                autoComplete="new-password"
                className={inputClass}
                placeholder="Re-enter your password"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 mt-2 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] font-semibold text-sm transition-colors duration-150 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Creating account' : 'Create account'}
            </button>
          </form>

          <p className="mt-6 text-sm text-[#8c8c96]">
            Already have an account?{' '}
            <Link
              to="/login"
              className="text-[#f4f4f5] hover:text-[#ff6b6b] font-medium transition-colors"
            >
              Sign in
            </Link>
          </p>
        </div>

        {/* Bottom Quiet Caption */}
        <p className="text-xs text-[#6e6e77]">
          Anime &amp; manga tracking, streaming, and reading.
        </p>
      </div>

      {/* Right 55%: Seamless Tokyo Twilight Artwork */}
      <div className="hidden lg:block relative min-h-screen overflow-hidden bg-[#0d0d0f]">
        <img
          src={authArtwork}
          alt="Painted Tokyo rooftop skyline at twilight"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0d0d0f] via-[#0d0d0f]/55 via-[22%] to-transparent"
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
    </div>
  );
};

export default Register;
