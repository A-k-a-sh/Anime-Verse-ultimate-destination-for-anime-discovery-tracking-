import { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/authService';
import { UserCircleIcon } from '@heroicons/react/24/solid';

const VALID_TABS = ['profile', 'password'];
const DEFAULT_TAB = 'profile';

const TABS = [
  { id: 'profile', label: 'Profile' },
  { id: 'password', label: 'Password' },
];

const Settings = () => {
  const { user, updateUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const activeTab = VALID_TABS.includes(tabParam) ? tabParam : DEFAULT_TAB;

  const setActiveTab = (tab) => {
    const nextTab = VALID_TABS.includes(tab) ? tab : DEFAULT_TAB;
    const nextParams = new URLSearchParams(searchParams);
    if (nextTab === DEFAULT_TAB) {
      nextParams.delete('tab');
    } else {
      nextParams.set('tab', nextTab);
    }
    setSearchParams(nextParams, { replace: true });
  };

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  const [profileData, setProfileData] = useState({
    username: '',
    email: '',
    avatar: '',
  });

  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  useEffect(() => {
    if (user) {
      setProfileData({
        username: user.username || '',
        email: user.email || '',
        avatar: user.avatar || '',
      });
    }
  }, [user]);

  const handleProfileUpdate = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const response = await authService.updateProfile(profileData);

      if (response.success) {
        updateUser(response.data);
        setMessage({ type: 'success', text: 'Profile updated' });
      } else {
        setMessage({ type: 'error', text: response.message || 'Update failed' });
      }
    } catch (error) {
      setMessage({
        type: 'error',
        text: error.response?.data?.message || 'Failed to update profile',
      });
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage({ type: '', text: '' });

    if (passwordData.newPassword !== passwordData.confirmPassword) {
      setMessage({ type: 'error', text: 'Passwords do not match' });
      setLoading(false);
      return;
    }

    if (passwordData.newPassword.length < 6) {
      setMessage({ type: 'error', text: 'Password must be at least 6 characters' });
      setLoading(false);
      return;
    }

    try {
      const response = await authService.changePassword({
        currentPassword: passwordData.currentPassword,
        newPassword: passwordData.newPassword,
      });

      if (response.success) {
        setMessage({ type: 'success', text: 'Password updated' });
        setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
      } else {
        setMessage({ type: 'error', text: response.message || 'Password change failed' });
      }
    } catch (error) {
      setMessage({
        type: 'error',
        text: error.response?.data?.message || 'Failed to change password',
      });
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'w-full h-10 bg-[#19191d] rounded-lg px-3.5 text-sm text-[#f4f4f5] placeholder-[#8c8c96] focus:outline-none focus:ring-1 focus:ring-white/25 transition-colors';

  return (
    <div className="min-h-screen bg-[#0d0d0f] text-[#f4f4f5] pt-6 sm:pt-8 pb-24">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl sm:text-4xl font-display font-medium tracking-[-0.025em] text-[#f4f4f5]">
              Settings
            </h1>
            <p className="text-[#8c8c96] text-sm mt-1">
              Manage your account details and security
            </p>
          </div>
          <Link
            to="/profile"
            className="text-xs font-medium text-[#8c8c96] hover:text-[#f4f4f5] transition-colors self-start sm:self-auto"
          >
            Back to profile
          </Link>
        </header>

        {/* Underline Tabs */}
        <nav className="flex items-center gap-6 border-b border-white/[0.07] mb-8">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setMessage({ type: '', text: '' });
                }}
                className={`relative pb-3 text-sm font-medium transition-colors cursor-pointer ${
                  isActive ? 'text-[#f4f4f5]' : 'text-[#8c8c96] hover:text-[#d4d4d9]'
                }`}
              >
                {tab.label}
                {isActive && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#ff6b6b] rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Status Message */}
        {message.text && (
          <div
            className={`mb-6 px-4 py-2.5 rounded-lg text-xs font-medium ${
              message.type === 'success'
                ? 'bg-[#162620] text-emerald-200'
                : 'bg-[#28181b] text-red-200'
            }`}
          >
            {message.text}
          </div>
        )}

        {/* Profile Form — Clean 2-column ledger rows */}
        {activeTab === 'profile' && (
          <form onSubmit={handleProfileUpdate} className="space-y-8">
            <div className="divide-y divide-white/[0.06]">
              <div className="py-5 first:pt-0 grid grid-cols-1 sm:grid-cols-[200px_minmax(0,1fr)] gap-3 sm:gap-8 items-start">
                <div>
                  <label htmlFor="settings-username" className="text-sm font-medium text-[#f4f4f5]">
                    Username
                  </label>
                  <p className="text-xs text-[#8c8c96] mt-0.5">Shown on your profile and reviews</p>
                </div>
                <input
                  id="settings-username"
                  type="text"
                  value={profileData.username}
                  onChange={(e) => setProfileData({ ...profileData, username: e.target.value })}
                  placeholder="Your username"
                  className={inputClass}
                  required
                />
              </div>

              <div className="py-5 grid grid-cols-1 sm:grid-cols-[200px_minmax(0,1fr)] gap-3 sm:gap-8 items-start">
                <div>
                  <label htmlFor="settings-email" className="text-sm font-medium text-[#f4f4f5]">
                    Email address
                  </label>
                  <p className="text-xs text-[#8c8c96] mt-0.5">Used to sign in to your account</p>
                </div>
                <input
                  id="settings-email"
                  type="email"
                  value={profileData.email}
                  onChange={(e) => setProfileData({ ...profileData, email: e.target.value })}
                  placeholder="you@example.com"
                  className={inputClass}
                  required
                />
              </div>

              <div className="py-5 grid grid-cols-1 sm:grid-cols-[200px_minmax(0,1fr)] gap-3 sm:gap-8 items-start">
                <div>
                  <label htmlFor="settings-avatar" className="text-sm font-medium text-[#f4f4f5]">
                    Avatar URL
                  </label>
                  <p className="text-xs text-[#8c8c96] mt-0.5">Direct link to a square image</p>
                </div>
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    {profileData.avatar ? (
                      <img
                        src={profileData.avatar}
                        alt="Avatar preview"
                        className="w-10 h-10 rounded-full object-cover shrink-0 ring-1 ring-white/[0.12]"
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src = `https://ui-avatars.com/api/?background=24242a&color=f4f4f5&name=${encodeURIComponent(profileData.username || 'U')}`;
                        }}
                      />
                    ) : (
                      <UserCircleIcon className="w-10 h-10 text-[#52525b] shrink-0" />
                    )}
                    <input
                      id="settings-avatar"
                      type="url"
                      value={profileData.avatar}
                      onChange={(e) => setProfileData({ ...profileData, avatar: e.target.value })}
                      placeholder="https://example.com/avatar.jpg"
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={loading}
                className="h-10 px-5 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] font-semibold text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? 'Saving' : 'Save changes'}
              </button>
            </div>
          </form>
        )}

        {/* Password Form */}
        {activeTab === 'password' && (
          <form onSubmit={handlePasswordChange} className="space-y-8">
            <div className="divide-y divide-white/[0.06]">
              <div className="py-5 first:pt-0 grid grid-cols-1 sm:grid-cols-[200px_minmax(0,1fr)] gap-3 sm:gap-8 items-start">
                <div>
                  <label htmlFor="settings-current-password" className="text-sm font-medium text-[#f4f4f5]">
                    Current password
                  </label>
                  <p className="text-xs text-[#8c8c96] mt-0.5">Verify your existing password</p>
                </div>
                <input
                  id="settings-current-password"
                  type="password"
                  value={passwordData.currentPassword}
                  onChange={(e) => setPasswordData({ ...passwordData, currentPassword: e.target.value })}
                  placeholder="Enter current password"
                  className={inputClass}
                  required
                />
              </div>

              <div className="py-5 grid grid-cols-1 sm:grid-cols-[200px_minmax(0,1fr)] gap-3 sm:gap-8 items-start">
                <div>
                  <label htmlFor="settings-new-password" className="text-sm font-medium text-[#f4f4f5]">
                    New password
                  </label>
                  <p className="text-xs text-[#8c8c96] mt-0.5">Minimum 6 characters</p>
                </div>
                <input
                  id="settings-new-password"
                  type="password"
                  value={passwordData.newPassword}
                  onChange={(e) => setPasswordData({ ...passwordData, newPassword: e.target.value })}
                  placeholder="Enter new password"
                  className={inputClass}
                  required
                />
              </div>

              <div className="py-5 grid grid-cols-1 sm:grid-cols-[200px_minmax(0,1fr)] gap-3 sm:gap-8 items-start">
                <div>
                  <label htmlFor="settings-confirm-password" className="text-sm font-medium text-[#f4f4f5]">
                    Confirm password
                  </label>
                  <p className="text-xs text-[#8c8c96] mt-0.5">Re-enter your new password</p>
                </div>
                <input
                  id="settings-confirm-password"
                  type="password"
                  value={passwordData.confirmPassword}
                  onChange={(e) => setPasswordData({ ...passwordData, confirmPassword: e.target.value })}
                  placeholder="Confirm new password"
                  className={inputClass}
                  required
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={loading}
                className="h-10 px-5 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] font-semibold text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? 'Updating' : 'Update password'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default Settings;
