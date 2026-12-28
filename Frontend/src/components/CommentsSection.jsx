import { useState, useEffect, useCallback } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { commentService } from '../services/commentService';
import { useAuth } from '../context/AuthContext';
import { formatRelativeTime } from '../utils/helpers';
import {
  ChatBubbleLeftRightIcon,
  HeartIcon,
  PencilSquareIcon,
  TrashIcon,
  ArrowUturnLeftIcon,
} from '@heroicons/react/24/outline';
import { HeartIcon as HeartSolidIcon } from '@heroicons/react/24/solid';

const MAX_COMMENT_LENGTH = 1000;

const getAuthorId = (item) => item?.userId?._id || item?.userId?.id || item?.userId || null;

const getLikeCount = (item) => {
  if (typeof item?.likesCount === 'number') return item.likesCount;
  if (Array.isArray(item?.likes)) return item.likes.length;
  return 0;
};

const getIsLiked = (item, currentUserId) => {
  if (typeof item?.isLikedByCurrentUser === 'boolean') return item.isLikedByCurrentUser;
  if (!currentUserId || !Array.isArray(item?.likes)) return false;
  return item.likes.some((id) => String(id?._id || id) === String(currentUserId));
};

const Avatar = ({ user, isManga }) => {
  const name = user?.username || 'User';
  if (user?.avatar) {
    return (
      <img
        src={user.avatar}
        alt={name}
        className="w-9 h-9 rounded-full object-cover ring-1 ring-white/15 shrink-0"
      />
    );
  }
  return (
    <div
      className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-white ring-1 ring-white/15 shrink-0 ${
        isManga ? 'bg-purple-600/40' : 'bg-primary/35'
      }`}
    >
      {name.charAt(0).toUpperCase()}
    </div>
  );
};

const CommentsSection = ({ targetId, type = 'anime', episode = null }) => {
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();
  const isManga = type === 'manga';
  const currentUserId = user?._id || user?.id || null;

  const [comments, setComments] = useState([]);
  const [sort, setSort] = useState('recent');
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [totalResults, setTotalResults] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);

  const [newComment, setNewComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [replyingTo, setReplyingTo] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [submittingReply, setSubmittingReply] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [busyId, setBusyId] = useState(null);

  const accentText = isManga ? 'text-purple-400' : 'text-primary';
  const accentBtn = isManga
    ? 'bg-gradient-to-r from-purple-600 to-fuchsia-500 hover:shadow-purple-500/30'
    : 'bg-gradient-to-r from-primary to-secondary hover:shadow-glow-sm';
  const accentFocus = isManga
    ? 'focus:border-purple-500/60 focus:ring-purple-500/25'
    : 'focus:border-primary/60 focus:ring-primary/25';

  const fetchComments = useCallback(
    async (pageNum = 1, append = false) => {
      if (!targetId) return;
      try {
        if (append) {
          setLoadingMore(true);
        } else {
          setLoading(true);
        }
        setError(null);

        const fetcher = isManga
          ? commentService.getMangaComments
          : commentService.getAnimeComments;
        const params = { sort, page: pageNum, limit: 15 };
        if (!isManga && episode) {
          params.episode = episode;
        }
        const res = await fetcher(targetId, params);
        const list = Array.isArray(res?.data) ? res.data : [];

        setComments((prev) => (append ? [...prev, ...list] : list));
        setPage(res?.pagination?.currentPage || pageNum);
        setHasNextPage(Boolean(res?.pagination?.hasNextPage));
        setTotalResults(res?.pagination?.totalResults ?? list.length);
      } catch (err) {
        setError(err?.response?.data?.message || 'Failed to load comments.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [targetId, isManga, sort, episode]
  );

  useEffect(() => {
    if (!targetId) return;
    fetchComments(1, false);
  }, [targetId, fetchComments]);

  if (!targetId) return null;

  const handleCreateComment = async (e) => {
    e.preventDefault();
    const trimmed = newComment.trim();
    if (!trimmed || trimmed.length > MAX_COMMENT_LENGTH || submitting) return;

    try {
      setSubmitting(true);
      setError(null);
      const payload = isManga
        ? { mangaId: targetId, text: trimmed }
        : { animeId: targetId, text: trimmed, ...(episode ? { episode } : {}) };
      const res = await commentService.createComment(payload);
      if (res?.data) {
        const created = {
          ...res.data,
          replies: [],
          likes: res.data.likes || [],
          likesCount: 0,
          isLikedByCurrentUser: false,
        };
        setComments((prev) => (sort === 'oldest' ? [...prev, created] : [created, ...prev]));
        setTotalResults((n) => n + 1);
      }
      setNewComment('');
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not post your comment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateReply = async (e, parentId) => {
    e.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || trimmed.length > MAX_COMMENT_LENGTH || submittingReply) return;

    try {
      setSubmittingReply(true);
      setError(null);
      const payload = isManga
        ? { mangaId: targetId, text: trimmed, parentId }
        : { animeId: targetId, text: trimmed, parentId, ...(episode ? { episode } : {}) };
      const res = await commentService.createComment(payload);
      if (res?.data) {
        const createdReply = {
          ...res.data,
          likes: res.data.likes || [],
          likesCount: 0,
          isLikedByCurrentUser: false,
        };
        setComments((prev) =>
          prev.map((c) =>
            c._id === parentId
              ? { ...c, replies: [...(c.replies || []), createdReply] }
              : c
          )
        );
      }
      setReplyingTo(null);
      setReplyText('');
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not post your reply.');
    } finally {
      setSubmittingReply(false);
    }
  };

  const handleStartEdit = (comment) => {
    setEditingId(comment._id);
    setEditText(comment.text || '');
    setReplyingTo(null);
  };

  const handleSaveEdit = async (e, commentId, parentId = null) => {
    e.preventDefault();
    const trimmed = editText.trim();
    if (!trimmed || trimmed.length > MAX_COMMENT_LENGTH || savingEdit) return;

    try {
      setSavingEdit(true);
      setError(null);
      const res = await commentService.updateComment(commentId, { text: trimmed });
      const updatedText = res?.data?.text ?? trimmed;

      setComments((prev) =>
        prev.map((c) => {
          if (!parentId && c._id === commentId) {
            return { ...c, text: updatedText, updatedAt: res?.data?.updatedAt || new Date().toISOString() };
          }
          if (parentId && c._id === parentId) {
            return {
              ...c,
              replies: (c.replies || []).map((r) =>
                r._id === commentId
                  ? { ...r, text: updatedText, updatedAt: res?.data?.updatedAt || new Date().toISOString() }
                  : r
              ),
            };
          }
          return c;
        })
      );
      setEditingId(null);
      setEditText('');
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not update comment.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (commentId, parentId = null) => {
    if (!window.confirm(parentId ? 'Delete this reply?' : 'Delete this comment and all its replies?')) {
      return;
    }

    try {
      setBusyId(commentId);
      setError(null);
      await commentService.deleteComment(commentId);

      if (parentId) {
        setComments((prev) =>
          prev.map((c) =>
            c._id === parentId
              ? { ...c, replies: (c.replies || []).filter((r) => r._id !== commentId) }
              : c
          )
        );
      } else {
        setComments((prev) => prev.filter((c) => c._id !== commentId));
        setTotalResults((n) => Math.max(0, n - 1));
      }
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not delete comment.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleLike = async (commentId, parentId = null) => {
    if (!isAuthenticated) return;

    try {
      setBusyId(commentId);
      const res = await commentService.likeComment(commentId);
      const nextCount = res?.likesCount;
      const nowLiked = res?.message === 'Comment liked';

      const applyLike = (item) => {
        if (item._id !== commentId) return item;
        return {
          ...item,
          likesCount: typeof nextCount === 'number' ? nextCount : getLikeCount(item),
          isLikedByCurrentUser: nowLiked,
        };
      };

      setComments((prev) =>
        prev.map((c) => {
          if (!parentId) return applyLike(c);
          if (c._id === parentId) {
            return { ...c, replies: (c.replies || []).map(applyLike) };
          }
          return c;
        })
      );
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not update like.');
    } finally {
      setBusyId(null);
    }
  };

  const renderCommentItem = (comment, parentId = null) => {
    const isOwner = Boolean(currentUserId && String(getAuthorId(comment)) === String(currentUserId));
    const liked = getIsLiked(comment, currentUserId);
    const likeCount = getLikeCount(comment);
    const isEditing = editingId === comment._id;
    const isReply = Boolean(parentId);

    return (
      <div
        key={comment._id}
        className={`rounded-xl border transition-colors ${
          isReply
            ? 'bg-white/[0.03] border-white/[0.08] p-3.5'
            : 'bg-white/[0.045] border-white/[0.10] hover:border-white/[0.14] p-4'
        }`}
      >
        <div className="flex items-start gap-3">
          <Avatar user={comment.userId} isManga={isManga} />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-semibold text-white text-sm truncate">
                  {comment.userId?.username || 'Anonymous'}
                </span>
                <span className="text-xs text-gray-500">
                  {comment.createdAt ? formatRelativeTime(comment.createdAt) : ''}
                </span>
                {comment.updatedAt && comment.updatedAt !== comment.createdAt && (
                  <span className="text-[11px] text-gray-500 italic">(edited)</span>
                )}
              </div>

              {isOwner && !isEditing && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleStartEdit(comment)}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
                    aria-label="Edit comment"
                    title="Edit"
                  >
                    <PencilSquareIcon className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(comment._id, parentId)}
                    disabled={busyId === comment._id}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer disabled:opacity-50"
                    aria-label="Delete comment"
                    title="Delete"
                  >
                    <TrashIcon className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            {isEditing ? (
              <form onSubmit={(e) => handleSaveEdit(e, comment._id, parentId)} className="space-y-2 mt-2">
                <textarea
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  maxLength={MAX_COMMENT_LENGTH}
                  rows={3}
                  className={`w-full bg-[#121524]/60 border border-white/[0.12] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 transition-all resize-y ${accentFocus}`}
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-gray-500">
                    {editText.length}/{MAX_COMMENT_LENGTH}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null);
                        setEditText('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-gray-300 text-xs font-medium transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingEdit || !editText.trim()}
                      className={`px-3.5 py-1.5 rounded-lg text-white text-xs font-semibold shadow-md transition-all cursor-pointer disabled:opacity-50 ${accentBtn}`}
                    >
                      {savingEdit ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <p className="text-gray-200 text-sm leading-relaxed whitespace-pre-line break-words">
                {comment.text}
              </p>
            )}

            {!isEditing && (
              <div className="flex items-center gap-4 mt-3">
                <button
                  type="button"
                  onClick={() => handleToggleLike(comment._id, parentId)}
                  disabled={!isAuthenticated || busyId === comment._id}
                  title={isAuthenticated ? (liked ? 'Unlike' : 'Like') : 'Sign in to like'}
                  className={`inline-flex items-center gap-1.5 text-xs font-medium transition-colors ${
                    liked
                      ? accentText
                      : 'text-gray-400 hover:text-white'
                  } ${isAuthenticated ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'}`}
                >
                  {liked ? (
                    <HeartSolidIcon className="w-4 h-4" />
                  ) : (
                    <HeartIcon className="w-4 h-4" />
                  )}
                  <span>{likeCount}</span>
                </button>

                {!isReply && isAuthenticated && (
                  <button
                    type="button"
                    onClick={() => {
                      setReplyingTo(replyingTo === comment._id ? null : comment._id);
                      setReplyText('');
                      setEditingId(null);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-400 hover:text-white transition-colors cursor-pointer"
                  >
                    <ArrowUturnLeftIcon className="w-3.5 h-3.5" />
                    <span>Reply</span>
                  </button>
                )}
              </div>
            )}

            {/* Inline Reply Composer */}
            {!isReply && replyingTo === comment._id && (
              <form
                onSubmit={(e) => handleCreateReply(e, comment._id)}
                className="mt-3 pt-3 border-t border-white/[0.08] space-y-2"
              >
                <textarea
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  maxLength={MAX_COMMENT_LENGTH}
                  rows={2}
                  placeholder={`Reply to ${comment.userId?.username || 'this comment'}...`}
                  className={`w-full bg-[#121524]/60 border border-white/[0.12] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 transition-all resize-y ${accentFocus}`}
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-gray-500">
                    {replyText.length}/{MAX_COMMENT_LENGTH}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setReplyingTo(null);
                        setReplyText('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-gray-300 text-xs font-medium transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submittingReply || !replyText.trim()}
                      className={`px-3.5 py-1.5 rounded-lg text-white text-xs font-semibold shadow-md transition-all cursor-pointer disabled:opacity-50 ${accentBtn}`}
                    >
                      {submittingReply ? 'Replying...' : 'Post Reply'}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* Single-level Replies */}
            {!isReply && Array.isArray(comment.replies) && comment.replies.length > 0 && (
              <div className="mt-3 pl-3 border-l border-white/[0.10] space-y-2.5">
                {comment.replies.map((reply) => renderCommentItem(reply, comment._id))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <section className="relative overflow-hidden bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6">
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent ${
          isManga ? 'via-purple-500/35' : 'via-primary/35'
        } to-transparent`}
      />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div
            className={`p-2 rounded-xl border ${
              isManga
                ? 'bg-purple-500/20 border-purple-500/30 text-purple-300'
                : 'bg-primary/20 border-primary/30 text-primary'
            }`}
          >
            <ChatBubbleLeftRightIcon className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-display font-bold text-white">
              {!isManga && episode ? `Episode ${episode} Comments` : 'Comments'}{' '}
              {totalResults > 0 && (
                <span className="text-sm font-medium text-gray-400">({totalResults})</span>
              )}
            </h2>
          </div>
        </div>

        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          aria-label="Sort comments"
          className={`bg-[#121524]/60 border border-white/[0.10] text-gray-200 rounded-xl px-3.5 py-2 text-xs font-medium focus:outline-none focus:ring-2 transition-all ${accentFocus}`}
        >
          <option value="recent">Newest First</option>
          <option value="oldest">Oldest First</option>
          <option value="liked">Most Liked</option>
        </select>
      </div>

      {error && (
        <div className="mb-4 px-4 py-2.5 rounded-xl bg-red-500/10 border border-red-500/25 text-red-200 text-xs font-medium">
          {error}
        </div>
      )}

      {/* Composer or Guest Prompt */}
      {isAuthenticated ? (
        <form onSubmit={handleCreateComment} className="mb-6 space-y-2.5">
          <textarea
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            maxLength={MAX_COMMENT_LENGTH}
            rows={3}
            placeholder={`Share your thoughts on this ${isManga ? 'manga' : 'anime'}...`}
            className={`w-full bg-[#121524]/60 border border-white/[0.10] rounded-xl px-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 transition-all resize-y ${accentFocus}`}
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-gray-500">
              {newComment.length}/{MAX_COMMENT_LENGTH}
            </span>
            <button
              type="submit"
              disabled={submitting || !newComment.trim()}
              className={`px-5 py-2 rounded-xl text-white text-sm font-semibold shadow-lg transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${accentBtn}`}
            >
              {submitting ? 'Posting...' : 'Post Comment'}
            </button>
          </div>
        </form>
      ) : (
        <div className="mb-6 p-4 rounded-xl bg-white/[0.04] border border-white/[0.10] flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-gray-300">
            Join the conversation — sign in to post comments, reply, and like.
          </p>
          <Link
            to="/login"
            state={{ from: location.pathname }}
            className={`px-4 py-2 rounded-xl text-white text-xs font-semibold shadow-md transition-all ${accentBtn}`}
          >
            Sign In
          </Link>
        </div>
      )}

      {/* List */}
      {loading ? (
        <div className="flex items-center justify-center py-10">
          <div
            className={`animate-spin rounded-full h-8 w-8 border-2 border-white/10 ${
              isManga ? 'border-t-purple-400' : 'border-t-primary'
            }`}
          />
        </div>
      ) : comments.length === 0 ? (
        <div className="text-center py-10 rounded-xl bg-white/[0.02] border border-white/[0.06]">
          <p className="text-gray-400 text-sm">No comments yet. Be the first to share your thoughts!</p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {comments.map((comment) => renderCommentItem(comment))}

          {hasNextPage && (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                onClick={() => fetchComments(page + 1, true)}
                disabled={loadingMore}
                className="px-5 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.12] text-gray-200 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {loadingMore ? 'Loading...' : 'Load More Comments'}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default CommentsSection;
