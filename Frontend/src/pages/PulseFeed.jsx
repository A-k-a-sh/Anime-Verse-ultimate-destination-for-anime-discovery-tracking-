import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import pulseService from '../services/pulseService';
import PulseCard from '../components/pulse/PulseCard';
import PulseHeroSpotlight from '../components/pulse/PulseHeroSpotlight';
import {
  MagnifyingGlassIcon,
  PlusIcon,
  DocumentTextIcon,
  ArrowPathIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';

const SORT_TABS = [
  { id: 'trending', label: 'Trending' },
  { id: 'top', label: 'Top rated' },
  { id: 'latest', label: 'Latest' },
];

const QUICK_TAGS = [
  { id: '', label: 'All' },
  { id: 'theory', label: 'Theories' },
  { id: 'review', label: 'Reviews' },
  { id: 'analysis', label: 'Analysis' },
  { id: 'lore', label: 'Lore' },
  { id: 'spoiler', label: 'Spoilers' },
  { id: 'ending-explained', label: 'Endings' },
];

const PulseFeed = () => {
  const { isAuthenticated } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const currentSort = searchParams.get('sort') || 'trending';
  const currentTag = searchParams.get('tag') || '';
  const currentSearch = searchParams.get('search') || '';
  const currentAuthor = searchParams.get('author') || '';
  const currentPage = parseInt(searchParams.get('page') || '1', 10);

  const [pulses, setPulses] = useState([]);
  const [pagination, setPagination] = useState({ current: 1, pages: 1, total: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [searchInput, setSearchInput] = useState(currentSearch);

  useEffect(() => {
    setSearchInput(currentSearch);
  }, [currentSearch]);

  useEffect(() => {
    let isMounted = true;

    const fetchPulses = async () => {
      try {
        setIsLoading(true);
        const res = await pulseService.getAllPulses({
          sort: currentSort,
          tag: currentTag || undefined,
          search: currentSearch || undefined,
          author: currentAuthor || undefined,
          page: currentPage,
          limit: 12,
        });

        if (res?.success && isMounted) {
          setPulses(res.data || []);
          setPagination(res.pagination || { current: 1, pages: 1, total: 0 });
        }
      } catch (err) {
        console.error('Failed to load pulses:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchPulses();

    return () => {
      isMounted = false;
    };
  }, [currentSort, currentTag, currentSearch, currentAuthor, currentPage]);

  const updateParam = (key, val) => {
    const params = new URLSearchParams(searchParams);
    if (val) {
      params.set(key, val);
    } else {
      params.delete(key);
    }
    params.set('page', '1');
    setSearchParams(params);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    updateParam('search', searchInput.trim());
  };

  const spotlightPulse =
    !currentSearch && !currentTag && !currentAuthor && currentPage === 1
      ? pulses[0]
      : null;
  const feedList = spotlightPulse ? pulses.slice(1) : pulses;

  return (
    <div className="min-h-screen bg-[#0d0d0f] pt-6 sm:pt-8 pb-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Open Header */}
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div className="max-w-xl">
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#f4f4f5]">
              Otaku Pulse
            </h1>
            <p className="text-sm text-[#8c8c96] mt-1.5 leading-relaxed">
              Episode analyses, manga theories, character studies, and seasonal rankings from the community
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isAuthenticated && (
              <Link
                to="/pulse/my-pulses"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#141417] hover:bg-[#1f1f24] text-[#d4d4d9] hover:text-[#f4f4f5] text-sm font-medium transition-colors"
              >
                <DocumentTextIcon className="w-4 h-4 text-[#8c8c96]" />
                <span>My pulses</span>
              </Link>
            )}
            <Link
              to="/pulse/write"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] text-sm font-medium transition-colors"
            >
              <PlusIcon className="w-4 h-4" />
              <span>Write a pulse</span>
            </Link>
          </div>
        </header>

        {/* Sort underline tabs + search */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
          <div className="flex items-center gap-6 border-b border-white/[0.08]">
            {SORT_TABS.map((tab) => {
              const isActive = currentSort === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => updateParam('sort', tab.id)}
                  className={`relative pb-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'text-[#f4f4f5]'
                      : 'text-[#8c8c96] hover:text-[#d4d4d9]'
                  }`}
                >
                  {tab.label}
                  {isActive && (
                    <span className="absolute inset-x-0 bottom-[-1px] h-[2px] bg-[#ff6b6b] rounded-full" />
                  )}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSearchSubmit} className="relative w-full lg:max-w-sm">
            <MagnifyingGlassIcon className="w-4 h-4 text-[#8c8c96] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search titles, theories, tags"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full pl-10 pr-20 py-2 rounded-lg bg-[#141417] border border-white/[0.08] focus:border-white/25 text-sm text-[#f4f4f5] placeholder-[#8c8c96] focus:outline-none transition-colors"
            />
            {currentSearch && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  updateParam('search', '');
                }}
                className="absolute right-12 top-1/2 -translate-y-1/2 text-xs text-[#8c8c96] hover:text-[#f4f4f5] cursor-pointer"
              >
                Clear
              </button>
            )}
            <button
              type="submit"
              className="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-md bg-[#1f1f24] hover:bg-[#2a2a32] text-xs font-medium text-[#f4f4f5] transition-colors cursor-pointer"
            >
              Go
            </button>
          </form>
        </div>

        {/* Tag filter strip */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-8 scrollbar-none">
          {QUICK_TAGS.map((t) => {
            const isActive = currentTag === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => updateParam('tag', t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#f4f4f5] text-[#0d0d0f]'
                    : 'bg-[#141417] text-[#b4b4bc] hover:text-[#f4f4f5] hover:bg-[#1f1f24]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Active author chip */}
        {currentAuthor && (
          <div className="mb-6">
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#19191d] text-xs text-[#d4d4d9]">
              <span>
                Author:{' '}
                {pulses[0]?.author?.username
                  ? `@${pulses[0].author.username}`
                  : currentAuthor}
              </span>
              <button
                type="button"
                onClick={() => updateParam('author', '')}
                aria-label="Clear author filter"
                className="text-[#8c8c96] hover:text-[#f4f4f5] transition-colors cursor-pointer"
              >
                <XMarkIcon className="w-3.5 h-3.5" />
              </button>
            </span>
          </div>
        )}

        {/* Spotlight */}
        {spotlightPulse && <PulseHeroSpotlight pulse={spotlightPulse} />}

        {/* Feed grid */}
        {isLoading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <ArrowPathIcon className="w-6 h-6 text-[#8c8c96] animate-spin" />
            <p className="text-sm text-[#8c8c96]">Loading pulses…</p>
          </div>
        ) : feedList.length === 0 && !spotlightPulse ? (
          <div className="py-20 text-center">
            <h2 className="text-lg font-medium text-[#f4f4f5] mb-1.5">No pulses found</h2>
            <p className="text-sm text-[#8c8c96] max-w-md mx-auto mb-6">
              {currentSearch || currentTag
                ? 'No posts matched your filters. Try clearing your search or choosing another tag.'
                : 'Share the first anime theory or episode analysis with the community.'}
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10">
            {feedList.map((pulse) => (
              <PulseCard key={pulse._id} pulse={pulse} />
            ))}
          </div>
        )}

        {/* Pagination */}
        {pagination.pages > 1 && (
          <div className="mt-14 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => updateParam('page', String(currentPage - 1))}
              disabled={currentPage <= 1}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-[#141417] hover:bg-[#1f1f24] text-[#d4d4d9] hover:text-[#f4f4f5] disabled:opacity-40 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              Previous
            </button>
            <span className="text-xs font-mono tabular-nums text-[#8c8c96] px-2">
              {currentPage} / {pagination.pages}
            </span>
            <button
              type="button"
              onClick={() => updateParam('page', String(currentPage + 1))}
              disabled={currentPage >= pagination.pages}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-[#141417] hover:bg-[#1f1f24] text-[#d4d4d9] hover:text-[#f4f4f5] disabled:opacity-40 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default PulseFeed;
