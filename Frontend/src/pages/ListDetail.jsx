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
  LockClosedIcon,
  QueueListIcon,
} from '@heroicons/react/24/outline';
import { HeartIcon as HeartSolidIcon, UserCircleIcon } from '@heroicons/react/24/solid';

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
  const isOwner = Boolean(
    user && ownerId && user._id?.toString() === ownerId.toString()
  );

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
    if (!window.confirm('Delete this list? This action cannot be undone.')) return;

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
      <div className="min-h-screen bg-[#0d0d0f] py-24 px-4 text-center">
        <QueueListIcon className="w-8 h-8 text-[#8c8c96] mx-auto mb-3" />
        <h1 className="text-2xl font-semibold text-[#f4f4f5] mb-2">List unavailable</h1>
        <p className="text-sm text-[#8c8c96] mb-6">
          {error || 'This list could not be found.'}
        </p>
        <Link
          to="/lists"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] text-sm font-medium transition-colors"
        >
          <ArrowLeftIcon className="w-4 h-4" />
          <span>Back to lists</span>
        </Link>
      </div>
    );
  }

  const items = [...(list.items || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const author = list.userId;

  return (
    <div className="min-h-screen bg-[#0d0d0f] pt-6 sm:pt-8 pb-24">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <Link
          to="/lists"
          className="inline-flex items-center gap-1.5 text-sm text-[#8c8c96] hover:text-[#f4f4f5] mb-6 transition-colors"
        >
          <ArrowLeftIcon className="w-4 h-4" />
          <span>Lists</span>
        </Link>

        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-start justify-between gap-6 pb-8 border-b border-white/[0.08] mb-10">
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#8c8c96] mb-3 tabular-nums">
              {list.isRanked && (
                <>
                  <span className="text-[#ff6b6b] font-medium">Ranked</span>
                  <span>·</span>
                </>
              )}
              {!list.isPublic && (
                <>
                  <span className="inline-flex items-center gap-1 text-[#d4d4d9]">
                    <LockClosedIcon className="w-3 h-3" /> Private
                  </span>
                  <span>·</span>
                </>
              )}
              <span>
                {items.length} {items.length === 1 ? 'title' : 'titles'}
              </span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#f4f4f5] mb-3 break-words">
              {list.title}
            </h1>

            {list.description && (
              <p className="text-sm sm:text-base text-[#b4b4bc] leading-relaxed max-w-2xl mb-5 whitespace-pre-line">
                {list.description}
              </p>
            )}

            <div className="flex items-center gap-2 text-xs text-[#8c8c96]">
              {author?.avatar ? (
                <img
                  src={author.avatar}
                  alt={author.username}
                  className="w-6 h-6 rounded-full object-cover bg-[#1f1f24]"
                />
              ) : (
                <UserCircleIcon className="w-6 h-6 text-[#5a5a63]" />
              )}
              <span>
                Curated by{' '}
                <span className="text-[#f4f4f5] font-medium">
                  {author?.username || 'Member'}
                </span>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleLike}
              disabled={liking}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                list.isLikedByCurrentUser
                  ? 'bg-[#19191d] text-[#ff6b6b]'
                  : 'bg-[#141417] hover:bg-[#1f1f24] text-[#d4d4d9] hover:text-[#f4f4f5]'
              }`}
            >
              {list.isLikedByCurrentUser ? (
                <HeartSolidIcon className="w-4 h-4" />
              ) : (
                <HeartIcon className="w-4 h-4" />
              )}
              <span className="font-mono tabular-nums">
                {list.likesCount ?? (list.likes?.length || 0)}
              </span>
            </button>

            {isOwner && (
              <>
                <Link
                  to={`/lists/${list._id}/edit`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#141417] hover:bg-[#1f1f24] text-[#d4d4d9] hover:text-[#f4f4f5] text-sm font-medium transition-colors"
                >
                  <PencilSquareIcon className="w-4 h-4" />
                  <span>Edit</span>
                </Link>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#141417] hover:bg-[#2a1d20] text-[#8c8c96] hover:text-[#ff6b6b] text-sm font-medium transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <TrashIcon className="w-4 h-4" />
                  <span>{deleting ? 'Deleting…' : 'Delete'}</span>
                </button>
              </>
            )}
          </div>
        </header>

        {/* Items */}
        {items.length === 0 ? (
          <div className="py-20 text-center">
            <QueueListIcon className="w-8 h-8 text-[#8c8c96] mx-auto mb-3" />
            <h2 className="text-base font-medium text-[#f4f4f5] mb-1">This list is empty</h2>
            <p className="text-sm text-[#8c8c96] mb-6">
              {isOwner
                ? 'Start adding anime or manga titles to build your collection.'
                : 'The creator has not added any titles yet.'}
            </p>
            {isOwner && (
              <Link
                to={`/lists/${list._id}/edit`}
                className="inline-flex items-center gap-1.5 bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] px-4 py-2 rounded-lg font-medium text-sm transition-colors"
              >
                <PencilSquareIcon className="w-4 h-4" />
                <span>Add titles</span>
              </Link>
            )}
          </div>
        ) : list.isRanked ? (
          <div className="divide-y divide-white/[0.06]">
            {items.map((item, idx) => {
              const targetPath = item.isManga
                ? `/manga/${item.malId}`
                : `/anime/${item.malId}`;
              return (
                <div
                  key={`${item.isManga ? 'm' : 'a'}-${item.malId}-${idx}`}
                  className="py-5 flex items-start gap-5 group"
                >
                  <span
                    className={`w-8 text-lg font-mono tabular-nums text-right shrink-0 pt-1 ${
                      idx < 3 ? 'text-[#ff6b6b] font-medium' : 'text-[#8c8c96]'
                    }`}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>

                  <Link
                    to={targetPath}
                    className="block w-16 h-24 rounded-lg overflow-hidden bg-[#19191d] shrink-0"
                  >
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#5a5a63] text-xs">
                        No img
                      </div>
                    )}
                  </Link>

                  <div className="flex-1 min-w-0">
                    <span
                      className={`text-xs font-medium ${
                        item.isManga ? 'text-[#a78bfa]' : 'text-[#8c8c96]'
                      }`}
                    >
                      {item.isManga ? 'Manga' : 'Anime'}
                    </span>
                    <Link
                      to={targetPath}
                      className={`block text-base sm:text-lg font-medium text-[#f4f4f5] transition-colors mt-0.5 line-clamp-1 ${
                        item.isManga
                          ? 'hover:text-[#a78bfa]'
                          : 'hover:text-[#ff6b6b]'
                      }`}
                    >
                      {item.title}
                    </Link>
                    {item.note && (
                      <p className="text-sm text-[#b4b4bc] mt-1.5 leading-relaxed">
                        {item.note}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-5 gap-y-8">
            {items.map((item, idx) => {
              const targetPath = item.isManga
                ? `/manga/${item.malId}`
                : `/anime/${item.malId}`;
              return (
                <div
                  key={`${item.isManga ? 'm' : 'a'}-${item.malId}-${idx}`}
                  className="group min-w-0"
                >
                  <Link
                    to={targetPath}
                    className="relative block aspect-[2/3] rounded-lg bg-[#19191d] overflow-hidden mb-2.5"
                  >
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#5a5a63] text-xs">
                        No image
                      </div>
                    )}
                    <span
                      className={`absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-[#0d0d0f]/80 text-[11px] font-medium ${
                        item.isManga ? 'text-[#a78bfa]' : 'text-[#d4d4d9]'
                      }`}
                    >
                      {item.isManga ? 'Manga' : 'Anime'}
                    </span>
                  </Link>

                  <Link
                    to={targetPath}
                    className={`block text-sm font-medium text-[#f4f4f5] transition-colors line-clamp-2 ${
                      item.isManga
                        ? 'group-hover:text-[#a78bfa]'
                        : 'group-hover:text-[#ff6b6b]'
                    }`}
                  >
                    {item.title}
                  </Link>
                  {item.note && (
                    <p className="text-xs text-[#8c8c96] line-clamp-2 mt-1">{item.note}</p>
                  )}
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
