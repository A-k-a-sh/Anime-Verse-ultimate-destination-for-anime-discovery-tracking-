import { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import pulseService from '../services/pulseService';
import TipTapStudio from '../components/pulse/studio/TipTapStudio';
import MediaTagSelector from '../components/pulse/MediaTagSelector';
import {
  ArrowLeftIcon,
  PhotoIcon,
  XMarkIcon,
  DocumentCheckIcon,
  ExclamationTriangleIcon,
  ChatBubbleLeftRightIcon,
  ArrowPathIcon,
} from '@heroicons/react/24/outline';

const POPULAR_TAGS = [
  'theory',
  'review',
  'analysis',
  'lore',
  'discussion',
  'shonen',
  'character-study',
  'ending-explained',
];

const PulseStudio = () => {
  const { id } = useParams();
  const isEditMode = Boolean(id);
  const navigate = useNavigate();
  const location = useLocation();

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [coverImage, setCoverImage] = useState({ url: null, publicId: null });
  const [tags, setTags] = useState([]);
  const [tagInput, setTagInput] = useState('');
  const [relatedMedia, setRelatedMedia] = useState([]);
  const [hasSpoilers, setHasSpoilers] = useState(false);
  const [commentsEnabled, setCommentsEnabled] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [isUploadingInline, setIsUploadingInline] = useState(false);
  const [isLoadingPulse, setIsLoadingPulse] = useState(isEditMode);
  const [autoSaveStatus, setAutoSaveStatus] = useState('All changes saved');
  const [errorMsg, setErrorMsg] = useState('');
  const [showDraftRestoredNotice, setShowDraftRestoredNotice] = useState(false);

  const coverInputRef = useRef(null);
  const lastSavedRef = useRef(null);
  const sessionUploadedAssetsRef = useRef(new Set());

  const draftKey = `animeverse_pulse_draft_${id || 'new'}`;

  useEffect(() => {
    let isMounted = true;

    const loadInitialData = async () => {
      if (isEditMode) {
        try {
          setIsLoadingPulse(true);
          const res = await pulseService.getPulseById(id);
          const p = res?.data;
          if (p && isMounted) {
            setTitle(p.title || '');
            setContent(p.content || '');
            setExcerpt(p.excerpt || '');
            setCoverImage(p.coverImage || { url: null, publicId: null });
            setTags(p.tags || []);
            setRelatedMedia(p.relatedMedia || []);
            setHasSpoilers(Boolean(p.hasSpoilers));
            setCommentsEnabled(p.commentsEnabled !== false);
          }
        } catch (err) {
          console.error('Failed to load pulse for editing:', err);
          if (isMounted) {
            setErrorMsg(
              'Failed to load pulse. It may have been deleted or you lack permission.'
            );
          }
        } finally {
          if (isMounted) setIsLoadingPulse(false);
        }
      } else {
        try {
          const savedDraft = localStorage.getItem(draftKey);
          if (savedDraft) {
            const parsed = JSON.parse(savedDraft);
            if (parsed.title || parsed.content) {
              setTitle(parsed.title || '');
              setContent(parsed.content || '');
              setExcerpt(parsed.excerpt || '');
              setCoverImage(parsed.coverImage || { url: null, publicId: null });
              setTags(parsed.tags || []);
              setRelatedMedia(parsed.relatedMedia || []);
              setHasSpoilers(Boolean(parsed.hasSpoilers));
              setCommentsEnabled(parsed.commentsEnabled !== false);
              if (Array.isArray(parsed.uploadedAssetPublicIds)) {
                parsed.uploadedAssetPublicIds.forEach((pid) =>
                  sessionUploadedAssetsRef.current.add(pid)
                );
              }
              setShowDraftRestoredNotice(true);
            }
          } else if (location.state?.prefillMedia) {
            setRelatedMedia([location.state.prefillMedia]);
          }
        } catch (err) {
          console.warn('Error reading saved draft from localStorage:', err);
        }
      }
    };

    loadInitialData();

    return () => {
      isMounted = false;
    };
  }, [id, isEditMode, draftKey, location.state]);

  useEffect(() => {
    if (isLoadingPulse) return;

    const timer = setInterval(() => {
      const payload = {
        title,
        content,
        excerpt,
        coverImage,
        tags,
        relatedMedia,
        hasSpoilers,
        commentsEnabled,
        uploadedAssetPublicIds: Array.from(sessionUploadedAssetsRef.current),
        updatedAt: new Date().toISOString(),
      };

      const payloadString = JSON.stringify(payload);
      if (payloadString !== lastSavedRef.current) {
        try {
          localStorage.setItem(draftKey, payloadString);
          lastSavedRef.current = payloadString;
          const timeStr = new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          });
          setAutoSaveStatus(`Draft saved ${timeStr}`);
        } catch (err) {
          console.warn('Draft autosave error:', err);
        }
      }
    }, 5000);

    return () => clearInterval(timer);
  }, [
    title,
    content,
    excerpt,
    coverImage,
    tags,
    relatedMedia,
    hasSpoilers,
    commentsEnabled,
    draftKey,
    isLoadingPulse,
  ]);

  const handleDiscardDraft = async () => {
    if (sessionUploadedAssetsRef.current.size > 0) {
      const assetsToClean = Array.from(sessionUploadedAssetsRef.current);
      sessionUploadedAssetsRef.current.clear();
      pulseService.cleanupDiscardedAssets(assetsToClean).catch((err) => {
        console.warn('Failed to clean up discarded draft assets:', err);
      });
    }

    localStorage.removeItem(draftKey);
    setTitle('');
    setContent('');
    setExcerpt('');
    setCoverImage({ url: null, publicId: null });
    setTags([]);
    setRelatedMedia([]);
    setHasSpoilers(false);
    setCommentsEnabled(true);
    setShowDraftRestoredNotice(false);
    setAutoSaveStatus('Draft cleared');
  };

  const wordCount = content
    ? content.replace(/<[^>]*>/g, ' ').trim().split(/\s+/).filter(Boolean).length
    : 0;
  const estimatedReadTime = Math.max(1, Math.ceil(wordCount / 200));

  const handleCoverUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploadingCover(true);
      setErrorMsg('');
      const res = await pulseService.uploadPulseImage(file);
      if (res?.url) {
        setCoverImage({ url: res.url, publicId: res.publicId || null });
        if (res.publicId) {
          sessionUploadedAssetsRef.current.add(res.publicId);
        }
      }
    } catch (err) {
      console.error('Cover upload error:', err);
      setErrorMsg(
        err.response?.data?.message ||
          'Failed to upload cover image. Please check format and size.'
      );
    } finally {
      setIsUploadingCover(false);
      e.target.value = '';
    }
  };

  const handleInlineImageUpload = async (file) => {
    try {
      setIsUploadingInline(true);
      setErrorMsg('');
      const res = await pulseService.uploadPulseImage(file);
      if (res?.publicId) {
        sessionUploadedAssetsRef.current.add(res.publicId);
      }
      return res.url;
    } catch (err) {
      console.error('Inline image upload error:', err);
      setErrorMsg('Failed to upload inline image.');
      throw err;
    } finally {
      setIsUploadingInline(false);
    }
  };

  const handleAddTag = (tagToAdd) => {
    const clean = tagToAdd
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '');
    if (clean && !tags.includes(clean) && tags.length < 8) {
      setTags([...tags, clean]);
    }
    setTagInput('');
  };

  const handleRemoveTag = (tagToRemove) => {
    setTags(tags.filter((t) => t !== tagToRemove));
  };

  const handleSubmit = async (targetStatus = 'published') => {
    setErrorMsg('');

    if (!title.trim()) {
      setErrorMsg('Please enter a title for your pulse');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (!content.trim() || content === '<p></p>') {
      setErrorMsg('Pulse content cannot be empty');
      return;
    }

    try {
      setIsSubmitting(true);

      const payload = {
        title: title.trim(),
        content,
        excerpt: excerpt.trim(),
        coverImage,
        tags,
        relatedMedia,
        hasSpoilers,
        commentsEnabled,
        status: targetStatus,
        uploadedAssetPublicIds: Array.from(sessionUploadedAssetsRef.current),
      };

      let result;
      if (isEditMode) {
        result = await pulseService.updatePulse(id, payload);
      } else {
        result = await pulseService.createPulse(payload);
      }

      sessionUploadedAssetsRef.current.clear();
      localStorage.removeItem(draftKey);

      const pulseSlug = result?.data?.slug;
      if (pulseSlug) {
        navigate(`/pulse/${pulseSlug}`);
      } else {
        navigate('/pulse');
      }
    } catch (err) {
      console.error('Error submitting Pulse:', err);
      setErrorMsg(
        err.response?.data?.message || 'Failed to publish pulse. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoadingPulse) {
    return (
      <div className="min-h-[70vh] bg-[#0d0d0f] flex flex-col items-center justify-center gap-3">
        <ArrowPathIcon className="w-6 h-6 text-[#8c8c96] animate-spin" />
        <p className="text-sm text-[#8c8c96]">Loading studio…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0d0d0f] pt-6 sm:pt-8 pb-24">
      <div className="max-w-4xl mx-auto px-4 sm:px-6">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/[0.08] mb-8">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() =>
                window.history.length > 1 ? navigate(-1) : navigate('/pulse')
              }
              className="mt-1 p-1.5 rounded-lg text-[#8c8c96] hover:text-[#f4f4f5] hover:bg-[#19191d] transition-colors cursor-pointer"
              aria-label="Go back"
            >
              <ArrowLeftIcon className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#f4f4f5]">
                {isEditMode ? 'Edit pulse' : 'Write a pulse'}
              </h1>
              <p className="text-xs text-[#8c8c96] mt-1 inline-flex items-center gap-1.5">
                <DocumentCheckIcon className="w-3.5 h-3.5 text-[#6ee7b7]" />
                <span>{autoSaveStatus}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleSubmit('draft')}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-[#141417] hover:bg-[#1f1f24] text-[#d4d4d9] hover:text-[#f4f4f5] transition-colors disabled:opacity-50 cursor-pointer"
            >
              Save draft
            </button>
            <button
              type="button"
              onClick={() => handleSubmit('published')}
              disabled={isSubmitting}
              className="px-5 py-2 rounded-lg text-sm font-medium bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <ArrowPathIcon className="w-4 h-4 animate-spin" />
                  <span>Publishing…</span>
                </>
              ) : (
                <span>{isEditMode ? 'Update' : 'Publish'}</span>
              )}
            </button>
          </div>
        </header>

        {/* Draft restored banner */}
        {showDraftRestoredNotice && (
          <div className="mb-6 px-4 py-3 rounded-lg bg-[#141417] flex items-center justify-between gap-3 text-xs sm:text-sm text-[#d4d4d9]">
            <span>Restored unsaved draft from this browser.</span>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="text-[#8c8c96] hover:text-[#ff6b6b] transition-colors cursor-pointer"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={() => setShowDraftRestoredNotice(false)}
                className="text-[#8c8c96] hover:text-[#f4f4f5] cursor-pointer"
                aria-label="Dismiss notice"
              >
                <XMarkIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Error notice */}
        {errorMsg && (
          <div className="mb-6 px-4 py-3 rounded-lg bg-[#19191d] border border-[#ff6b6b]/30 text-[#f4f4f5] text-sm flex items-center gap-2.5">
            <ExclamationTriangleIcon className="w-4 h-4 text-[#ff6b6b] shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="space-y-8">
          {/* Cover image */}
          <div>
            {coverImage.url ? (
              <div className="relative group rounded-xl overflow-hidden aspect-[16/9] max-h-72 bg-[#141417]">
                <img
                  src={coverImage.url}
                  alt="Pulse cover"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-[#0d0d0f]/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => coverInputRef.current?.click()}
                    className="px-4 py-1.5 rounded-lg text-xs font-medium bg-[#f4f4f5] text-[#0d0d0f] hover:bg-white transition-colors cursor-pointer"
                  >
                    Change cover
                  </button>
                  <button
                    type="button"
                    onClick={() => setCoverImage({ url: null, publicId: null })}
                    className="px-4 py-1.5 rounded-lg text-xs font-medium bg-[#19191d] text-[#ff6b6b] hover:bg-[#2a1d20] transition-colors cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                className="w-full border border-dashed border-white/[0.12] hover:border-white/25 rounded-xl p-8 text-center transition-colors bg-[#141417]/60 hover:bg-[#141417] cursor-pointer"
              >
                <div className="flex flex-col items-center gap-2">
                  {isUploadingCover ? (
                    <ArrowPathIcon className="w-5 h-5 animate-spin text-[#b4b4bc]" />
                  ) : (
                    <PhotoIcon className="w-5 h-5 text-[#8c8c96]" />
                  )}
                  <span className="text-sm font-medium text-[#f4f4f5]">
                    {isUploadingCover ? 'Uploading cover…' : 'Add a cover image'}
                  </span>
                  <span className="text-xs text-[#8c8c96]">
                    PNG, JPG, or WebP · 16:9 recommended · Max 10 MB
                  </span>
                </div>
              </button>
            )}
            <input
              type="file"
              ref={coverInputRef}
              onChange={handleCoverUpload}
              accept="image/*"
              className="hidden"
            />
          </div>

          {/* Title */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="pulse-title" className="text-xs text-[#8c8c96]">
                Title
              </label>
              <span
                className={`text-xs font-mono tabular-nums ${
                  title.length > 140 ? 'text-[#fbbf24]' : 'text-[#8c8c96]'
                }`}
              >
                {title.length}/150
              </span>
            </div>
            <input
              id="pulse-title"
              type="text"
              placeholder="Write a clear, specific title"
              value={title}
              maxLength={150}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full text-2xl sm:text-3xl font-semibold text-[#f4f4f5] placeholder-[#5a5a63] bg-transparent border-b border-white/[0.1] pb-3 focus:outline-none focus:border-white/30 tracking-tight transition-colors"
            />
          </div>

          {/* Excerpt */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="pulse-excerpt" className="text-xs text-[#8c8c96]">
                Excerpt (optional)
              </label>
              <span className="text-xs font-mono tabular-nums text-[#8c8c96]">
                {excerpt.length}/300
              </span>
            </div>
            <textarea
              id="pulse-excerpt"
              placeholder="Short summary for feed cards"
              value={excerpt}
              maxLength={300}
              rows={2}
              onChange={(e) => setExcerpt(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#141417] border border-white/[0.08] text-sm text-[#f4f4f5] placeholder-[#8c8c96] focus:outline-none focus:border-white/25 resize-none transition-colors"
            />
          </div>

          {/* Related media */}
          <div>
            <MediaTagSelector value={relatedMedia} onChange={setRelatedMedia} />
          </div>

          {/* Body editor */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#8c8c96]">Content</span>
              <span className="text-xs font-mono tabular-nums text-[#8c8c96]">
                {wordCount} words · {estimatedReadTime} min read
              </span>
            </div>

            <TipTapStudio
              content={content}
              onChange={setContent}
              onImageUpload={async (file) => handleInlineImageUpload(file)}
              isUploadingImage={isUploadingInline}
            />
          </div>

          {/* Tags */}
          <div className="space-y-3 pt-4 border-t border-white/[0.08]">
            <div className="flex items-center justify-between">
              <label htmlFor="pulse-tag-input" className="text-sm font-medium text-[#f4f4f5]">
                Tags
              </label>
              <span className="text-xs font-mono tabular-nums text-[#8c8c96]">
                {tags.length}/8
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#19191d] text-xs text-[#f4f4f5]"
                >
                  #{tag}
                  <button
                    type="button"
                    onClick={() => handleRemoveTag(tag)}
                    className="text-[#8c8c96] hover:text-[#ff6b6b] cursor-pointer"
                    aria-label={`Remove ${tag}`}
                  >
                    <XMarkIcon className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}

              <input
                id="pulse-tag-input"
                type="text"
                placeholder={tags.length >= 8 ? 'Max tags reached' : 'Add tag and press Enter'}
                value={tagInput}
                disabled={tags.length >= 8}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    handleAddTag(tagInput);
                  }
                }}
                className="px-3 py-1.5 bg-[#141417] border border-white/[0.08] rounded-md text-xs text-[#f4f4f5] placeholder-[#8c8c96] focus:outline-none focus:border-white/25 disabled:opacity-50"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {POPULAR_TAGS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => handleAddTag(t)}
                  disabled={tags.includes(t) || tags.length >= 8}
                  className={`text-xs px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    tags.includes(t)
                      ? 'opacity-35 text-[#8c8c96] bg-[#141417] cursor-not-allowed'
                      : 'text-[#b4b4bc] hover:text-[#f4f4f5] bg-[#141417] hover:bg-[#1f1f24]'
                  }`}
                >
                  +{t}
                </button>
              ))}
            </div>
          </div>

          {/* Options */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={() => setHasSpoilers(!hasSpoilers)}
              className={`p-4 rounded-lg text-left transition-colors flex items-start gap-3 cursor-pointer ${
                hasSpoilers
                  ? 'bg-[#1f1b17] border border-[#fbbf24]/30'
                  : 'bg-[#141417] border border-transparent hover:bg-[#19191d]'
              }`}
            >
              <ExclamationTriangleIcon
                className={`w-4 h-4 mt-0.5 shrink-0 ${
                  hasSpoilers ? 'text-[#fbbf24]' : 'text-[#8c8c96]'
                }`}
              />
              <div>
                <p className="text-sm font-medium text-[#f4f4f5]">
                  Contains spoilers
                </p>
                <p className="text-xs text-[#8c8c96] mt-0.5">
                  Show a spoiler notice on feed cards and the post header
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setCommentsEnabled(!commentsEnabled)}
              className={`p-4 rounded-lg text-left transition-colors flex items-start gap-3 cursor-pointer ${
                !commentsEnabled
                  ? 'bg-[#22191c] border border-[#ff6b6b]/30'
                  : 'bg-[#141417] border border-transparent hover:bg-[#19191d]'
              }`}
            >
              <ChatBubbleLeftRightIcon
                className={`w-4 h-4 mt-0.5 shrink-0 ${
                  !commentsEnabled ? 'text-[#ff6b6b]' : 'text-[#6ee7b7]'
                }`}
              />
              <div>
                <p className="text-sm font-medium text-[#f4f4f5]">
                  {commentsEnabled ? 'Comments enabled' : 'Comments locked'}
                </p>
                <p className="text-xs text-[#8c8c96] mt-0.5">
                  {commentsEnabled
                    ? 'Readers can post replies on this pulse'
                    : 'Only reading and voting are allowed'}
                </p>
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PulseStudio;
