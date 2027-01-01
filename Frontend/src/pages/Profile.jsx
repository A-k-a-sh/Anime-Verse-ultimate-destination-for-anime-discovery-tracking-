import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/authService';
import { watchlistService } from '../services/watchlistService';
import StatsCharts from '../components/StatsCharts';
import { CameraIcon } from '@heroicons/react/24/outline';
import { UserCircleIcon } from '@heroicons/react/24/solid';

const Profile = () => {
  const { user, updateUser } = useAuth();
  const [stats, setStats] = useState(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [formData, setFormData] = useState({
    username: user?.username || '',
    email: user?.email || '',
  });

  useEffect(() => {
    if (user) {
      setFormData({
        username: user.username || '',
        email: user.email || '',
      });
    }
  }, [user]);

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      const response = await watchlistService.getStats();
      setStats(response.data);
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage({ type: '', text: '' });
    try {
      const response = await authService.updateProfile({
        username: formData.username,
        email: formData.email,
        avatar: user?.avatar || '',
      });
      if (response.success) {
        updateUser(response.data);
        setMessage({ type: 'success', text: 'Profile updated' });
        setEditing(false);
      } else {
        setMessage({ type: 'error', text: response.message || 'Update failed' });
      }
    } catch (error) {
      setMessage({
        type: 'error',
        text: error.response?.data?.message || 'Failed to update profile',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setFormData({
      username: user?.username || '',
      email: user?.email || '',
    });
    setMessage({ type: '', text: '' });
    setEditing(false);
  };

  const statItems = [
    { label: 'Completed', value: stats?.completed || 0 },
    { label: 'Watching', value: stats?.watching || 0 },
    { label: 'Plan to watch', value: stats?.planToWatch || 0 },
    {
      label: 'Average rating',
      value: stats?.averageRating ? parseFloat(stats.averageRating).toFixed(1) : '—',
    },
  ];

  return (
    <div className="min-h-screen bg-[#0d0d0f] text-[#f4f4f5] pt-6 sm:pt-8 pb-24">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Identity Header */}
        <header className="flex flex-col sm:flex-row sm:items-center gap-6 pb-8 border-b border-white/[0.07]">
          <div className="relative shrink-0 self-center sm:self-auto">
            {user?.avatar ? (
              <img
                src={user.avatar}
                alt={user.username}
                className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover ring-1 ring-white/[0.12]"
              />
            ) : (
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-[#19191d] flex items-center justify-center ring-1 ring-white/[0.10]">
                <UserCircleIcon className="w-20 h-20 text-[#52525b]" />
              </div>
            )}
            <Link
              to="/settings"
              title="Change avatar in Settings"
              aria-label="Change avatar in Settings"
              className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#24242a] hover:bg-[#2f2f37] text-[#f4f4f5] border-2 border-[#0d0d0f] flex items-center justify-center transition-colors"
            >
              <CameraIcon className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="flex-1 min-w-0 text-center sm:text-left">
            {message.text && (
              <div
                className={`mb-3 inline-flex px-3 py-1.5 rounded-lg text-xs font-medium ${
                  message.type === 'success'
                    ? 'bg-[#162620] text-emerald-200'
                    : 'bg-[#28181b] text-red-200'
                }`}
              >
                {message.text}
              </div>
            )}

            {editing ? (
              <div className="space-y-3 max-w-sm mx-auto sm:mx-0">
                <input
                  type="text"
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                  placeholder="Username"
                  className="w-full h-10 bg-[#19191d] text-[#f4f4f5] placeholder-[#8c8c96] rounded-lg px-3.5 text-sm focus:outline-none focus:ring-1 focus:ring-white/25 transition-colors"
                />
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="Email"
                  className="w-full h-10 bg-[#19191d] text-[#f4f4f5] placeholder-[#8c8c96] rounded-lg px-3.5 text-sm focus:outline-none focus:ring-1 focus:ring-white/25 transition-colors"
                />
                <div className="flex flex-wrap justify-center sm:justify-start gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving}
                    className="h-9 px-4 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] font-semibold text-xs transition-colors disabled:opacity-50"
                  >
                    {saving ? 'Saving' : 'Save changes'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCancel}
                    disabled={saving}
                    className="h-9 px-4 rounded-lg bg-[#19191d] hover:bg-[#24242a] text-[#b4b4bc] hover:text-[#f4f4f5] font-medium text-xs transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="min-w-0">
                  <h1 className="text-2xl sm:text-3xl font-display font-medium tracking-[-0.02em] text-[#f4f4f5] truncate">
                    {user?.username}
                  </h1>
                  <p className="text-[#8c8c96] text-sm mt-0.5 truncate">{user?.email}</p>
                </div>

                <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setMessage({ type: '', text: '' });
                      setEditing(true);
                    }}
                    className="h-9 px-4 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] font-semibold text-xs transition-colors"
                  >
                    Edit profile
                  </button>
                  <Link
                    to="/lists"
                    className="h-9 inline-flex items-center px-3.5 rounded-lg bg-[#19191d] hover:bg-[#24242a] text-[#d4d4d9] hover:text-[#f4f4f5] font-medium text-xs transition-colors"
                  >
                    Custom lists
                  </Link>
                  <Link
                    to="/settings"
                    className="h-9 inline-flex items-center px-3.5 rounded-lg bg-transparent hover:bg-white/[0.06] text-[#8c8c96] hover:text-[#f4f4f5] font-medium text-xs transition-colors"
                  >
                    Settings
                  </Link>
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Open Typographic Stats Row (no 4 rainbow boxes) */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-y-6 gap-x-8">
          {statItems.map((item) => (
            <div key={item.label}>
              <p className="text-xs text-[#8c8c96] mb-1">{item.label}</p>
              <p className="text-3xl font-display font-medium text-[#f4f4f5] tabular-nums leading-none">
                {item.value}
              </p>
            </div>
          ))}
        </section>

        {/* Taste & Library Charts */}
        <StatsCharts stats={stats} />

        {/* Quick Genre Links */}
        <section className="pt-4">
          <h2 className="text-sm font-medium text-[#f4f4f5] mb-3">Explore genres</h2>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {['Action', 'Comedy', 'Drama', 'Fantasy', 'Romance', 'Sci-Fi'].map((genre) => (
              <Link
                key={genre}
                to={`/browse?genre=${encodeURIComponent(genre)}`}
                className="text-sm text-[#b4b4bc] hover:text-[#ff6b6b] transition-colors"
              >
                {genre}
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

export default Profile;
