import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { listService } from '../services/listService';
import {
  QueueListIcon,
  PlusIcon,
  CheckIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';

const AddToListButton = ({ item, className = '', label = 'Save to list' }) => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [lists, setLists] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busyListId, setBusyListId] = useState(null);
  const [error, setError] = useState('');

  const malId = Number(item?.malId);
  const isManga = Boolean(item?.isManga);

  useEffect(() => {
    if (!open) return;

    const handleEsc = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('keydown', handleEsc);
    return () => {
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

  return (
    <div className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={handleOpenToggle}
        className="h-11 inline-flex items-center justify-center gap-2 px-4 rounded-lg bg-transparent hover:bg-white/[0.06] border border-white/[0.08] text-[#b4b4bc] hover:text-[#f4f4f5] text-sm font-medium transition-colors duration-150"
      >
        <QueueListIcon className="w-4 h-4 shrink-0" />
        <span>{label}</span>
      </button>

      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm bg-[#141417] border border-white/[0.12] rounded-2xl shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08]">
                <h4 className="text-sm font-medium text-[#f4f4f5]">
                  Save to custom list
                </h4>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="text-[#8c8c96] hover:text-[#f4f4f5] p-1 rounded-md transition-colors"
                  aria-label="Close"
                >
                  <XMarkIcon className="w-4 h-4" />
                </button>
              </div>

              <div className="max-h-64 overflow-y-auto p-2 space-y-1">
                {error && (
                  <p className="px-3 py-2 text-xs text-red-300 bg-red-500/10 rounded-lg border border-red-400/20 mb-1">
                    {error}
                  </p>
                )}

                {loading ? (
                  <div className="py-6 text-center text-xs text-[#8c8c96]">Loading your lists...</div>
                ) : lists.length === 0 ? (
                  <div className="py-6 px-3 text-center">
                    <p className="text-xs text-[#8c8c96]">You do not have any custom lists yet.</p>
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
                        className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-left text-sm transition-colors disabled:opacity-60 ${
                          inList
                            ? 'bg-[#1f1f24] border border-white/[0.12] text-[#f4f4f5]'
                            : 'hover:bg-white/[0.04] border border-transparent text-[#d4d4d9]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium truncate">{list.title}</p>
                          <p className="text-[11px] text-[#8c8c96] tabular-nums">
                            {(list.items || []).length} {(list.items || []).length === 1 ? 'item' : 'items'}
                          </p>
                        </div>
                        <span
                          className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                            inList
                              ? isManga
                                ? 'bg-purple-500 border-purple-400 text-white'
                                : 'bg-[#ff6b6b] border-[#ff6b6b] text-[#0d0d0f]'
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
                  className="w-full h-9 flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium bg-[#1f1f24] hover:bg-[#28282f] border border-white/[0.08] text-[#f4f4f5] transition-colors"
                >
                  <PlusIcon className="w-4 h-4" />
                  <span>Create new list</span>
                </Link>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default AddToListButton;
