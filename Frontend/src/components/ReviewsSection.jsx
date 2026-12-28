import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { reviewService } from '../services/reviewService';
import { useAuth } from '../context/AuthContext';
import { formatRelativeTime } from '../utils/helpers';
import {
  SparklesIcon,
  HeartIcon,
  PencilSquareIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import { HeartIcon as HeartSolidIcon, StarIcon } from '@heroicons/react/24/solid';

const MIN_REVIEW_LENGTH = 50;
const MAX_REVIEW_LENGTH = 5000;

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

const RatingPicker = ({ value, onChange }) => (
  <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Rating out of 10">
    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => {
      const active = value === score;
      return (
        <button
          key={score}
          type="button"
          onClick={() => onChange(score)}
          aria-pressed={active}
          className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg text-xs sm:text-sm font-bold border transition-all cursor-pointer ${
            active
              ? 'bg-primary border-primary text-white shadow-glow-sm scale-105'
              : 'bg-white/[0.04] border-white/[0.10] text-gray-300 hover:border-primary/50 hover:text-white'
          }`}
        >
          {score}
        </button>
      );
    })}
    <span className="ml-2 text-xs font-semibold text-yellow-400 inline-flex items-center gap-1">
      <StarIcon className="w-4 h-4" />
      {value}/10
    </span>
  </div>
);

const ReviewsSection = ({ animeId }) => {
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();
  const currentUserId = user?._id || user?.id || null;

  const [reviews, setReviews] = useState([]);
  const [sort, setSort] = useState('recent');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  const [showComposer, setShowComposer] = useState(false);
  const [rating, setRating] = useState(8);
  const [reviewText, setReviewText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editRating, setEditRating] = useState(8);
  const [editText, setEditText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [busyId, setBusyId] = useState(null);
  const [expandedIds, setExpandedIds] = useState({});

  const fetchReviews = useCallback(async () => {
    if (!animeId) return;
    try {
      setLoading(true);
      setError(null);
      const res = await reviewService.getAnimeReviews(animeId, { sort });
      setReviews(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to load reviews.');
    } finally {
      setLoading(false);
    }
  }, [animeId, sort]);

  useEffect(() => {
    if (!animeId) return;
    fetchReviews();
  }, [animeId, fetchReviews]);

  const userExistingReview = useMemo(() => {
    if (!currentUserId) return null;
    return reviews.find((r) => String(getAuthorId(r)) === String(currentUserId)) || null;
  }, [reviews, currentUserId]);

  if (!animeId) return null;

  const trimmedLength = reviewText.trim().length;
  const editTrimmedLength = editText.trim().length;

  const flashSuccess = (msg) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 3000);
  };

  const handleCreateReview = async (e) => {
    e.preventDefault();
    const trimmed = reviewText.trim();
    if (trimmed.length < MIN_REVIEW_LENGTH || trimmed.length > MAX_REVIEW_LENGTH || submitting) {
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      const res = await reviewService.createReview({
        animeId,
        rating,
        reviewText: trimmed,
      });
      if (res?.data) {
        const created = {
          ...res.data,
          likes: res.data.likes || [],
          isLikedByCurrentUser: false,
        };
        setReviews((prev) => [created, ...prev]);
      }
      setReviewText('');
      setRating(8);
      setShowComposer(false);
      flashSuccess('Your review has been published!');
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not publish your review.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartEdit = (review) => {
    setEditingId(review._id);
    setEditRating(review.rating || 8);
    setEditText(review.reviewText || '');
    setShowComposer(false);
  };

  const handleSaveEdit = async (e, reviewId) => {
    e.preventDefault();
    const trimmed = editText.trim();
    if (trimmed.length < MIN_REVIEW_LENGTH || trimmed.length > MAX_REVIEW_LENGTH || savingEdit) {
      return;
    }

    try {
      setSavingEdit(true);
      setError(null);
      const res = await reviewService.updateReview(reviewId, {
        rating: editRating,
        reviewText: trimmed,
      });
      if (res?.data) {
        setReviews((prev) =>
          prev.map((r) =>
            r._id === reviewId
              ? {
                  ...r,
                  rating: res.data.rating ?? editRating,
                  reviewText: res.data.reviewText ?? trimmed,
                  updatedAt: res.data.updatedAt || new Date().toISOString(),
                }
              : r
          )
        );
      }
      setEditingId(null);
      flashSuccess('Review updated.');
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not update your review.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (reviewId) => {
    if (!window.confirm('Delete your review permanently?')) return;

    try {
      setBusyId(reviewId);
      setError(null);
      await reviewService.deleteReview(reviewId);
      setReviews((prev) => prev.filter((r) => r._id !== reviewId));
      flashSuccess('Review deleted.');
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not delete your review.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleLike = async (reviewId) => {
    if (!isAuthenticated) return;

    try {
      setBusyId(reviewId);
      const res = await reviewService.likeReview(reviewId);
      const nextCount = res?.likesCount;
      const nowLiked = res?.message === 'Review liked';

      setReviews((prev) =>
        prev.map((r) =>
          r._id === reviewId
            ? {
                ...r,
                likesCount: typeof nextCount === 'number' ? nextCount : getLikeCount(r),
                isLikedByCurrentUser: nowLiked,
              }
            : r
        )
      );
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not update like.');
    } finally {
      setBusyId(null);
    }
  };

  const toggleExpand = (id) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section className="relative overflow-hidden bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/35 to-transparent" />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-primary/20 border border-primary/30 text-primary">
            <SparklesIcon className="w-5 h-5" />
          </div>
          <h2 className="text-xl sm:text-2xl font-display font-bold text-white">
            Community Reviews{' '}
            {reviews.length > 0 && (
              <span className="text-sm font-medium text-gray-400">({reviews.length})</span>
            )}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label="Sort reviews"
            className="bg-[#121524]/60 border border-white/[0.10] text-gray-200 rounded-xl px-3.5 py-2 text-xs font-medium focus:outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/25 transition-all"
          >
            <option value="recent">Newest First</option>
            <option value="liked">Most Helpful</option>
            <option value="rating_high">Highest Rated</option>
            <option value="rating_low">Lowest Rated</option>
          </select>

          {isAuthenticated && !userExistingReview && (
            <button
              type="button"
              onClick={() => setShowComposer((s) => !s)}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-primary to-secondary hover:shadow-glow-sm text-white text-xs font-semibold transition-all cursor-pointer"
            >
              {showComposer ? 'Close' : 'Write a Review'}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-4 px-4 py-2.5 rounded-xl bg-red-500/10 border border-red-500/25 text-red-200 text-xs font-medium">
          {error}
        </div>
      )}

      {successMsg && (
        <div className="mb-4 px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-200 text-xs font-medium">
          {successMsg}
        </div>
      )}

      {/* Guest prompt */}
      {!isAuthenticated && (
        <div className="mb-6 p-4 rounded-xl bg-white/[0.04] border border-white/[0.10] flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-gray-300">
            Sign in to rate this anime and share your own review with the community.
          </p>
          <Link
            to="/login"
            state={{ from: location.pathname }}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-primary to-secondary hover:shadow-glow-sm text-white text-xs font-semibold transition-all"
          >
            Sign In
          </Link>
        </div>
      )}

      {/* Composer */}
      {isAuthenticated && showComposer && !userExistingReview && (
        <form
          onSubmit={handleCreateReview}
          className="mb-6 p-4 sm:p-5 rounded-xl bg-white/[0.03] border border-white/[0.10] space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
              Your Rating
            </label>
            <RatingPicker value={rating} onChange={setRating} />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
              Your Review
            </label>
            <textarea
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              maxLength={MAX_REVIEW_LENGTH}
              rows={5}
              placeholder="Write what stood out to you — story, animation, characters, pacing (minimum 50 characters)..."
              className="w-full bg-[#121524]/60 border border-white/[0.10] rounded-xl px-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/25 transition-all resize-y"
            />
            <div className="flex items-center justify-between mt-1.5 text-xs">
              <span
                className={
                  trimmedLength > 0 && trimmedLength < MIN_REVIEW_LENGTH
                    ? 'text-amber-400'
                    : 'text-gray-500'
                }
              >
                {trimmedLength < MIN_REVIEW_LENGTH
                  ? `${MIN_REVIEW_LENGTH - trimmedLength} more characters required`
                  : 'Ready to publish'}
              </span>
              <span className="text-gray-500">
                {trimmedLength}/{MAX_REVIEW_LENGTH}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowComposer(false)}
              className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-gray-300 text-xs font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || trimmedLength < MIN_REVIEW_LENGTH || trimmedLength > MAX_REVIEW_LENGTH}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-primary to-secondary hover:shadow-glow-sm text-white text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? 'Publishing...' : 'Publish Review'}
            </button>
          </div>
        </form>
      )}

      {/* List */}
      {loading ? (
        <div className="flex items-center justify-center py-10">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-white/10 border-t-primary" />
        </div>
      ) : reviews.length === 0 ? (
        <div className="text-center py-10 rounded-xl bg-white/[0.02] border border-white/[0.06]">
          <p className="text-gray-400 text-sm">
            No community reviews yet. Share your perspective first!
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.map((review) => {
            const isOwner = Boolean(
              currentUserId && String(getAuthorId(review)) === String(currentUserId)
            );
            const liked = getIsLiked(review, currentUserId);
            const likeCount = getLikeCount(review);
            const isEditing = editingId === review._id;
            const body = review.reviewText || '';
            const isLong = body.length > 420;
            const isExpanded = Boolean(expandedIds[review._id]);

            return (
              <div
                key={review._id}
                className="p-4 sm:p-5 rounded-xl bg-white/[0.045] border border-white/[0.10] hover:border-white/[0.14] transition-colors"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {review.userId?.avatar ? (
                      <img
                        src={review.userId.avatar}
                        alt={review.userId?.username || 'User'}
                        className="w-10 h-10 rounded-full object-cover ring-1 ring-white/15 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-primary/35 flex items-center justify-center text-sm font-bold text-white ring-1 ring-white/15 shrink-0">
                        {(review.userId?.username || 'U').charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold text-white text-sm truncate">
                        {review.userId?.username || 'Anonymous'}
                        {isOwner && (
                          <span className="ml-2 text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary/20 text-primary border border-primary/30">
                            You
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-gray-500">
                        {review.createdAt ? formatRelativeTime(review.createdAt) : ''}
                        {review.updatedAt && review.updatedAt !== review.createdAt && (
                          <span className="ml-1.5 italic">(edited)</span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1 bg-black/50 px-2.5 py-1 rounded-full border border-yellow-400/25">
                      <StarIcon className="w-3.5 h-3.5 text-yellow-400" />
                      <span className="text-yellow-400 font-bold text-xs">{review.rating}/10</span>
                    </div>

                    {isOwner && !isEditing && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(review)}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
                          aria-label="Edit review"
                          title="Edit"
                        >
                          <PencilSquareIcon className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(review._id)}
                          disabled={busyId === review._id}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer disabled:opacity-50"
                          aria-label="Delete review"
                          title="Delete"
                        >
                          <TrashIcon className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {isEditing ? (
                  <form onSubmit={(e) => handleSaveEdit(e, review._id)} className="space-y-3 mt-2">
                    <RatingPicker value={editRating} onChange={setEditRating} />
                    <textarea
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      maxLength={MAX_REVIEW_LENGTH}
                      rows={5}
                      className="w-full bg-[#121524]/60 border border-white/[0.12] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/25 transition-all resize-y"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`text-xs ${
                          editTrimmedLength < MIN_REVIEW_LENGTH ? 'text-amber-400' : 'text-gray-500'
                        }`}
                      >
                        {editTrimmedLength}/{MAX_REVIEW_LENGTH}
                        {editTrimmedLength < MIN_REVIEW_LENGTH
                          ? ` (${MIN_REVIEW_LENGTH - editTrimmedLength} more needed)`
                          : ''}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-gray-300 text-xs font-medium transition-colors cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={
                            savingEdit ||
                            editTrimmedLength < MIN_REVIEW_LENGTH ||
                            editTrimmedLength > MAX_REVIEW_LENGTH
                          }
                          className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-primary to-secondary text-white text-xs font-semibold shadow-md transition-all cursor-pointer disabled:opacity-50"
                        >
                          {savingEdit ? 'Saving...' : 'Save Changes'}
                        </button>
                      </div>
                    </div>
                  </form>
                ) : (
                  <>
                    <p className="text-gray-200 text-sm leading-relaxed whitespace-pre-line break-words">
                      {isLong && !isExpanded ? `${body.slice(0, 420)}...` : body}
                    </p>
                    {isLong && (
                      <button
                        type="button"
                        onClick={() => toggleExpand(review._id)}
                        className="mt-2 text-xs font-semibold text-primary hover:text-primary/80 transition-colors cursor-pointer"
                      >
                        {isExpanded ? 'Show less' : 'Read full review'}
                      </button>
                    )}

                    <div className="flex items-center gap-4 mt-3.5 pt-3 border-t border-white/[0.07]">
                      <button
                        type="button"
                        onClick={() => handleToggleLike(review._id)}
                        disabled={!isAuthenticated || busyId === review._id}
                        title={isAuthenticated ? (liked ? 'Remove helpful vote' : 'Mark helpful') : 'Sign in to vote'}
                        className={`inline-flex items-center gap-1.5 text-xs font-medium transition-colors ${
                          liked ? 'text-primary' : 'text-gray-400 hover:text-white'
                        } ${isAuthenticated ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'}`}
                      >
                        {liked ? (
                          <HeartSolidIcon className="w-4 h-4" />
                        ) : (
                          <HeartIcon className="w-4 h-4" />
                        )}
                        <span>{likeCount} helpful</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

export default ReviewsSection;
