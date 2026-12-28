import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { listService } from '../services/listService';
import Loader from '../components/Loader';
import {
  ArrowLeftIcon,
  HeartIcon,
  PencilSquareIcon,
  TrashIcon,
  GlobeAltIcon,
  LockClosedIcon,
  QueueListIcon,
} from '@heroicons/react/24/outline';
import { HeartIcon as HeartSolidIcon, UserCircleIcon } from '@heroicons/react/24/solid';

const CARD_CLASS =
  'bg-[#141728]/60 backdrop-blur-xl border border-white/[0.12] rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)]';

const ListDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [list, setList] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [liking, setLiking] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const fetchList = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await listService.getList(id);
      setList(res?.data || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load this list');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const ownerId = list?.userId?._id || list?.userId;
  const isOwner = Boolean(user && ownerId && user._id?.toString() === ownerId.toString());

  const handleToggleLike = async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (!list || liking) return;

    try {
      setLiking(true);
      const res = await listService.toggleLike(list._id);
      if (res?.success) {
        setList((prev) => ({
          ...prev,
          isLikedByCurrentUser: res.data.isLikedByCurrentUser,
          likesCount: res.data.likesCount,
        }));
      }
    } catch (err) {
      console.error('Failed to toggle like:', err);
    } finally {
      setLiking(false);
    }
  };

  const handleDelete = async () => {
    if (!list || deleting) return;
    if (!window.confirm('Delete this custom list? This action cannot be undone.')) return;

    try {
      setDeleting(true);
      await listService.deleteList(list._id);
      navigate('/lists');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete list');
      setDeleting(false);
    }
  };

  if (loading) return <Loader fullScreen />;

  if (error || !list) {
    return (
      <div className="min-h-screen bg-dark-100 py-20 px-4 flex flex-col items-center justify-center text-center">
        <div className={`${CARD_CLASS} max-w-md w-full p-8`}>
          <QueueListIcon className="w-12 h-12 text-gray-500 mx-auto mb-3 opacity-60" />
          <h2 className="text-2xl font-display font-bold text-white mb-2">List Unavailable</h2>
          <p className="text-sm text-gray-400 mb-6">{error || 'This list could not be found.'}</p>
          <Link
            to="/lists"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-semibold text-white transition-all"
          >
            <ArrowLeftIcon className="w-4 h-4" />
            Back to Lists
          </Link>
        </div>
      </div>
    );
  }

  const items = [...(list.items || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const author = list.userId;

  return (
    <div className="relative min-h-screen py-12 overflow-hidden bg-dark-100">
      <div className="absolute -top-24 left-1/4 w-96 h-96 bg-primary/10 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute top-32 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-[140px] pointer-events-none" />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <Link
          to="/lists"
          className="inline-flex items-center gap-2 text-sm font-semibold text-gray-400 hover:text-white mb-6 transition-colors"
        >
          <ArrowLeftIcon className="w-4 h-4" />
          All Lists
        </Link>

        {/* List Header */}
        <div className={`${CARD_CLASS} p-6 sm:p-8 mb-8 relative overflow-hidden`}>
          <div className="absolute top-0 inset-x-10 h-[1px] bg-gradient-to-r from-transparent via-primary/35 to-transparent pointer-events-none" />
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-3">
                {list.isRanked && (
                  <span className="px-2.5 py-0.5 rounded-lg bg-primary/15 border border-primary/30 text-primary text-xs font-bold uppercase tracking-wider">
                    Ranked
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border text-xs font-semibold ${
                    list.isPublic
                      ? 'bg-white/5 border-white/15 text-gray-300'
                      : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                  }`}
                >
                  {list.isPublic ? (
                    <>
                      <GlobeAltIcon className="w-3.5 h-3.5" /> Public
                    </>
                  ) : (
                    <>
                      <LockClosedIcon className="w-3.5 h-3.5" /> Private
                    </>
                  )}
                </span>
                <span className="text-xs font-medium text-gray-400">
                  {items.length} {items.length === 1 ? 'title' : 'titles'}
                </span>
              </div>

              <h1 className="text-3xl sm:text-4xl font-display font-black tracking-tight text-white mb-3 break-words">
                {list.title}
              </h1>

              {list.description && (
                <p className="text-sm text-gray-300 leading-relaxed max-w-3xl mb-5 whitespace-pre-line">
                  {list.description}
                </p>
              )}

              <div className="flex items-center gap-2.5">
                {author?.avatar ? (
                  <img
                    src={author.avatar}
                    alt={author.username}
                    className="w-7 h-7 rounded-full object-cover ring-1 ring-white/20"
                  />
                ) : (
                  <UserCircleIcon className="w-7 h-7 text-gray-500" />
                )}
                <span className="text-sm font-medium text-gray-300">
                  Curated by <span className="text-white font-semibold">{author?.username || 'Member'}</span>
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                onClick={handleToggleLike}
                disabled={liking}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-semibold transition-all ${
                  list.isLikedByCurrentUser
                    ? 'bg-primary/20 border-primary/40 text-primary shadow-glow-sm'
                    : 'bg-white/5 hover:bg-white/10 border-white/15 text-gray-200 hover:text-white'
                }`}
              >
                {list.isLikedByCurrentUser ? (
                  <HeartSolidIcon className="w-4 h-4 text-primary" />
                ) : (
                  <HeartIcon className="w-4 h-4" />
                )}
                <span>{list.likesCount ?? (list.likes?.length || 0)}</span>
              </button>

              {isOwner && (
                <>
                  <Link
                    to={`/lists/${list._id}/edit`}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-gray-200 hover:text-white text-sm font-semibold transition-all"
                  >
                    <PencilSquareIcon className="w-4 h-4" />
                    Edit
                  </Link>
                  <button
                    onClick={handleDelete}
                    disabled={deleting}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 text-sm font-semibold transition-all disabled:opacity-50"
                  >
                    <TrashIcon className="w-4 h-4" />
                    {deleting ? 'Deleting...' : 'Delete'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Items Display */}
        {items.length === 0 ? (
          <div className={`${CARD_CLASS} py-16 px-6 text-center`}>
            <QueueListIcon className="w-12 h-12 text-gray-500 mx-auto mb-3 opacity-60" />
            <h3 className="text-xl font-display font-bold text-white mb-2">This list is empty</h3>
            <p className="text-sm text-gray-400 mb-6">
              {isOwner
                ? 'Start adding anime or manga titles to build your collection.'
                : 'The creator has not added any titles yet.'}
            </p>
            {isOwner && (
              <Link
                to={`/lists/${list._id}/edit`}
                className="inline-flex items-center gap-2 bg-gradient-to-r from-primary to-secondary text-white px-5 py-2.5 rounded-xl font-bold text-sm hover:shadow-glow-md transition-all"
              >
                <PencilSquareIcon className="w-4 h-4" />
                Add Titles
              </Link>
            )}
          </div>
        ) : list.isRanked ? (
          <div className="space-y-4">
            {items.map((item, idx) => {
              const targetPath = item.isManga ? `/manga/${item.malId}` : `/anime/${item.malId}`;
              return (
                <div
                  key={`${item.isManga ? 'm' : 'a'}-${item.malId}-${idx}`}
                  className={`${CARD_CLASS} p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center gap-4 hover:border-white/25 transition-all`}
                >
                  <div className="flex items-center gap-4 shrink-0">
                    <span className="w-10 text-center text-2xl sm:text-3xl font-display font-black text-gradient">
                      #{idx + 1}
                    </span>
                    <Link to={targetPath} className="block w-16 h-24 rounded-xl overflow-hidden bg-dark-300 shrink-0 ring-1 ring-white/10">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-600 text-xs">
                          No img
                        </div>
                      )}
                    </Link>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                          item.isManga
                            ? 'bg-purple-500/15 border-purple-500/30 text-purple-300'
                            : 'bg-primary/15 border-primary/30 text-primary'
                        }`}
                      >
                        {item.isManga ? 'Manga' : 'Anime'}
                      </span>
                    </div>
                    <Link
                      to={targetPath}
                      className="text-lg font-display font-bold text-white hover:text-primary transition-colors line-clamp-1"
                    >
                      {item.title}
                    </Link>
                    {item.note && (
                      <p className="text-sm text-gray-400 mt-1.5 leading-relaxed">
                        {item.note}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
            {items.map((item, idx) => {
              const targetPath = item.isManga ? `/manga/${item.malId}` : `/anime/${item.malId}`;
              return (
                <div
                  key={`${item.isManga ? 'm' : 'a'}-${item.malId}-${idx}`}
                  className={`${CARD_CLASS} overflow-hidden flex flex-col hover:border-white/25 transition-all group`}
                >
                  <Link to={targetPath} className="relative aspect-[2/3] bg-dark-300 overflow-hidden block">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-gray-600 text-xs">
                        No image
                      </div>
                    )}
                    <span
                      className={`absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider backdrop-blur-md border ${
                        item.isManga
                          ? 'bg-[#0C0E18]/80 border-purple-500/40 text-purple-300'
                          : 'bg-[#0C0E18]/80 border-primary/40 text-primary'
                      }`}
                    >
                      {item.isManga ? 'Manga' : 'Anime'}
                    </span>
                  </Link>
                  <div className="p-3.5 flex-1 flex flex-col">
                    <Link
                      to={targetPath}
                      className="text-sm font-display font-bold text-white group-hover:text-primary transition-colors line-clamp-2 mb-1"
                    >
                      {item.title}
                    </Link>
                    {item.note && (
                      <p className="text-xs text-gray-400 line-clamp-3 mt-1">{item.note}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default ListDetail;
