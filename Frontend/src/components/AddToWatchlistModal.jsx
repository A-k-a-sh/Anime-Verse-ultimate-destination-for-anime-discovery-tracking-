import { useState, useEffect } from 'react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { motion, AnimatePresence } from 'framer-motion';
import { watchlistService } from '../services/watchlistService';
import { useAuth } from '../context/AuthContext';
import Toast from './Toast';

const AddToWatchlistModal = ({ anime, isOpen, onClose, onSuccess, isManga = false }) => {
  const { isAuthenticated } = useAuth();
  const [formData, setFormData] = useState({
    status: 'plan-to-watch',
    episodesWatched: 0,
    userRating: 0,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [existingEntry, setExistingEntry] = useState(null);
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const totalEpisodes = isManga ? (anime?.chapters || 9999) : (anime?.episodes || 9999);

  useEffect(() => {
    if (isOpen && anime) {
      checkExisting();
    }
  }, [isOpen, anime]);

  const checkExisting = async () => {
    try {
      const entry = await watchlistService.checkInWatchlist(anime.malId || anime.mal_id);
      if (entry) {
        setExistingEntry(entry);
        setFormData({
          status: entry.status,
          episodesWatched: entry.episodesWatched || 0,
          userRating: entry.userRating || 0,
        });
      }
    } catch (err) {
      console.error('Error checking watchlist:', err);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      // Auto-fill episodes if status is completed
      const submitData = {
        ...formData,
        episodesWatched: formData.status === 'completed' ? totalEpisodes : formData.episodesWatched,
      };

      if (existingEntry) {
        // Update existing entry
        await watchlistService.updateWatchlistItem(existingEntry._id, submitData);
        // Show success message
        setToastMessage(isManga ? 'Reading list updated!' : 'Watchlist updated!');
      } else {
        // Add new entry
        await watchlistService.addToWatchlist({
          malId: anime.malId || anime.mal_id,
          isManga: isManga,
          ...submitData,
        });
        // Show success message
        setToastMessage(isManga ? 'Added to reading list!' : 'Added to watchlist!');
      }
      setShowToast(true);
      setTimeout(async () => {
        if (onSuccess) {
          await onSuccess();
        } else {
          onClose();
        }
      }, 500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update watchlist');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm('Remove from watchlist?')) return;
    
    try {
      await watchlistService.removeFromWatchlist(existingEntry._id);
      if (onSuccess) {
        await onSuccess();
      } else {
        onClose();
      }
    } catch (err) {
      setError('Failed to remove from watchlist');
    }
  };

  if (!isAuthenticated) return null;

  const showEpisodesField = formData.status !== 'plan-to-watch';
  const showRatingField = formData.status !== 'plan-to-watch';
  const episodesLabel = isManga ? 'Chapters Read' : 'Episodes Watched';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.2 }}
            className="bg-[#141728]/80 backdrop-blur-xl border border-white/[0.12] rounded-2xl max-w-md w-full p-6 shadow-[0_8px_32px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6 pb-3 border-b border-white/[0.10]">
              <h2 className="text-xl font-display font-bold tracking-tight text-white">
                {existingEntry ? 'Update Watchlist' : 'Add to Watchlist'}
              </h2>
              <button
                onClick={onClose}
                aria-label="Close modal"
                className="p-1.5 text-gray-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
                  Status
                </label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  className="input-glass"
                >
                  <option value="watching" className="bg-[#141726]">{isManga ? '📖 Reading' : '📺 Watching'}</option>
                  <option value="completed" className="bg-[#141726]">✔️ Completed</option>
                  <option value="plan-to-watch" className="bg-[#141726]">{isManga ? '📝 Plan to Read' : '📝 Plan to Watch'}</option>
                  <option value="dropped" className="bg-[#141726]">🚫 Dropped</option>
                </select>
              </div>

              {showEpisodesField && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
                    {episodesLabel}
                    {formData.status === 'completed' && totalEpisodes !== 9999 && (
                      <span className="text-[11px] normal-case tracking-normal text-gray-500 ml-2">(Auto-filled on save)</span>
                    )}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={totalEpisodes}
                    value={formData.status === 'completed' ? totalEpisodes : formData.episodesWatched}
                    onChange={(e) => setFormData({ ...formData, episodesWatched: parseInt(e.target.value) || 0 })}
                    disabled={formData.status === 'completed'}
                    className="input-glass disabled:opacity-50 disabled:cursor-not-allowed"
                  />
                </div>
              )}

              {showRatingField && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
                    Your Rating (0-10)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="10"
                    step="0.5"
                    value={formData.userRating}
                    onChange={(e) => setFormData({ ...formData, userRating: parseFloat(e.target.value) || 0 })}
                    className="input-glass"
                  />
                </div>
              )}

              <div className="flex gap-3 pt-4">
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-primary flex-1 disabled:opacity-50 disabled:hover:scale-100"
                >
                  {loading ? 'Saving...' : existingEntry ? 'Update' : 'Add to List'}
                </button>
                {existingEntry && (
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="px-5 bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-400 font-semibold text-sm py-3 rounded-xl transition-all"
                  >
                    Remove
                  </button>
                )}
              </div>
            </form>
          </motion.div>

          {/* Success Toast */}
          {showToast && (
            <Toast
              message={toastMessage}
              type="success"
              onClose={() => setShowToast(false)}
            />
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default AddToWatchlistModal;
