import { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { listService } from '../services/listService';
import Loader from '../components/Loader';
import {
  PlusIcon,
  HeartIcon,
  LockClosedIcon,
  QueueListIcon,
  MagnifyingGlassIcon,
} from '@heroicons/react/24/outline';
import { HeartIcon as HeartSolidIcon, UserCircleIcon } from '@heroicons/react/24/solid';

const ListCard = ({ list }) => {
  const previewItems = (list.items || []).slice(0, 4);
  const author = list.userId;
  const itemCount = (list.items || []).length;

  return (
    <Link to={`/lists/${list.slug || list._id}`} className="group block min-w-0">
      {/* Cover mosaic */}
      <div className="relative h-40 rounded-xl bg-[#141417] overflow-hidden mb-3">
        {previewItems.length > 0 ? (
          <div
            className={`grid h-full w-full ${
              previewItems.length === 1
                ? 'grid-cols-1'
                : previewItems.length === 2
                  ? 'grid-cols-2'
                  : previewItems.length === 3
                    ? 'grid-cols-3'
                    : 'grid-cols-4'
            } gap-0.5 bg-[#0d0d0f]`}
          >
            {previewItems.map((item, idx) => (
              <div
                key={`${item.isManga ? 'm' : 'a'}-${item.malId}-${idx}`}
                className="relative overflow-hidden bg-[#19191d]"
              >
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#5a5a63]">
                    <QueueListIcon className="w-5 h-5" />
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-[#5a5a63]">
            <QueueListIcon className="w-7 h-7 mb-1" />
            <span className="text-xs">Empty list</span>
          </div>
        )}

        {/* Quiet status / count tags */}
        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
          {list.isRanked && (
            <span className="px-2 py-0.5 rounded bg-[#0d0d0f]/80 text-[#ff6b6b] text-[11px] font-medium">
              Ranked
            </span>
          )}
          {!list.isPublic && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0d0d0f]/80 text-[#d4d4d9] text-[11px]">
              <LockClosedIcon className="w-3 h-3" /> Private
            </span>
          )}
        </div>

        <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-[#0d0d0f]/80 text-[11px] font-mono tabular-nums text-[#f4f4f5]">
          {itemCount} {itemCount === 1 ? 'title' : 'titles'}
        </span>
      </div>

      {/* Meta */}
      <h3 className="text-base font-medium text-[#f4f4f5] group-hover:text-[#ff6b6b] transition-colors line-clamp-1">
        {list.title}
      </h3>
      <p className="text-xs text-[#8c8c96] line-clamp-2 mt-1 mb-2.5 leading-relaxed">
        {list.description || 'Curated collection on AnimeVerse'}
      </p>

      <div className="flex items-center justify-between gap-2 text-xs text-[#8c8c96]">
        <div className="flex items-center gap-2 min-w-0">
          {author?.avatar ? (
            <img
              src={author.avatar}
              alt={author.username}
              className="w-5 h-5 rounded-full object-cover bg-[#1f1f24] shrink-0"
            />
          ) : (
            <UserCircleIcon className="w-5 h-5 text-[#5a5a63] shrink-0" />
          )}
          <span className="truncate">{author?.username || 'Member'}</span>
        </div>

        <span className="inline-flex items-center gap-1 font-mono tabular-nums shrink-0">
          {list.isLikedByCurrentUser ? (
            <HeartSolidIcon className="w-3.5 h-3.5 text-[#ff6b6b]" />
          ) : (
            <HeartIcon className="w-3.5 h-3.5 text-[#8c8c96]" />
          )}
          {list.likesCount ?? (list.likes?.length || 0)}
        </span>
      </div>
    </Link>
  );
};

const VALID_TABS = ['public', 'mine'];
const DEFAULT_TAB = 'public';
const VALID_SORTS = ['recent', 'liked'];
const DEFAULT_SORT = 'recent';

const ListsBrowse = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const tabParam = searchParams.get('tab');
  const activeTab = VALID_TABS.includes(tabParam) ? tabParam : DEFAULT_TAB;
  const sortParam = searchParams.get('sort');
  const sort = VALID_SORTS.includes(sortParam) ? sortParam : DEFAULT_SORT;
  const searchQuery = (searchParams.get('search') || '').trim();
  const rawPage = searchParams.get('page');
  const parsedPage = rawPage && /^\d+$/.test(rawPage) ? Number.parseInt(rawPage, 10) : NaN;
  const page = Number.isInteger(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const [searchInput, setSearchInput] = useState(searchQuery);

  useEffect(() => {
    setSearchInput(searchQuery);
  }, [searchQuery]);

  const updateParams = (updates) => {
    const nextParams = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, value]) => {
      if (value === undefined || value === null || value === '') {
        nextParams.delete(key);
      } else {
        nextParams.set(key, String(value));
      }
    });
    setSearchParams(nextParams, { replace: true });
  };

  const [lists, setLists] = useState([]);
  const [pagination, setPagination] = useState({ currentPage: 1, totalPages: 1, totalResults: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchLists = useCallback(async () => {
    try {
      setLoading(true);
      setError('');

      if (activeTab === 'mine') {
        const res = await listService.getMyLists();
        setLists(res?.data || []);
        setPagination({ currentPage: 1, totalPages: 1, totalResults: (res?.data || []).length });
      } else {
        const res = await listService.getPublicLists({
          sort,
          page,
          limit: 12,
          ...(searchQuery ? { search: searchQuery } : {}),
        });
        setLists(res?.data || []);
        setPagination(
          res?.pagination || {
            currentPage: 1,
            totalPages: 1,
            totalResults: (res?.data || []).length,
          }
        );
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load custom lists');
    } finally {
      setLoading(false);
    }
  }, [activeTab, sort, page, searchQuery]);

  useEffect(() => {
    fetchLists();
  }, [fetchLists]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    updateParams({ search: trimmed || null, page: null });
  };

  const handleTabChange = (tab) => {
    const nextTab = VALID_TABS.includes(tab) ? tab : DEFAULT_TAB;
    updateParams({ tab: nextTab === DEFAULT_TAB ? null : nextTab, page: null });
  };

  const handleSortChange = (nextSort) => {
    const validSort = VALID_SORTS.includes(nextSort) ? nextSort : DEFAULT_SORT;
    updateParams({ sort: validSort === DEFAULT_SORT ? null : validSort, page: null });
  };

  const handlePageChange = (nextPage) => {
    const clamped = Math.max(1, nextPage);
    updateParams({ page: clamped <= 1 ? null : clamped });
  };

  return (
    <div className="min-h-screen bg-[#0d0d0f] pt-6 sm:pt-8 pb-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#f4f4f5]">
              Lists
            </h1>
            <p className="text-sm text-[#8c8c96] mt-1.5">
              Community rankings, themed collections, and personal watch guides
            </p>
          </div>
          <Link
            to={user ? '/lists/new' : '/login'}
            className="inline-flex items-center justify-center gap-1.5 bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] px-4 py-2 rounded-lg font-medium text-sm transition-colors w-fit shrink-0"
          >
            <PlusIcon className="w-4 h-4" />
            <span>Create list</span>
          </Link>
        </header>

        {/* Underline tabs + search/sort */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-10">
          <div className="flex items-center gap-6 border-b border-white/[0.08]">
            <button
              type="button"
              onClick={() => handleTabChange('public')}
              className={`relative pb-2.5 text-sm font-medium transition-colors cursor-pointer ${
                activeTab === 'public'
                  ? 'text-[#f4f4f5]'
                  : 'text-[#8c8c96] hover:text-[#d4d4d9]'
              }`}
            >
              Public feed
              {activeTab === 'public' && (
                <span className="absolute inset-x-0 bottom-[-1px] h-[2px] bg-[#ff6b6b] rounded-full" />
              )}
            </button>
            {user && (
              <button
                type="button"
                onClick={() => handleTabChange('mine')}
                className={`relative pb-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  activeTab === 'mine'
                    ? 'text-[#f4f4f5]'
                    : 'text-[#8c8c96] hover:text-[#d4d4d9]'
                }`}
              >
                My lists
                {activeTab === 'mine' && (
                  <span className="absolute inset-x-0 bottom-[-1px] h-[2px] bg-[#ff6b6b] rounded-full" />
                )}
              </button>
            )}
          </div>

          {activeTab === 'public' && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <form onSubmit={handleSearchSubmit} className="relative">
                <MagnifyingGlassIcon className="w-4 h-4 text-[#8c8c96] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search lists"
                  className="w-full sm:w-60 bg-[#141417] border border-white/[0.08] text-[#f4f4f5] placeholder-[#8c8c96] rounded-lg pl-9 pr-3 py-1.5 text-sm focus:outline-none focus:border-white/25 transition-colors"
                />
              </form>

              <select
                value={sort}
                onChange={(e) => handleSortChange(e.target.value)}
                aria-label="Sort lists"
                className="bg-[#141417] border border-white/[0.08] text-[#d4d4d9] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-white/25 transition-colors cursor-pointer"
              >
                <option value="recent" className="bg-[#141417]">Most recent</option>
                <option value="liked" className="bg-[#141417]">Most liked</option>
              </select>
            </div>
          )}
        </div>

        {error && (
          <div className="mb-6 px-4 py-3 rounded-lg bg-[#19191d] border border-[#ff6b6b]/30 text-[#f4f4f5] text-sm">
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-20 flex justify-center">
            <Loader />
          </div>
        ) : lists.length === 0 ? (
          <div className="py-20 text-center">
            <QueueListIcon className="w-8 h-8 text-[#8c8c96] mx-auto mb-3" />
            <h2 className="text-base font-medium text-[#f4f4f5] mb-1">
              {activeTab === 'mine' ? 'No lists yet' : 'No lists found'}
            </h2>
            <p className="text-sm text-[#8c8c96] mb-6 max-w-md mx-auto">
              {activeTab === 'mine'
                ? 'Create your first ranked list or themed collection.'
                : 'Try adjusting your search or start a new collection.'}
            </p>
            <Link
              to={user ? '/lists/new' : '/login'}
              className="inline-flex items-center gap-1.5 bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] px-4 py-2 rounded-lg font-medium text-sm transition-colors"
            >
              <PlusIcon className="w-4 h-4" />
              <span>Create list</span>
            </Link>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10">
              {lists.map((list) => (
                <ListCard key={list._id} list={list} />
              ))}
            </div>

            {activeTab === 'public' && pagination.totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 mt-14">
                <button
                  type="button"
                  onClick={() => handlePageChange(page - 1)}
                  disabled={page <= 1}
                  className="px-4 py-2 rounded-lg bg-[#141417] hover:bg-[#1f1f24] text-sm font-medium text-[#d4d4d9] hover:text-[#f4f4f5] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  Previous
                </button>
                <span className="text-xs font-mono tabular-nums text-[#8c8c96] px-2">
                  {page} / {pagination.totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => handlePageChange(Math.min(pagination.totalPages, page + 1))}
                  disabled={page >= pagination.totalPages}
                  className="px-4 py-2 rounded-lg bg-[#141417] hover:bg-[#1f1f24] text-sm font-medium text-[#d4d4d9] hover:text-[#f4f4f5] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default ListsBrowse;
