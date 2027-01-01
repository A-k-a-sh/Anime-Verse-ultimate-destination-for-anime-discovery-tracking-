import { useState, useEffect, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import DOMPurify from 'dompurify';
import { useAuth } from '../context/AuthContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import pulseService from '../services/pulseService';
import PulseVoting from '../components/pulse/PulseVoting';
import PulseCommentSection from '../components/pulse/PulseCommentSection';
import {
  ShareIcon,
  PencilSquareIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  FilmIcon,
  BookOpenIcon,
  CheckIcon,
  ArrowPathIcon,
  TrashIcon,
  LockClosedIcon,
  LockOpenIcon,
} from '@heroicons/react/24/outline';

const TRUSTED_IFRAME_HOSTS = new Set([
  'www.youtube.com',
  'youtube.com',
  'www.youtube-nocookie.com',
  'youtube-nocookie.com',
  'player.vimeo.com',
]);

const sanitizePulseContent = (html) => {
  const iframeHook = (node) => {
    if (node.tagName === 'IFRAME') {
      const src = node.getAttribute('src') || '';
      let isTrusted = false;
      try {
        const parsed = new URL(src, window.location.origin);
        isTrusted =
          (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
          TRUSTED_IFRAME_HOSTS.has(parsed.hostname.toLowerCase());
      } catch {
        isTrusted = false;
      }
      if (!isTrusted) {
        node.remove();
        return;
      }
      node.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation');
      node.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    }
  };

  DOMPurify.addHook('afterSanitizeAttributes', iframeHook);
  try {
    return DOMPurify.sanitize(html || '', {
      ADD_TAGS: ['iframe', 'span'],
      ADD_ATTR: [
        'allow',
        'allowfullscreen',
        'frameborder',
        'scrolling',
        'sandbox',
        'referrerpolicy',
        'data-spoiler',
        'target',
        'rel',
      ],
    });
  } finally {
    DOMPurify.removeHook('afterSanitizeAttributes', iframeHook);
  }
};

const PulseDetail = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [pulse, setPulse] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const contentRef = useRef(null);
  const shareTimeoutRef = useRef(null);

  useEffect(() => {
    return () => {
      if (shareTimeoutRef.current) clearTimeout(shareTimeoutRef.current);
    };
  }, []);

  useDocumentTitle(pulse?.title ? `${pulse.title} — Otaku Pulse` : 'Otaku Pulse');

  useEffect(() => {
    let isMounted = true;

    const fetchPulse = async () => {
      try {
        setIsLoading(true);
        setErrorMsg('');
        const res = await pulseService.getPulseBySlug(slug);
        if (res?.success && isMounted) {
          setPulse(res.data);
        }
      } catch (err) {
        console.error('Failed to load pulse:', err);
        if (isMounted) {
          setErrorMsg(
            err.response?.data?.message || 'Pulse not found or has been removed.'
          );
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchPulse();

    return () => {
      isMounted = false;
    };
  }, [slug]);

  useEffect(() => {
    if (!contentRef.current) return;

    const handleContentClick = (e) => {
      const spoilerEl = e.target.closest('.anime-spoiler-blur');
      if (spoilerEl) {
        spoilerEl.classList.toggle('unblurred');
      }
    };

    const container = contentRef.current;
    container.addEventListener('click', handleContentClick);

    return () => {
      container.removeEventListener('click', handleContentClick);
    };
  }, [pulse]);

  const handleShare = async () => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(window.location.href);
        setCopiedLink(true);
        if (shareTimeoutRef.current) clearTimeout(shareTimeoutRef.current);
        shareTimeoutRef.current = setTimeout(() => setCopiedLink(false), 2500);
      }
    } catch (err) {
      console.warn('Failed to copy share link:', err);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-[70vh] bg-[#0d0d0f] flex flex-col items-center justify-center gap-3">
        <ArrowPathIcon className="w-6 h-6 text-[#8c8c96] animate-spin" />
        <p className="text-sm text-[#8c8c96]">Loading pulse…</p>
      </div>
    );
  }

  if (errorMsg || !pulse) {
    return (
      <div className="min-h-[60vh] bg-[#0d0d0f] max-w-xl mx-auto px-4 py-24 text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-[#f4f4f5] mb-2">
          Pulse not found
        </h1>
        <p className="text-sm text-[#8c8c96] mb-6">
          {errorMsg || 'This community post could not be found.'}
        </p>
        <Link
          to="/pulse"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] text-sm font-medium transition-colors"
        >
          <ArrowLeftIcon className="w-4 h-4" />
          <span>Back to Otaku Pulse</span>
        </Link>
      </div>
    );
  }

  const currentUserId = user?._id || user?.id;
  const isAuthor =
    currentUserId &&
    pulse.author?._id &&
    String(currentUserId) === String(pulse.author._id);
  const isAdmin = Boolean(user?.isAdmin);
  const primaryMedia = pulse.relatedMedia?.[0];

  const handleAdminDelete = async () => {
    if (!window.confirm('Permanently remove this Pulse and all its comments?')) return;
    try {
      await pulseService.deletePulse(pulse._id);
      navigate('/pulse');
    } catch (err) {
      alert('Failed to delete pulse: ' + (err.response?.data?.message || err.message));
    }
  };

  const handleToggleComments = async () => {
    try {
      const res = await pulseService.toggleComments(pulse._id, !pulse.commentsEnabled);
      if (res?.success) {
        setPulse((prev) => ({ ...prev, commentsEnabled: res.commentsEnabled }));
      }
    } catch (err) {
      alert('Failed to toggle comments: ' + (err.response?.data?.message || err.message));
    }
  };

  const sanitizedContent = sanitizePulseContent(pulse.content);

  return (
    <div className="min-h-screen bg-[#0d0d0f] pt-6 sm:pt-8 pb-28">
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-4 mb-10">
          <Link
            to="/pulse"
            className="inline-flex items-center gap-1.5 text-sm text-[#8c8c96] hover:text-[#f4f4f5] transition-colors"
          >
            <ArrowLeftIcon className="w-4 h-4" />
            <span>Otaku Pulse</span>
          </Link>

          <div className="flex items-center gap-2">
            {isAuthor && (
              <Link
                to={`/pulse/edit/${pulse._id}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141417] hover:bg-[#1f1f24] text-xs font-medium text-[#d4d4d9] hover:text-[#f4f4f5] transition-colors"
              >
                <PencilSquareIcon className="w-3.5 h-3.5" />
                <span>Edit</span>
              </Link>
            )}

            {(isAuthor || isAdmin) && (
              <button
                type="button"
                onClick={handleToggleComments}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  pulse.commentsEnabled
                    ? 'bg-[#141417] hover:bg-[#1f1f24] text-[#d4d4d9] hover:text-[#f4f4f5]'
                    : 'bg-[#19191d] text-[#ff6b6b]'
                }`}
              >
                {pulse.commentsEnabled ? (
                  <>
                    <LockClosedIcon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Lock comments</span>
                  </>
                ) : (
                  <>
                    <LockOpenIcon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Unlock comments</span>
                  </>
                )}
              </button>
            )}

            {isAdmin && !isAuthor && (
              <button
                type="button"
                onClick={handleAdminDelete}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#19191d] hover:bg-[#2a1d20] text-[#ff6b6b] text-xs font-medium transition-colors cursor-pointer"
              >
                <TrashIcon className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            )}
          </div>
        </div>

        {/* Article Header */}
        <header className="mb-10">
          {(pulse.hasSpoilers || (pulse.tags && pulse.tags.length > 0)) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs mb-4">
              {pulse.hasSpoilers && (
                <span className="text-[#ff6b6b] font-medium">Contains spoilers</span>
              )}
              {pulse.tags?.map((tag) => (
                <Link
                  key={tag}
                  to={`/pulse?tag=${encodeURIComponent(tag)}`}
                  className="text-[#8c8c96] hover:text-[#f4f4f5] transition-colors"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          )}

          <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-semibold text-[#f4f4f5] tracking-tight leading-[1.15] mb-6">
            {pulse.title}
          </h1>

          {/* Author & metrics */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-white/[0.08]">
            <div className="flex items-center gap-3">
              <img
                src={
                  pulse.author?.avatar ||
                  `https://ui-avatars.com/api/?background=1f1f24&color=f4f4f5&name=${encodeURIComponent(
                    pulse.author?.username || 'O'
                  )}`
                }
                alt={pulse.author?.username}
                className="w-10 h-10 rounded-full object-cover bg-[#1f1f24]"
              />
              <div>
                <div className="text-sm font-medium text-[#f4f4f5]">
                  @{pulse.author?.username || 'otaku'}
                </div>
                <div className="text-xs text-[#8c8c96] tabular-nums mt-0.5">
                  {new Date(pulse.createdAt).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                  <span className="mx-1.5">·</span>
                  {pulse.readingTimeMinutes || 3} min read
                  <span className="mx-1.5">·</span>
                  {pulse.views || 0} views
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141417] hover:bg-[#1f1f24] text-xs font-medium text-[#d4d4d9] hover:text-[#f4f4f5] transition-colors cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <CheckIcon className="w-4 h-4 text-[#6ee7b7]" />
                    <span className="text-[#6ee7b7]">Copied</span>
                  </>
                ) : (
                  <>
                    <ShareIcon className="w-4 h-4" />
                    <span>Share</span>
                  </>
                )}
              </button>

              <PulseVoting
                pulseId={pulse._id}
                initialScore={pulse.pulseScore || 0}
                initialUserVote={pulse.userVote}
                direction="horizontal"
                size="md"
              />
            </div>
          </div>
        </header>

        {/* Linked media strip */}
        {primaryMedia && (
          <Link
            to={
              primaryMedia.type === 'anime'
                ? `/anime/${primaryMedia.malId}`
                : `/manga/${primaryMedia.malId}`
            }
            className="group mb-10 flex items-center justify-between gap-4 p-3 rounded-lg bg-[#141417] hover:bg-[#19191d] transition-colors"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              {primaryMedia.imageUrl ? (
                <img
                  src={primaryMedia.imageUrl}
                  alt={primaryMedia.title}
                  className="w-10 h-14 rounded object-cover shrink-0 bg-[#1f1f24]"
                />
              ) : (
                <div className="w-10 h-14 rounded bg-[#1f1f24] flex items-center justify-center shrink-0 text-[#8c8c96]">
                  {primaryMedia.type === 'anime' ? (
                    <FilmIcon className="w-5 h-5" />
                  ) : (
                    <BookOpenIcon className="w-5 h-5" />
                  )}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs text-[#8c8c96]">
                  Discussed {primaryMedia.type === 'anime' ? 'anime' : 'manga'}
                </p>
                <p className="text-sm font-medium text-[#f4f4f5] truncate group-hover:text-white">
                  {primaryMedia.title}
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#b4b4bc] group-hover:text-[#f4f4f5] shrink-0 pr-1">
              <span>{primaryMedia.type === 'anime' ? 'Open anime' : 'Open manga'}</span>
              <ArrowRightIcon className="w-3.5 h-3.5" />
            </span>
          </Link>
        )}

        {/* Cover image */}
        {pulse.coverImage?.url && (
          <div className="mb-10 rounded-xl overflow-hidden aspect-[16/9] max-h-[440px] bg-[#141417]">
            <img
              src={pulse.coverImage.url}
              alt={pulse.title}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        {/* Article body */}
        <article
          ref={contentRef}
          className="prose prose-invert prose-lg max-w-none text-[#e4e4e7] leading-relaxed mb-16"
          dangerouslySetInnerHTML={{ __html: sanitizedContent }}
        />

        {/* Author footer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-6 border-t border-white/[0.08] mb-12">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src={
                pulse.author?.avatar ||
                `https://ui-avatars.com/api/?background=1f1f24&color=f4f4f5&name=${encodeURIComponent(
                  pulse.author?.username || 'O'
                )}`
              }
              alt={pulse.author?.username}
              className="w-11 h-11 rounded-full object-cover bg-[#1f1f24] shrink-0"
            />
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#f4f4f5]">
                Written by @{pulse.author?.username}
              </p>
              <p className="text-xs text-[#8c8c96] mt-0.5">
                Community contributor on AnimeVerse
              </p>
            </div>
          </div>

          <Link
            to={`/pulse?author=${pulse.author?._id}`}
            className="text-xs font-medium text-[#b4b4bc] hover:text-[#f4f4f5] inline-flex items-center gap-1 transition-colors shrink-0"
          >
            <span>More from author</span>
            <ArrowRightIcon className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Comments */}
        <PulseCommentSection
          pulseId={pulse._id}
          commentsEnabled={pulse.commentsEnabled}
        />
      </div>
    </div>
  );
};

export default PulseDetail;
