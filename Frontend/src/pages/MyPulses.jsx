import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import pulseService from '../services/pulseService';
import {
  PlusIcon,
  PencilSquareIcon,
  TrashIcon,
  EyeIcon,
  ArrowPathIcon,
  ArrowLeftIcon,
  LockClosedIcon,
  LockOpenIcon,
  BoltIcon,
} from '@heroicons/react/24/outline';

const VALID_TABS = ['all', 'published', 'draft'];
const DEFAULT_TAB = 'all';

const MyPulses = () => {
  const { user, loading: authLoading } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const tabParam = searchParams.get('tab');
  const activeTab = VALID_TABS.includes(tabParam) ? tabParam : DEFAULT_TAB;

  const setActiveTab = (tab) => {
    const nextTab = VALID_TABS.includes(tab) ? tab : DEFAULT_TAB;
    const nextParams = new URLSearchParams(searchParams);
    if (nextTab === DEFAULT_TAB) {
      nextParams.delete('tab');
    } else {
      nextParams.set('tab', nextTab);
    }
    setSearchParams(nextParams, { replace: true });
  };

  const [pulses, setPulses] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const userId = user?._id || user?.id;

  useEffect(() => {
    let isMounted = true;
    const loadMyPulses = async () => {
      if (authLoading) return;
      if (!userId) {
        if (isMounted) setIsLoading(false);
        return;
      }
      try {
        setIsLoading(true);
        setErrorMsg('');
        const res = await pulseService.getAllPulses({
          author: userId,
          status: activeTab === 'all' ? 'all' : activeTab,
          limit: 50,
        });
        if (isMounted && res?.success) {
          setPulses(res.data || []);
        }
      } catch (err) {
        if (!isMounted) return;
        console.error('Failed to load my pulses:', err);
        setErrorMsg('Failed to load your pulses.');
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    loadMyPulses();
    return () => {
      isMounted = false;
    };
  }, [userId, activeTab, authLoading]);

  const handleDelete = async (id, title) => {
    if (
      !window.confirm(
        `Delete "${title}"? This will permanently remove the post and its comments.`
      )
    ) {
      return;
    }

    try {
      const res = await pulseService.deletePulse(id);
      if (res?.success) {
        setPulses((prev) => prev.filter((p) => p._id !== id));
      }
    } catch (err) {
      console.error('Failed to delete pulse:', err);
      alert('Failed to delete pulse.');
    }
  };

  const handleToggleComments = async (id, currentEnabled) => {
    try {
      const res = await pulseService.toggleComments(id, !currentEnabled);
      if (res?.success) {
        setPulses((prev) =>
          prev.map((p) =>
            p._id === id ? { ...p, commentsEnabled: res.commentsEnabled } : p
          )
        );
      }
    } catch (err) {
      console.error('Failed to toggle comments:', err);
    }
  };

  return (
    <div className="min-h-screen bg-[#0d0d0f] pt-6 sm:pt-8 pb-24">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <Link
              to="/pulse"
              className="inline-flex items-center gap-1.5 text-xs text-[#8c8c96] hover:text-[#f4f4f5] transition-colors mb-3"
            >
              <ArrowLeftIcon className="w-3.5 h-3.5" />
              <span>Back to Otaku Pulse</span>
            </Link>
            <div className="flex items-baseline gap-3">
              <h1 className="text-3xl font-semibold tracking-tight text-[#f4f4f5]">
                My pulses
              </h1>
              <span className="text-xs font-mono tabular-nums text-[#8c8c96]">
                {pulses.length}
              </span>
            </div>
            <p className="text-sm text-[#8c8c96] mt-1">
              Manage your published theories, reviews, and drafts
            </p>
          </div>

          <Link
            to="/pulse/write"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] text-sm font-medium transition-colors w-fit shrink-0"
          >
            <PlusIcon className="w-4 h-4" />
            <span>Write a pulse</span>
          </Link>
        </header>

        {/* Underline Tabs */}
        <div className="flex items-center gap-6 border-b border-white/[0.08] mb-8">
          {VALID_TABS.map((tab) => {
            const isActive = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`relative pb-2.5 text-sm font-medium capitalize transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[#f4f4f5]'
                    : 'text-[#8c8c96] hover:text-[#d4d4d9]'
                }`}
              >
                {tab}
                {isActive && (
                  <span className="absolute inset-x-0 bottom-[-1px] h-[2px] bg-[#ff6b6b] rounded-full" />
                )}
              </button>
            );
          })}
        </div>

        {errorMsg && (
          <div className="px-4 py-3 rounded-lg bg-[#19191d] border border-[#ff6b6b]/30 text-[#f4f4f5] text-sm mb-6">
            {errorMsg}
          </div>
        )}

        {isLoading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3">
            <ArrowPathIcon className="w-6 h-6 text-[#8c8c96] animate-spin" />
            <p className="text-sm text-[#8c8c96]">Loading your pulses…</p>
          </div>
        ) : pulses.length === 0 ? (
          <div className="py-20 text-center">
            <BoltIcon className="w-7 h-7 text-[#8c8c96] mx-auto mb-3" />
            <h2 className="text-base font-medium text-[#f4f4f5] mb-1">
              No {activeTab !== 'all' ? activeTab : ''} pulses yet
            </h2>
            <p className="text-sm text-[#8c8c96] mb-6">
              Ready to share a theory or review with the community?
            </p>
            <Link
              to="/pulse/write"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] text-sm font-medium transition-colors"
            >
              <PlusIcon className="w-4 h-4" />
              <span>Write a pulse</span>
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {pulses.map((pulse) => (
              <div
                key={pulse._id}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4 min-w-0">
                  {pulse.coverImage?.url ? (
                    <img
                      src={pulse.coverImage.url}
                      alt={pulse.title}
                      className="w-16 h-11 rounded-md object-cover shrink-0 bg-[#19191d]"
                    />
                  ) : (
                    <div className="w-16 h-11 rounded-md bg-[#141417] flex items-center justify-center text-[#8c8c96] shrink-0">
                      <BoltIcon className="w-4 h-4" />
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-[#8c8c96] mb-0.5 tabular-nums">
                      <span
                        className={
                          pulse.status === 'published'
                            ? 'text-[#6ee7b7]'
                            : 'text-[#fbbf24]'
                        }
                      >
                        {pulse.status === 'published' ? 'Published' : 'Draft'}
                      </span>
                      <span>·</span>
                      <span>{new Date(pulse.createdAt).toLocaleDateString()}</span>
                    </div>

                    <h3 className="text-sm sm:text-base font-medium text-[#f4f4f5] truncate">
                      <Link
                        to={
                          pulse.status === 'published'
                            ? `/pulse/${pulse.slug}`
                            : `/pulse/edit/${pulse._id}`
                        }
                        className="hover:text-[#ff6b6b] transition-colors"
                      >
                        {pulse.title}
                      </Link>
                    </h3>

                    <div className="flex items-center gap-2.5 text-xs text-[#8c8c96] mt-0.5 tabular-nums">
                      <span className="font-mono text-[#b4b4bc]">
                        Score {pulse.pulseScore || 0}
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <EyeIcon className="w-3.5 h-3.5" />
                        {pulse.views || 0}
                      </span>
                      <span>·</span>
                      <span>{pulse.readingTimeMinutes || 3} min read</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleComments(pulse._id, pulse.commentsEnabled)}
                    title={pulse.commentsEnabled ? 'Lock comments' : 'Unlock comments'}
                    className={`p-2 rounded-lg transition-colors cursor-pointer ${
                      pulse.commentsEnabled
                        ? 'text-[#8c8c96] hover:text-[#f4f4f5] hover:bg-[#19191d]'
                        : 'text-[#ff6b6b] bg-[#19191d]'
                    }`}
                  >
                    {pulse.commentsEnabled ? (
                      <LockOpenIcon className="w-4 h-4" />
                    ) : (
                      <LockClosedIcon className="w-4 h-4" />
                    )}
                  </button>

                  <Link
                    to={`/pulse/edit/${pulse._id}`}
                    className="p-2 rounded-lg text-[#8c8c96] hover:text-[#f4f4f5] hover:bg-[#19191d] transition-colors"
                    title="Edit pulse"
                  >
                    <PencilSquareIcon className="w-4 h-4" />
                  </Link>

                  <button
                    type="button"
                    onClick={() => handleDelete(pulse._id, pulse.title)}
                    className="p-2 rounded-lg text-[#8c8c96] hover:text-[#ff6b6b] hover:bg-[#19191d] transition-colors cursor-pointer"
                    title="Delete pulse"
                  >
                    <TrashIcon className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default MyPulses;
