import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { listService } from '../services/listService';
import {
  QueueListIcon,
  PlusIcon,
  CheckIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';

const AddToListButton = ({ item, className = '' }) => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [lists, setLists] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busyListId, setBusyListId] = useState(null);
  const [error, setError] = useState('');
  const containerRef = useRef(null);

  const malId = Number(item?.malId);
  const isManga = Boolean(item?.isManga);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const fetchMyLists = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await listService.getMyLists();
      setLists(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load your lists');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenToggle = () => {
    if (!user) {
      navigate('/login');
      return;
    }
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      fetchMyLists();
    }
  };

  const isItemInList = (list) =>
    (list.items || []).some(
      (entry) => Number(entry.malId) === malId && Boolean(entry.isManga) === isManga
    );

  const handleToggleItem = async (list) => {
    if (!item || !Number.isFinite(malId) || busyListId) return;

    const alreadyInList = isItemInList(list);
    try {
      setBusyListId(list._id);
      setError('');

      const res = alreadyInList
        ? await listService.removeItem(list._id, malId, isManga)
        : await listService.addItem(list._id, {
            malId,
            isManga,
            title: item.title || `${isManga ? 'Manga' : 'Anime'} #${malId}`,
            imageUrl: item.imageUrl || null,
          });

      if (res?.data) {
        setLists((prev) => prev.map((l) => (l._id === list._id ? res.data : l)));
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Could not update list');
    } finally {
      setBusyListId(null);
    }
  };

  const accentHover = isManga
    ? 'hover:border-purple-400/40 hover:text-purple-300'
    : 'hover:border-primary/40 hover:text-primary';

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={handleOpenToggle}
        className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#141728]/60 backdrop-blur-xl border border-white/[0.12] text-gray-200 text-sm font-semibold shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] transition-all duration-200 ${accentHover}`}
      >
        <QueueListIcon className="w-4 h-4" />
        <span>Add to List</span>
      </button>

      {open && (
        <div className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-72 z-50 bg-[#141728]/95 backdrop-blur-xl border border-white/[0.14] rounded-2xl shadow-[0_16px_48px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.08)] overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08]">
            <h4 className="text-xs font-display font-bold uppercase tracking-wider text-gray-200">
              Save to Custom List
            </h4>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-gray-400 hover:text-white p-0.5 rounded-lg transition-colors"
              aria-label="Close"
            >
              <XMarkIcon className="w-4 h-4" />
            </button>
          </div>

          <div className="max-h-64 overflow-y-auto p-2 space-y-1">
            {error && (
              <p className="px-2.5 py-2 text-xs text-red-400 bg-red-500/10 rounded-lg border border-red-500/20 mb-1">
                {error}
              </p>
            )}

            {loading ? (
              <div className="py-6 text-center text-xs text-gray-400">Loading your lists...</div>
            ) : lists.length === 0 ? (
              <div className="py-5 px-3 text-center">
                <p className="text-xs text-gray-400 mb-2">You don&apos;t have any custom lists yet.</p>
              </div>
            ) : (
              lists.map((list) => {
                const inList = isItemInList(list);
                const isBusy = busyListId === list._id;
                return (
                  <button
                    key={list._id}
                    type="button"
                    onClick={() => handleToggleItem(list)}
                    disabled={isBusy}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-left text-sm transition-all disabled:opacity-60 ${
                      inList
                        ? isManga
                          ? 'bg-purple-500/15 border border-purple-500/30 text-white'
                          : 'bg-primary/15 border border-primary/30 text-white'
                        : 'hover:bg-white/[0.06] border border-transparent text-gray-300'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold truncate">{list.title}</p>
                      <p className="text-[11px] text-gray-400">
                        {(list.items || []).length} {(list.items || []).length === 1 ? 'item' : 'items'}
                      </p>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                        inList
                          ? isManga
                            ? 'bg-purple-500 border-purple-400 text-white'
                            : 'bg-primary border-primary text-white'
                          : 'border-white/20 text-transparent'
                      }`}
                    >
                      <CheckIcon className="w-3.5 h-3.5" />
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <div className="p-2 border-t border-white/[0.08]">
            <Link
              to="/lists/new"
              onClick={() => setOpen(false)}
              className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                isManga
                  ? 'bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 border border-purple-500/30'
                  : 'bg-primary/15 hover:bg-primary/25 text-primary border border-primary/30'
              }`}
            >
              <PlusIcon className="w-4 h-4" />
              Create New List
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};

export default AddToListButton;
