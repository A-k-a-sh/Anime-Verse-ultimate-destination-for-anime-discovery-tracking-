import { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import pulseService from '../../services/pulseService';
import { ArrowPathIcon, XMarkIcon } from '@heroicons/react/24/outline';

const PulseCommentInput = ({
  pulseId,
  parentId = null,
  replyingToUsername = null,
  onCommentAdded,
  onCancel,
  autoFocus = false,
  placeholder = 'Add a comment',
}) => {
  const { user, isAuthenticated } = useAuth();
  const [content, setContent] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const textareaRef = useRef(null);

  useEffect(() => {
    if (autoFocus && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [autoFocus]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim() || isSubmitting) return;

    try {
      setIsSubmitting(true);
      setErrorMsg('');

      const res = await pulseService.createComment(pulseId, {
        content: content.trim(),
        parentId,
      });

      if (res?.success) {
        setContent('');
        onCommentAdded?.(res.data);
        onCancel?.();
      }
    } catch (err) {
      console.error('Failed to post comment:', err);
      setErrorMsg(err.response?.data?.message || 'Failed to post reply.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="px-4 py-3.5 rounded-lg bg-[#141417] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm text-[#b4b4bc]">
          Sign in to join the discussion and post a reply.
        </p>
        <Link
          to="/login"
          className="px-4 py-1.5 rounded-lg text-xs font-medium bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] transition-colors shrink-0 text-center"
        >
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      {replyingToUsername && (
        <div className="flex items-center justify-between text-xs text-[#8c8c96]">
          <span>
            Replying to <span className="text-[#f4f4f5]">@{replyingToUsername}</span>
          </span>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="text-[#8c8c96] hover:text-[#f4f4f5] cursor-pointer"
              aria-label="Cancel reply"
            >
              <XMarkIcon className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      <div className="rounded-lg bg-[#141417] border border-white/[0.08] focus-within:border-white/25 transition-colors p-3">
        <div className="flex items-start gap-3">
          <img
            src={
              user?.avatar ||
              `https://ui-avatars.com/api/?background=1f1f24&color=f4f4f5&name=${encodeURIComponent(
                user?.username || 'U'
              )}`
            }
            alt={user?.username}
            className="w-7 h-7 rounded-full object-cover shrink-0 bg-[#1f1f24] mt-0.5"
          />
          <textarea
            ref={textareaRef}
            rows={parentId ? 2 : 3}
            value={content}
            maxLength={2500}
            onChange={(e) => setContent(e.target.value)}
            placeholder={placeholder}
            className="w-full bg-transparent text-sm text-[#f4f4f5] placeholder-[#8c8c96] focus:outline-none resize-none leading-relaxed"
          />
        </div>

        {errorMsg && (
          <p className="text-xs text-[#ff6b6b] mt-2 pl-10">{errorMsg}</p>
        )}

        <div className="flex items-center justify-between pt-2.5 mt-2 border-t border-white/[0.06]">
          <span className="text-xs font-mono tabular-nums text-[#8c8c96]">
            {content.length}/2500
          </span>
          <div className="flex items-center gap-2">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="px-3 py-1.5 text-xs text-[#8c8c96] hover:text-[#f4f4f5] transition-colors cursor-pointer"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={!content.trim() || isSubmitting}
              className="px-3.5 py-1.5 rounded-md text-xs font-medium bg-[#f4f4f5] hover:bg-white disabled:opacity-40 text-[#0d0d0f] transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <ArrowPathIcon className="w-3.5 h-3.5 animate-spin" />
                  <span>Posting…</span>
                </>
              ) : (
                <span>{parentId ? 'Reply' : 'Post'}</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
};

export default PulseCommentInput;
