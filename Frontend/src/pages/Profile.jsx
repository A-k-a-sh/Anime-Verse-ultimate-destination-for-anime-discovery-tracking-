import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/authService';
import { watchlistService } from '../services/watchlistService';
import StatsCharts from '../components/StatsCharts';
import { UserCircleIcon, CameraIcon } from '@heroicons/react/24/solid';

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
        setMessage({ type: 'success', text: 'Profile updated successfully!' });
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

  return (
    <div className="relative min-h-screen py-12 overflow-hidden bg-dark-100">
      {/* Ambient Neon Glow */}
      <div className="absolute -top-24 left-1/4 w-96 h-96 bg-primary/10 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute top-32 right-1/4 w-96 h-96 bg-secondary/10 rounded-full blur-[140px] pointer-events-none" />

      <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Profile Header */}
        <div className="relative bg-[#141728]/60 backdrop-blur-xl rounded-3xl p-6 sm:p-8 mb-8 border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] overflow-hidden">
          <div className="absolute top-0 inset-x-10 h-[1px] bg-gradient-to-r from-transparent via-primary/35 to-transparent pointer-events-none" />
          <div className="absolute inset-0 bg-[radial-gradient(#ffffff0d_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none" />
          <div className="relative z-10 flex flex-col sm:flex-row items-center sm:items-start gap-6">
            <div className="relative shrink-0">
              {user?.avatar ? (
                <img
                  src={user.avatar}
                  alt={user.username}
                  className="w-24 h-24 rounded-full object-cover ring-2 ring-primary/50 shadow-glow-sm"
                />
              ) : (
                <div className="w-24 h-24 rounded-full ring-2 ring-primary/50 shadow-glow-sm bg-dark-100 flex items-center justify-center">
                  <UserCircleIcon className="w-24 h-24 text-gray-500" />
                </div>
              )}
              <Link
                to="/settings"
                title="Change avatar in Settings"
                aria-label="Change avatar in Settings"
                className="absolute bottom-0 right-0 bg-primary hover:bg-primary/90 text-white p-2 rounded-full shadow-lg border-2 border-[#0B0C15] transition-all hover:scale-110"
              >
                <CameraIcon className="w-4 h-4" />
              </Link>
            </div>
            <div className="flex-1 w-full text-center sm:text-left">
              {message.text && (
                <div
                  className={`mb-4 px-4 py-2.5 rounded-xl text-sm backdrop-blur-md ${
                    message.type === 'success'
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                      : 'bg-red-500/10 text-red-400 border border-red-500/30'
                  }`}
                >
                  {message.text}
                </div>
              )}
              {editing ? (
                <div className="space-y-3">
                  <input
                    type="text"
                    value={formData.username}
                    onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                    className="w-full bg-white/[0.05] border border-white/[0.10] text-white placeholder-gray-500 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition-all"
                    placeholder="Username"
                  />
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full bg-white/[0.05] border border-white/[0.10] text-white placeholder-gray-500 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition-all"
                    placeholder="Email"
                  />
                  <div className="flex flex-wrap justify-center sm:justify-start gap-2 pt-1">
                    <button
                      onClick={handleSave}
                      disabled={saving}
                      className="bg-gradient-to-r from-primary to-secondary text-white px-5 py-2 rounded-xl font-bold text-sm shadow-lg hover:shadow-glow-md hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:hover:scale-100"
                    >
                      {saving ? 'Saving...' : 'Save Changes'}
                    </button>
                    <button
                      onClick={handleCancel}
                      disabled={saving}
                      className="bg-white/5 hover:bg-white/10 border border-white/10 text-gray-200 hover:text-white px-5 py-2 rounded-xl font-semibold text-sm transition-all"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <h1 className="text-3xl font-display font-black tracking-tight text-white mb-1">{user?.username}</h1>
                  <p className="text-gray-400 text-sm mb-4">{user?.email}</p>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                    <button
                      onClick={() => {
                        setMessage({ type: '', text: '' });
                        setEditing(true);
                      }}
                      className="bg-gradient-to-r from-primary to-secondary text-white px-5 py-2 rounded-xl font-bold text-sm shadow-lg hover:shadow-glow-md hover:scale-105 active:scale-95 transition-all"
                    >
                      Edit Profile
                    </button>
                    <Link
                      to="/lists"
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-gray-200 hover:text-white font-semibold text-sm backdrop-blur-md border border-white/10 hover:border-white/25 transition-all"
                    >
                      Custom Lists
                    </Link>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <div className="bg-[#141728]/60 backdrop-blur-xl bg-gradient-to-br from-emerald-500/10 to-transparent rounded-2xl p-6 text-center border border-white/[0.12] hover:border-emerald-500/30 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] transition-all">
            <div className="text-3xl font-display font-black text-emerald-400 mb-1">{stats?.completed || 0}</div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Completed</p>
          </div>
          <div className="bg-[#141728]/60 backdrop-blur-xl bg-gradient-to-br from-primary/10 to-transparent rounded-2xl p-6 text-center border border-white/[0.12] hover:border-primary/30 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] transition-all">
            <div className="text-3xl font-display font-black text-primary mb-1">{stats?.watching || 0}</div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Watching</p>
          </div>
          <div className="bg-[#141728]/60 backdrop-blur-xl bg-gradient-to-br from-secondary/10 to-transparent rounded-2xl p-6 text-center border border-white/[0.12] hover:border-secondary/30 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] transition-all">
            <div className="text-3xl font-display font-black text-secondary mb-1">{stats?.planToWatch || 0}</div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Plan to Watch</p>
          </div>
          <div className="bg-[#141728]/60 backdrop-blur-xl bg-gradient-to-br from-amber-500/10 to-transparent rounded-2xl p-6 text-center border border-white/[0.12] hover:border-amber-500/30 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] transition-all">
            <div className="text-3xl font-display font-black text-amber-400 mb-1">{stats?.averageRating ? parseFloat(stats.averageRating).toFixed(1) : 'N/A'}</div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Avg Rating</p>
          </div>
        </div>

        {/* Stats Charts */}
        <StatsCharts stats={stats} />

        {/* Preferences */}
        <div className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl p-6 border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)]">
          <h2 className="text-xl font-display font-bold text-white mb-4">Preferences</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-3">Explore Genres</label>
              <div className="flex flex-wrap gap-2">
                {['Action', 'Comedy', 'Drama', 'Fantasy', 'Romance', 'Sci-Fi'].map((genre) => (
                  <Link
                    key={genre}
                    to={`/browse?genre=${encodeURIComponent(genre)}`}
                    className="px-3.5 py-1.5 bg-white/[0.04] hover:bg-primary/20 text-gray-300 hover:text-white rounded-xl text-xs font-semibold transition-all border border-white/10 hover:border-primary/40 hover:scale-105"
                  >
                    {genre}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Profile;
