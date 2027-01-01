import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import pulseService from '../../services/pulseService';
import PulseCard from './PulseCard';
import {
  BoltIcon,
  PlusIcon,
  SparklesIcon,
  ArrowPathIcon
} from '@heroicons/react/24/outline';

const RelatedPulsesSection = ({
  mediaId,
  mediaType = 'anime',
  mediaTitle = '',
  mediaImage = null,
  embedded = false,
}) => {
  const [pulses, setPulses] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    let isMounted = true;

    const fetchRelatedPulses = async () => {
      if (!mediaId) return;
      try {
        setIsLoading(true);
        const res = await pulseService.getAllPulses({
          mediaId,
          limit: 6,
          sort: 'top'
        });
        if (res?.success && isMounted) {
          setPulses(res.data || []);
        }
      } catch (err) {
        console.error('Failed to load related pulses:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchRelatedPulses();

    return () => {
      isMounted = false;
    };
  }, [mediaId]);

  const handleWritePulse = () => {
    navigate('/pulse/write', {
      state: {
        prefillMedia: {
          malId: Number(mediaId),
          type: mediaType,
          title: mediaTitle,
          imageUrl: mediaImage
        }
      }
    });
  };

  const wrapperClass = embedded
    ? 'space-y-5'
    : 'bg-[#141417] rounded-2xl border border-white/[0.08] p-6 space-y-5';

  const pulseGridClass =
    pulses.length === 1
      ? 'grid grid-cols-1 max-w-md'
      : pulses.length === 2
      ? 'grid grid-cols-1 md:grid-cols-2 max-w-4xl gap-5'
      : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5';

  return (
    <section className={wrapperClass}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {!embedded && (
            <div className="w-9 h-9 rounded-lg bg-[#1f1f24] flex items-center justify-center text-[#ff6b6b] shrink-0">
              <BoltIcon className="w-4 h-4" />
            </div>
          )}
          <div>
            {!embedded && (
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-display font-medium text-[#f4f4f5]">
                  Pulses &amp; theories
                </h2>
                {pulses.length > 0 && (
                  <span className="text-xs font-mono text-[#8c8c96] tabular-nums">
                    ({pulses.length})
                  </span>
                )}
              </div>
            )}
            <p className="text-xs text-[#8c8c96]">
              Fan analyses, lore breakdowns, and theories for {mediaTitle || 'this title'}
              {embedded && pulses.length > 0 ? ` · ${pulses.length}` : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleWritePulse}
          className="h-9 px-3.5 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] text-xs font-semibold transition-colors inline-flex items-center gap-1.5 w-fit shrink-0"
        >
          <PlusIcon className="w-4 h-4" />
          <span>Write a theory</span>
        </button>
      </div>

      {/* Content Area */}
      {isLoading ? (
        <div className="py-10 flex flex-col items-center justify-center gap-2 text-[#8c8c96]">
          <ArrowPathIcon className="w-5 h-5 animate-spin text-[#ff6b6b]" />
          <span className="text-xs">Loading pulses</span>
        </div>
      ) : pulses.length === 0 ? (
        <div className="py-8 px-4 rounded-xl bg-white/[0.03] text-center">
          <div className="max-w-md mx-auto flex flex-col items-center gap-1.5">
            <SparklesIcon className="w-5 h-5 text-[#8c8c96]" />
            <h3 className="text-sm font-medium text-[#f4f4f5]">No pulses yet</h3>
            <p className="text-xs text-[#8c8c96]">
              Start a theory, analysis, or breakdown for {mediaTitle}.
            </p>
            <button
              type="button"
              onClick={handleWritePulse}
              className="mt-2 text-xs font-medium text-[#ff6b6b] hover:text-[#ff8585] transition-colors"
            >
              Write the first pulse
            </button>
          </div>
        </div>
      ) : (
        <div className={pulseGridClass}>
          {pulses.map((pulse) => (
            <PulseCard key={pulse._id} pulse={pulse} />
          ))}
        </div>
      )}
    </section>
  );
};

export default RelatedPulsesSection;
