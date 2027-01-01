import { useState, useEffect, useCallback } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { commentService } from '../services/commentService';
import { useAuth } from '../context/AuthContext';
import { formatRelativeTime } from '../utils/helpers';
import {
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

const Avatar = ({ user }) => {
  const name = user?.username || 'User';
  if (user?.avatar) {
    return (
      <img
        src={user.avatar}
        alt={name}
        className="w-8 h-8 rounded-full object-cover bg-[#1f1f24] shrink-0"
      />
    );
  }
  return (
    <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium text-[#f4f4f5] bg-[#1f1f24] shrink-0">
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

  const accentText = isManga ? 'text-[#a78bfa]' : 'text-[#ff6b6b]';
  const accentFocus = isManga ? 'focus:border-[#a78bfa]/60' : 'focus:border-[#ff6b6b]/60';
  const accentSpinner = isManga ? 'border-t-[#a78bfa]' : 'border-t-[#ff6b6b]';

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
            return {
              ...c,
              text: updatedText,
              updatedAt: res?.data?.updatedAt || new Date().toISOString(),
            };
          }
          if (parentId && c._id === parentId) {
            return {
              ...c,
              replies: (c.replies || []).map((r) =>
                r._id === commentId
                  ? {
                      ...r,
                      text: updatedText,
                      updatedAt: res?.data?.updatedAt || new Date().toISOString(),
                    }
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
    if (
      !window.confirm(
        parentId ? 'Delete this reply?' : 'Delete this comment and all its replies?'
      )
    ) {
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
    const isOwner = Boolean(
      currentUserId && String(getAuthorId(comment)) === String(currentUserId)
    );
    const liked = getIsLiked(comment, currentUserId);
    const likeCount = getLikeCount(comment);
    const isEditing = editingId === comment._id;
    const isReply = Boolean(parentId);

    return (
      <div key={comment._id} className={isReply ? 'py-3 first:pt-0 last:pb-0' : 'py-5 first:pt-0'}>
        <div className="flex items-start gap-3">
          <Avatar user={comment.userId} />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-medium text-[#f4f4f5] text-sm truncate">
                  {comment.userId?.username || 'Anonymous'}
                </span>
                <span className="text-xs text-[#8c8c96] tabular-nums">
                  {comment.createdAt ? formatRelativeTime(comment.createdAt) : ''}
                </span>
                {comment.updatedAt && comment.updatedAt !== comment.createdAt && (
                  <span className="text-xs text-[#8c8c96]">(edited)</span>
                )}
              </div>

              {isOwner && !isEditing && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleStartEdit(comment)}
                    className="p-1 rounded-md text-[#8c8c96] hover:text-[#f4f4f5] hover:bg-[#19191d] transition-colors cursor-pointer"
                    aria-label="Edit comment"
                    title="Edit"
                  >
                    <PencilSquareIcon className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(comment._id, parentId)}
                    disabled={busyId === comment._id}
                    className="p-1 rounded-md text-[#8c8c96] hover:text-[#ff6b6b] hover:bg-[#19191d] transition-colors cursor-pointer disabled:opacity-50"
                    aria-label="Delete comment"
                    title="Delete"
                  >
                    <TrashIcon className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {isEditing ? (
              <form
                onSubmit={(e) => handleSaveEdit(e, comment._id, parentId)}
                className="space-y-2 mt-2"
              >
                <textarea
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  maxLength={MAX_COMMENT_LENGTH}
                  rows={3}
                  className={`w-full bg-[#141417] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-[#f4f4f5] placeholder-[#8c8c96] focus:outline-none transition-colors resize-y ${accentFocus}`}
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono tabular-nums text-[#8c8c96]">
                    {editText.length}/{MAX_COMMENT_LENGTH}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null);
                        setEditText('');
                      }}
                      className="px-3 py-1.5 rounded-md text-[#8c8c96] hover:text-[#f4f4f5] text-xs font-medium transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingEdit || !editText.trim()}
                      className="px-3.5 py-1.5 rounded-md bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {savingEdit ? 'Saving…' : 'Save'}
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <p className="text-[#d4d4d9] text-sm leading-relaxed whitespace-pre-line break-words">
                {comment.text}
              </p>
            )}

            {!isEditing && (
              <div className="flex items-center gap-4 mt-2.5">
                <button
                  type="button"
                  onClick={() => handleToggleLike(comment._id, parentId)}
                  disabled={!isAuthenticated || busyId === comment._id}
                  title={isAuthenticated ? (liked ? 'Unlike' : 'Like') : 'Sign in to like'}
                  className={`inline-flex items-center gap-1.5 text-xs font-mono tabular-nums transition-colors ${
                    liked ? accentText : 'text-[#8c8c96] hover:text-[#f4f4f5]'
                  } ${isAuthenticated ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'}`}
                >
                  {liked ? (
                    <HeartSolidIcon className="w-3.5 h-3.5" />
                  ) : (
                    <HeartIcon className="w-3.5 h-3.5" />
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
                    className="inline-flex items-center gap-1.5 text-xs text-[#8c8c96] hover:text-[#f4f4f5] transition-colors cursor-pointer"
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
                className="mt-4 space-y-2"
              >
                <textarea
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  maxLength={MAX_COMMENT_LENGTH}
                  rows={2}
                  placeholder={`Reply to ${comment.userId?.username || 'this comment'}`}
                  className={`w-full bg-[#141417] border border-white/[0.1] rounded-lg px-3.5 py-2.5 text-sm text-[#f4f4f5] placeholder-[#8c8c96] focus:outline-none transition-colors resize-y ${accentFocus}`}
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono tabular-nums text-[#8c8c96]">
                    {replyText.length}/{MAX_COMMENT_LENGTH}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setReplyingTo(null);
                        setReplyText('');
                      }}
                      className="px-3 py-1.5 rounded-md text-[#8c8c96] hover:text-[#f4f4f5] text-xs font-medium transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submittingReply || !replyText.trim()}
                      className="px-3.5 py-1.5 rounded-md bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {submittingReply ? 'Posting…' : 'Reply'}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* Replies */}
            {!isReply && Array.isArray(comment.replies) && comment.replies.length > 0 && (
              <div className="mt-4 pl-4 border-l border-white/[0.08]">
                {comment.replies.map((reply) => renderCommentItem(reply, comment._id))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <section>
      {/* Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-3 mb-6">
        <div className="flex items-baseline gap-2.5">
          <h2 className="text-xl font-medium text-[#f4f4f5]">
            {!isManga && episode ? `Episode ${episode} comments` : 'Comments'}
          </h2>
          {totalResults > 0 && (
            <span className="text-xs font-mono tabular-nums text-[#8c8c96]">
              {totalResults}
            </span>
          )}
        </div>

        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          aria-label="Sort comments"
          className={`bg-[#141417] border border-white/[0.08] text-[#d4d4d9] rounded-lg px-3 py-1.5 text-xs focus:outline-none transition-colors cursor-pointer ${accentFocus}`}
        >
          <option value="recent" className="bg-[#141417]">Newest first</option>
          <option value="oldest" className="bg-[#141417]">Oldest first</option>
          <option value="liked" className="bg-[#141417]">Most liked</option>
        </select>
      </div>

      {error && (
        <div className="mb-4 px-4 py-2.5 rounded-lg bg-[#19191d] border border-[#ff6b6b]/30 text-[#f4f4f5] text-xs">
          {error}
        </div>
      )}

      {/* Composer */}
      {isAuthenticated ? (
        <form onSubmit={handleCreateComment} className="mb-8 space-y-2.5">
          <textarea
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            maxLength={MAX_COMMENT_LENGTH}
            rows={3}
            placeholder={`Share your thoughts on this ${isManga ? 'manga' : 'episode'}`}
            className={`w-full bg-[#141417] border border-white/[0.08] rounded-lg px-4 py-3 text-sm text-[#f4f4f5] placeholder-[#8c8c96] focus:outline-none transition-colors resize-y ${accentFocus}`}
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-mono tabular-nums text-[#8c8c96]">
              {newComment.length}/{MAX_COMMENT_LENGTH}
            </span>
            <button
              type="submit"
              disabled={submitting || !newComment.trim()}
              className="px-4 py-2 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] text-sm font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {submitting ? 'Posting…' : 'Post comment'}
            </button>
          </div>
        </form>
      ) : (
        <div className="mb-8 px-4 py-3.5 rounded-lg bg-[#141417] flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[#b4b4bc]">
            Sign in to post comments, reply, and like.
          </p>
          <Link
            to="/login"
            state={{ from: location.pathname }}
            className="px-4 py-1.5 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] text-xs font-medium transition-colors"
          >
            Sign in
          </Link>
        </div>
      )}

      {/* List */}
      {loading ? (
        <div className="flex items-center justify-center py-10">
          <div
            className={`animate-spin rounded-full h-6 w-6 border-2 border-white/10 ${accentSpinner}`}
          />
        </div>
      ) : comments.length === 0 ? (
        <p className="text-[#8c8c96] text-sm py-8">
          No comments yet. Be the first to share your thoughts.
        </p>
      ) : (
        <div className="divide-y divide-white/[0.06]">
          {comments.map((comment) => renderCommentItem(comment))}

          {hasNextPage && (
            <div className="pt-6 text-center">
              <button
                type="button"
                onClick={() => fetchComments(page + 1, true)}
                disabled={loadingMore}
                className="px-5 py-2 rounded-lg bg-[#141417] hover:bg-[#1f1f24] text-[#d4d4d9] hover:text-[#f4f4f5] text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                {loadingMore ? 'Loading…' : 'Load more comments'}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default CommentsSection;
