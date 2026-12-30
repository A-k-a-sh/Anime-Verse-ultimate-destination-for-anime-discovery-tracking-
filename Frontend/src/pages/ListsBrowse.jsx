import { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { listService } from '../services/listService';
import Loader from '../components/Loader';
import {
  PlusIcon,
  HeartIcon,
  LockClosedIcon,
  GlobeAltIcon,
  QueueListIcon,
  MagnifyingGlassIcon,
  ListBulletIcon,
} from '@heroicons/react/24/outline';
import { HeartIcon as HeartSolidIcon, UserCircleIcon } from '@heroicons/react/24/solid';

const CARD_CLASS =
  'bg-[#141728]/60 backdrop-blur-xl border border-white/[0.12] rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)]';

const ListCard = ({ list }) => {
  const previewItems = (list.items || []).slice(0, 4);
  const author = list.userId;

  return (
    <Link
      to={`/lists/${list.slug || list._id}`}
      className={`${CARD_CLASS} group overflow-hidden hover:border-primary/40 transition-all duration-200 flex flex-col`}
    >
      {/* Cover Mosaic */}
      <div className="relative h-40 bg-[#0F1220] border-b border-white/[0.08] overflow-hidden">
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
            } gap-0.5 bg-[#0C0E18]`}
          >
            {previewItems.map((item, idx) => (
              <div key={`${item.isManga ? 'm' : 'a'}-${item.malId}-${idx}`} className="relative overflow-hidden bg-dark-300">
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-600">
                    <QueueListIcon className="w-6 h-6" />
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-gray-500 bg-[radial-gradient(#ffffff0a_1px,transparent_1px)] [background-size:16px_16px]">
            <QueueListIcon className="w-10 h-10 mb-1 opacity-50" />
            <span className="text-xs font-medium">No titles yet</span>
          </div>
        )}

        {/* Badges */}
        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
          {list.isRanked && (
            <span className="px-2 py-0.5 rounded-lg bg-[#0C0E18]/80 backdrop-blur-md border border-primary/30 text-primary text-[10px] font-bold uppercase tracking-wider">
              Ranked
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#0C0E18]/80 backdrop-blur-md border text-[10px] font-semibold ${
              list.isPublic
                ? 'border-white/15 text-gray-300'
                : 'border-amber-500/30 text-amber-300'
            }`}
          >
            {list.isPublic ? (
              <>
                <GlobeAltIcon className="w-3 h-3" /> Public
              </>
            ) : (
              <>
                <LockClosedIcon className="w-3 h-3" /> Private
              </>
            )}
          </span>
        </div>

        <div className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-[#0C0E18]/85 backdrop-blur-md border border-white/15 text-xs font-semibold text-white">
          {(list.items || []).length} {(list.items || []).length === 1 ? 'item' : 'items'}
        </div>
      </div>

      {/* Card Body */}
      <div className="p-5 flex-1 flex flex-col">
        <h3 className="text-lg font-display font-bold text-white group-hover:text-primary transition-colors line-clamp-1 mb-1.5">
          {list.title}
        </h3>
        <p className="text-xs text-gray-400 line-clamp-2 mb-4 flex-1">
          {list.description || 'Curated collection on AnimeVerse.'}
        </p>

        <div className="flex items-center justify-between pt-3 border-t border-white/[0.08]">
          <div className="flex items-center gap-2 min-w-0">
            {author?.avatar ? (
              <img
                src={author.avatar}
                alt={author.username}
                className="w-6 h-6 rounded-full object-cover ring-1 ring-white/15 shrink-0"
              />
            ) : (
              <UserCircleIcon className="w-6 h-6 text-gray-500 shrink-0" />
            )}
            <span className="text-xs font-medium text-gray-300 truncate">
              {author?.username || 'Community Member'}
            </span>
          </div>

          <div className="flex items-center gap-1 text-xs font-semibold text-gray-300 shrink-0">
            {list.isLikedByCurrentUser ? (
              <HeartSolidIcon className="w-4 h-4 text-primary" />
            ) : (
              <HeartIcon className="w-4 h-4 text-gray-400" />
            )}
            <span>{list.likesCount ?? (list.likes?.length || 0)}</span>
          </div>
        </div>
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
          res?.pagination || { currentPage: 1, totalPages: 1, totalResults: (res?.data || []).length }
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
    updateParams({
      search: trimmed || null,
      page: null,
    });
  };

  const handleTabChange = (tab) => {
    const nextTab = VALID_TABS.includes(tab) ? tab : DEFAULT_TAB;
    updateParams({
      tab: nextTab === DEFAULT_TAB ? null : nextTab,
      page: null,
    });
  };

  const handleSortChange = (nextSort) => {
    const validSort = VALID_SORTS.includes(nextSort) ? nextSort : DEFAULT_SORT;
    updateParams({
      sort: validSort === DEFAULT_SORT ? null : validSort,
      page: null,
    });
  };

  const handlePageChange = (nextPage) => {
    const clamped = Math.max(1, nextPage);
    updateParams({
      page: clamped <= 1 ? null : clamped,
    });
  };

  return (
    <div className="relative min-h-screen py-12 overflow-hidden bg-dark-100">
      <div className="absolute -top-24 left-1/4 w-96 h-96 bg-primary/10 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute top-32 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-[140px] pointer-events-none" />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className={`${CARD_CLASS} p-6 sm:p-8 mb-8 relative overflow-hidden`}>
          <div className="absolute top-0 inset-x-10 h-[1px] bg-gradient-to-r from-transparent via-primary/35 to-transparent pointer-events-none" />
          <div className="absolute inset-0 bg-[radial-gradient(#ffffff0d_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none" />
          <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/25 text-primary text-xs font-semibold mb-3">
                <ListBulletIcon className="w-3.5 h-3.5" />
                Curated Collections
              </div>
              <h1 className="text-3xl md:text-4xl font-display font-black tracking-tight text-white mb-2">
                Custom Lists
              </h1>
              <p className="text-sm text-gray-400 max-w-xl">
                Discover community Top 10s, themed recommendations, and organize your favorite anime &amp; manga.
              </p>
            </div>
            <Link
              to={user ? '/lists/new' : '/login'}
              className="inline-flex items-center justify-center gap-2 bg-gradient-to-r from-primary to-secondary text-white px-5 py-2.5 rounded-xl font-bold text-sm shadow-lg hover:shadow-glow-md hover:scale-105 active:scale-95 transition-all shrink-0"
            >
              <PlusIcon className="w-5 h-5" />
              Create List
            </Link>
          </div>
        </div>

        {/* Controls Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-8">
          <div className="inline-flex p-1 rounded-xl bg-[#141728]/60 backdrop-blur-xl border border-white/[0.12] self-start">
            <button
              onClick={() => handleTabChange('public')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                activeTab === 'public'
                  ? 'bg-primary text-white shadow-glow-sm'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Public Feed
            </button>
            {user && (
              <button
                onClick={() => handleTabChange('mine')}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                  activeTab === 'mine'
                    ? 'bg-primary text-white shadow-glow-sm'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                My Lists
              </button>
            )}
          </div>

          {activeTab === 'public' && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <form onSubmit={handleSearchSubmit} className="relative">
                <MagnifyingGlassIcon className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search lists..."
                  className="w-full sm:w-64 bg-[#121524]/60 border border-white/[0.12] text-white placeholder-gray-500 rounded-xl pl-10 pr-4 py-2 text-sm focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition-all"
                />
              </form>

              <select
                value={sort}
                onChange={(e) => handleSortChange(e.target.value)}
                className="bg-[#121524]/60 border border-white/[0.12] text-gray-200 rounded-xl px-4 py-2 text-sm font-medium focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition-all"
              >
                <option value="recent" className="bg-[#141728]">Most Recent</option>
                <option value="liked" className="bg-[#141728]">Most Liked</option>
              </select>
            </div>
          )}
        </div>

        {/* Error */}
        {error && (
          <div className="mb-6 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
            {error}
          </div>
        )}

        {/* Grid */}
        {loading ? (
          <div className="py-20 flex justify-center">
            <Loader />
          </div>
        ) : lists.length === 0 ? (
          <div className={`${CARD_CLASS} py-16 px-6 text-center`}>
            <QueueListIcon className="w-12 h-12 text-gray-500 mx-auto mb-3 opacity-60" />
            <h3 className="text-xl font-display font-bold text-white mb-2">
              {activeTab === 'mine' ? 'You have no custom lists yet' : 'No custom lists found'}
            </h3>
            <p className="text-sm text-gray-400 mb-6 max-w-md mx-auto">
              {activeTab === 'mine'
                ? 'Create your first Top 10 or thematic anime & manga collection.'
                : 'Try adjusting your search or be the first to share a collection.'}
            </p>
            <Link
              to={user ? '/lists/new' : '/login'}
              className="inline-flex items-center gap-2 bg-gradient-to-r from-primary to-secondary text-white px-5 py-2.5 rounded-xl font-bold text-sm hover:shadow-glow-md transition-all"
            >
              <PlusIcon className="w-4 h-4" />
              Create List
            </Link>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {lists.map((list) => (
                <ListCard key={list._id} list={list} />
              ))}
            </div>

            {activeTab === 'public' && pagination.totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 mt-10">
                <button
                  onClick={() => handlePageChange(page - 1)}
                  disabled={page <= 1}
                  className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-semibold text-gray-200 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                >
                  Previous
                </button>
                <span className="text-sm text-gray-400">
                  Page <span className="text-white font-semibold">{page}</span> of{' '}
                  <span className="text-white font-semibold">{pagination.totalPages}</span>
                </span>
                <button
                  onClick={() => handlePageChange(Math.min(pagination.totalPages, page + 1))}
                  disabled={page >= pagination.totalPages}
                  className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-semibold text-gray-200 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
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
