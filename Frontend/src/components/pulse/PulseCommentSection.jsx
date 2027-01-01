import { useState, useEffect } from 'react';
import pulseService from '../../services/pulseService';
import PulseCommentInput from './PulseCommentInput';
import PulseCommentItem from './PulseCommentItem';
import { LockClosedIcon, ArrowPathIcon } from '@heroicons/react/24/outline';

const PulseCommentSection = ({ pulseId, commentsEnabled = true }) => {
  const [comments, setComments] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchComments = async () => {
    if (!pulseId) return;
    try {
      setIsLoading(true);
      setErrorMsg('');
      const res = await pulseService.getPulseComments(pulseId);
      if (res?.success) {
        setComments(res.data || []);
        setTotalCount(res.count || 0);
      }
    } catch (err) {
      console.error('Failed to load pulse comments:', err);
      setErrorMsg('Failed to load comments.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchComments();
  }, [pulseId]);

  const insertReplyIntoTree = (tree, newReply) => {
    return tree.map((item) => {
      if (String(item._id) === String(newReply.parentId)) {
        return {
          ...item,
          replies: [...(item.replies || []), newReply],
        };
      }
      if (item.replies && item.replies.length > 0) {
        return {
          ...item,
          replies: insertReplyIntoTree(item.replies, newReply),
        };
      }
      return item;
    });
  };

  const removeOrMaskInTree = (tree, commentId, isMasked) => {
    return tree
      .map((item) => {
        if (String(item._id) === String(commentId)) {
          if (isMasked) {
            return {
              ...item,
              isDeleted: true,
              content: '[This comment was deleted by the user]',
            };
          }
          return null;
        }
        if (item.replies && item.replies.length > 0) {
          return {
            ...item,
            replies: removeOrMaskInTree(item.replies, commentId, isMasked),
          };
        }
        return item;
      })
      .filter(Boolean);
  };

  const handleCommentAdded = (newComment) => {
    if (!newComment.parentId) {
      setComments([newComment, ...comments]);
    } else {
      setComments(insertReplyIntoTree(comments, newComment));
    }
    setTotalCount((prev) => prev + 1);
  };

  const handleCommentDeleted = (commentId, isMasked) => {
    setComments(removeOrMaskInTree(comments, commentId, isMasked));
    if (!isMasked) {
      setTotalCount((prev) => Math.max(0, prev - 1));
    }
  };

  return (
    <section className="space-y-6 pt-8 border-t border-white/[0.08]" id="comments">
      <div className="flex items-baseline justify-between gap-4">
        <div className="flex items-baseline gap-2.5">
          <h2 className="text-lg font-medium text-[#f4f4f5]">Discussion</h2>
          <span className="text-xs font-mono tabular-nums text-[#8c8c96]">
            {totalCount}
          </span>
        </div>

        <button
          type="button"
          onClick={fetchComments}
          disabled={isLoading}
          className="p-1.5 rounded-lg text-[#8c8c96] hover:text-[#f4f4f5] hover:bg-[#19191d] transition-colors cursor-pointer"
          title="Refresh comments"
          aria-label="Refresh comments"
        >
          <ArrowPathIcon className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {!commentsEnabled && (
        <div className="px-4 py-3 rounded-lg bg-[#141417] text-[#b4b4bc] flex items-center gap-2.5 text-sm">
          <LockClosedIcon className="w-4 h-4 shrink-0 text-[#ff6b6b]" />
          <span>Comments are locked for this pulse. Existing replies remain visible.</span>
        </div>
      )}

      {commentsEnabled && (
        <PulseCommentInput
          pulseId={pulseId}
          onCommentAdded={handleCommentAdded}
          placeholder="Add a comment or counter-theory"
        />
      )}

      {errorMsg && (
        <p className="text-sm text-[#ff6b6b] py-2">{errorMsg}</p>
      )}

      {isLoading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-[#8c8c96]">
          <ArrowPathIcon className="w-5 h-5 animate-spin" />
          <span className="text-sm">Loading comments…</span>
        </div>
      ) : comments.length === 0 ? (
        <p className="py-10 text-sm text-[#8c8c96] text-center">
          No comments yet. Start the discussion.
        </p>
      ) : (
        <div className="divide-y divide-white/[0.06]">
          {comments.map((rootComment) => (
            <div key={rootComment._id} className="py-4 first:pt-0">
              <PulseCommentItem
                comment={rootComment}
                pulseId={pulseId}
                commentsEnabled={commentsEnabled}
                onCommentDeleted={handleCommentDeleted}
                onReplyAdded={handleCommentAdded}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

export default PulseCommentSection;
