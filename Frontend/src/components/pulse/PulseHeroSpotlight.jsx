import { useState } from 'react';
import { Link } from 'react-router-dom';
import PulseVoting from './PulseVoting';
import { ArrowRightIcon } from '@heroicons/react/24/outline';

const PulseHeroSpotlight = ({ pulse }) => {
  const [imgFailed, setImgFailed] = useState(false);
  if (!pulse) return null;

  const coverUrl = !imgFailed ? pulse.coverImage?.url : null;
  const primaryMedia = pulse.relatedMedia?.[0];

  return (
    <article className="relative rounded-xl overflow-hidden bg-[#141417] group mb-12">
      {coverUrl && (
        <div className="absolute inset-0 z-0">
          <img
            src={coverUrl}
            alt={pulse.title}
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(to top, rgba(13,13,15,0.96) 0%, rgba(13,13,15,0.78) 38%, rgba(13,13,15,0.35) 70%, rgba(13,13,15,0.2) 100%)',
            }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(to right, rgba(13,13,15,0.88) 0%, rgba(13,13,15,0.5) 50%, transparent 85%)',
            }}
          />
        </div>
      )}

      <div className="relative z-10 p-6 sm:p-10 flex flex-col justify-end min-h-[340px] sm:min-h-[400px]">
        {/* Quiet meta line */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#d4d4d9] mb-3">
          <span className="text-[#ff6b6b] font-medium">Featured pulse</span>
          {pulse.hasSpoilers && (
            <>
              <span className="text-[#8c8c96]">·</span>
              <span className="text-[#ff6b6b]">Contains spoilers</span>
            </>
          )}
          {primaryMedia?.title && (
            <>
              <span className="text-[#8c8c96]">·</span>
              <span className="truncate max-w-[260px]">{primaryMedia.title}</span>
            </>
          )}
        </div>

        <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-[#f4f4f5] leading-tight mb-3 max-w-2xl">
          <Link
            to={`/pulse/${pulse.slug}`}
            className="hover:text-white transition-colors"
          >
            {pulse.title}
          </Link>
        </h2>

        <p className="text-sm sm:text-base text-[#d4d4d9] line-clamp-2 max-w-2xl leading-relaxed mb-7">
          {pulse.excerpt ||
            'Read this community breakdown, theory, and lore analysis.'}
        </p>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src={
                pulse.author?.avatar ||
                `https://ui-avatars.com/api/?background=1f1f24&color=f4f4f5&name=${encodeURIComponent(
                  pulse.author?.username || 'O'
                )}`
              }
              alt={pulse.author?.username}
              className="w-8 h-8 rounded-full object-cover bg-[#1f1f24]"
            />
            <div className="text-xs text-[#d4d4d9] tabular-nums">
              <span className="font-medium text-[#f4f4f5]">
                @{pulse.author?.username || 'otaku'}
              </span>
              <span className="text-[#8c8c96] mx-1.5">·</span>
              <span className="text-[#b4b4bc]">
                {pulse.readingTimeMinutes || 4} min read
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <PulseVoting
              pulseId={pulse._id}
              initialScore={pulse.pulseScore || 0}
              initialUserVote={pulse.userVote}
              direction="horizontal"
              size="md"
            />

            <Link
              to={`/pulse/${pulse.slug}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] text-sm font-medium transition-colors"
            >
              <span>Read</span>
              <ArrowRightIcon className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
};

export default PulseHeroSpotlight;
