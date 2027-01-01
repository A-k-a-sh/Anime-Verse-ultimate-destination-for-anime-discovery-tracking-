import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import pulseService from '../../services/pulseService';
import PulseCommentInput from './PulseCommentInput';
import {
  ChevronUpIcon,
  ChevronDownIcon,
  ChatBubbleLeftIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';

const formatTimeAgo = (dateString) => {
  if (!dateString) return '';
  const now = new Date();
  const past = new Date(dateString);
  const diffInSec = Math.floor((now - past) / 1000);

  if (diffInSec < 60) return 'just now';
  const diffInMin = Math.floor(diffInSec / 60);
  if (diffInMin < 60) return `${diffInMin}m ago`;
  const diffInHours = Math.floor(diffInMin / 60);
  if (diffInHours < 24) return `${diffInHours}h ago`;
  const diffInDays = Math.floor(diffInHours / 24);
  if (diffInDays < 30) return `${diffInDays}d ago`;
  return past.toLocaleDateString();
};

const PulseCommentItem = ({
  comment,
  pulseId,
  commentsEnabled = true,
  onCommentDeleted,
  onReplyAdded,
}) => {
  const { user, isAuthenticated } = useAuth();
  const [isReplying, setIsReplying] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [score, setScore] = useState(comment.score || 0);
  const [userVote, setUserVote] = useState(comment.userVote || null);
  const [isVoting, setIsVoting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const currentUserId = user?._id || user?.id;
  const isAuthor =
    currentUserId &&
    comment.author?._id &&
    String(currentUserId) === String(comment.author._id);

  const handleVote = async (dir) => {
    if (!isAuthenticated) {
      alert('Please log in to vote on comments.');
      return;
    }
    if (isVoting || comment.isDeleted) return;

    const prevScore = score;
    const prevVote = userVote;
    let nextScore = prevScore;
    let nextVote = prevVote;

    if (dir === 'up') {
      if (prevVote === 'up') {
        nextVote = null;
        nextScore = prevScore - 1;
      } else if (prevVote === 'down') {
        nextVote = 'up';
        nextScore = prevScore + 2;
      } else {
        nextVote = 'up';
        nextScore = prevScore + 1;
      }
    } else if (dir === 'down') {
      if (prevVote === 'down') {
        nextVote = null;
        nextScore = prevScore + 1;
      } else if (prevVote === 'up') {
        nextVote = 'down';
        nextScore = prevScore - 2;
      } else {
        nextVote = 'down';
        nextScore = prevScore - 1;
      }
    }

    setScore(nextScore);
    setUserVote(nextVote);

    try {
      setIsVoting(true);
      const res = await pulseService.voteComment(pulseId, comment._id, dir);
      if (res?.success) {
        setScore(res.score);
        setUserVote(res.userVote);
      }
    } catch (err) {
      console.error('Comment vote failed:', err);
      setScore(prevScore);
      setUserVote(prevVote);
    } finally {
      setIsVoting(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Delete this reply?')) return;

    try {
      setIsDeleting(true);
      const res = await pulseService.deleteComment(pulseId, comment._id);
      if (res?.success) {
        onCommentDeleted?.(comment._id, res.isDeleted);
      }
    } catch (err) {
      console.error('Failed to delete comment:', err);
      alert('Failed to delete comment.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleReplySuccess = (newReply) => {
    setIsReplying(false);
    onReplyAdded?.(newReply);
  };

  const repliesCount = (comment.replies || []).length;

  return (
    <div className="relative">
      <div className={comment.isDeleted ? 'opacity-60' : ''}>
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-2 min-w-0">
            {comment.isDeleted ? (
              <span className="w-6 h-6 rounded-full bg-[#19191d] shrink-0" />
            ) : (
              <img
                src={
                  comment.author?.avatar ||
                  `https://ui-avatars.com/api/?background=1f1f24&color=f4f4f5&name=${encodeURIComponent(
                    comment.author?.username || 'U'
                  )}`
                }
                alt={comment.author?.username}
                className="w-6 h-6 rounded-full object-cover shrink-0 bg-[#1f1f24]"
              />
            )}

            <span
              className={`text-xs font-medium truncate ${
                comment.isDeleted ? 'text-[#8c8c96]' : 'text-[#f4f4f5]'
              }`}
            >
              {comment.isDeleted ? '[deleted]' : `@${comment.author?.username || 'otaku'}`}
            </span>
            <span className="text-[#8c8c96] text-xs">·</span>
            <span className="text-xs text-[#8c8c96] shrink-0 tabular-nums">
              {formatTimeAgo(comment.createdAt)}
            </span>
          </div>

          {repliesCount > 0 && (
            <button
              type="button"
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="text-xs font-mono text-[#8c8c96] hover:text-[#f4f4f5] transition-colors cursor-pointer"
            >
              {isCollapsed ? `+${repliesCount}` : 'Hide'}
            </button>
          )}
        </div>

        {!isCollapsed && (
          <div className="pl-8">
            <div
              className={`text-sm leading-relaxed mb-2.5 break-words ${
                comment.isDeleted
                  ? 'text-[#8c8c96]'
                  : 'text-[#d4d4d9] whitespace-pre-wrap'
              }`}
            >
              {comment.content}
            </div>

            <div className="flex items-center gap-3">
              {!comment.isDeleted && (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleVote('up')}
                    disabled={isVoting}
                    aria-label="Upvote comment"
                    className={`p-1 rounded transition-colors cursor-pointer ${
                      userVote === 'up'
                        ? 'text-[#6ee7b7]'
                        : 'text-[#8c8c96] hover:text-[#f4f4f5]'
                    }`}
                  >
                    <ChevronUpIcon className="w-3.5 h-3.5" />
                  </button>
                  <span
                    className={`text-xs font-mono tabular-nums select-none ${
                      score > 0
                        ? 'text-[#6ee7b7]'
                        : score < 0
                        ? 'text-[#ff6b6b]'
                        : 'text-[#8c8c96]'
                    }`}
                  >
                    {score > 0 ? `+${score}` : `${score}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleVote('down')}
                    disabled={isVoting}
                    aria-label="Downvote comment"
                    className={`p-1 rounded transition-colors cursor-pointer ${
                      userVote === 'down'
                        ? 'text-[#ff6b6b]'
                        : 'text-[#8c8c96] hover:text-[#f4f4f5]'
                    }`}
                  >
                    <ChevronDownIcon className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {commentsEnabled && !comment.isDeleted && (
                <button
                  type="button"
                  onClick={() => setIsReplying(!isReplying)}
                  className="inline-flex items-center gap-1 text-xs text-[#8c8c96] hover:text-[#f4f4f5] transition-colors cursor-pointer"
                >
                  <ChatBubbleLeftIcon className="w-3.5 h-3.5" />
                  <span>Reply</span>
                </button>
              )}

              {!comment.isDeleted && isAuthor && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={isDeleting}
                  aria-label="Delete comment"
                  className="p-1 text-[#8c8c96] hover:text-[#ff6b6b] transition-colors cursor-pointer"
                >
                  <TrashIcon className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {isReplying && (
              <div className="mt-4">
                <PulseCommentInput
                  pulseId={pulseId}
                  parentId={comment._id}
                  replyingToUsername={comment.author?.username}
                  onCommentAdded={handleReplySuccess}
                  onCancel={() => setIsReplying(false)}
                  autoFocus
                />
              </div>
            )}
          </div>
        )}
      </div>

      {!isCollapsed && repliesCount > 0 && (
        <div className="ml-3 pl-5 border-l border-white/[0.08] mt-4 space-y-4">
          {comment.replies.map((childReply) => (
            <PulseCommentItem
              key={childReply._id}
              comment={childReply}
              pulseId={pulseId}
              commentsEnabled={commentsEnabled}
              onCommentDeleted={onCommentDeleted}
              onReplyAdded={onReplyAdded}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default PulseCommentItem;
