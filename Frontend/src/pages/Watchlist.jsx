import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { watchlistService } from '../services/watchlistService';
import Loader from '../components/Loader';
import AddToWatchlistModal from '../components/AddToWatchlistModal';
import WatchlistImportExportModal from '../components/WatchlistImportExportModal';
import {
  TrashIcon,
  PencilIcon,
  ArrowDownTrayIcon,
  ArrowUpTrayIcon,
  FolderOpenIcon,
} from '@heroicons/react/24/outline';
import { StarIcon } from '@heroicons/react/24/solid';

const VALID_TABS = ['watching', 'completed', 'plan-to-watch', 'dropped'];
const DEFAULT_TAB = 'watching';

const TABS = [
  { id: 'watching', label: 'Watching' },
  { id: 'completed', label: 'Completed' },
  { id: 'plan-to-watch', label: 'Plan to watch' },
  { id: 'dropped', label: 'Dropped' },
];

const Watchlist = () => {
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

  const [watchlist, setWatchlist] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingItem, setEditingItem] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [exportingFormat, setExportingFormat] = useState(null);

  const handleExport = async (format) => {
    try {
      setExportingFormat(format);
      await watchlistService.exportWatchlist(format);
    } catch (error) {
      console.error(`Error exporting watchlist as ${format}:`, error);
    } finally {
      setExportingFormat(null);
    }
  };

  useEffect(() => {
    let isMounted = true;
    const loadWatchlist = async () => {
      try {
        setLoading(true);
        const response = await watchlistService.getWatchlist({ status: activeTab });
        if (isMounted) setWatchlist(response.data || []);
      } catch (error) {
        if (!isMounted) return;
        console.error('Error fetching watchlist:', error);
        setWatchlist([]);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadWatchlist();
    return () => {
      isMounted = false;
    };
  }, [activeTab]);

  const fetchWatchlist = async () => {
    try {
      setLoading(true);
      const response = await watchlistService.getWatchlist({ status: activeTab });
      setWatchlist(response.data || []);
    } catch (error) {
      console.error('Error fetching watchlist:', error);
      setWatchlist([]);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (confirm('Remove from watchlist?')) {
      try {
        await watchlistService.removeFromWatchlist(id);
        fetchWatchlist();
      } catch (error) {
        console.error('Error deleting:', error);
      }
    }
  };

  const activeTabLabel = TABS.find((t) => t.id === activeTab)?.label.toLowerCase() || activeTab;

  return (
    <div className="min-h-screen bg-[#0d0d0f] text-[#f4f4f5] pt-6 sm:pt-8 pb-24">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl sm:text-4xl font-display font-medium tracking-[-0.025em] text-[#f4f4f5]">
              Watchlist
            </h1>
            <p className="text-[#8c8c96] text-sm mt-1">
              Track your anime and manga progress in one place
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleExport('json')}
              disabled={exportingFormat !== null}
              className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#19191d] hover:bg-[#24242a] text-[#b4b4bc] hover:text-[#f4f4f5] text-xs font-medium transition-colors disabled:opacity-50"
            >
              <ArrowDownTrayIcon className="w-3.5 h-3.5" />
              <span>{exportingFormat === 'json' ? 'Exporting' : 'JSON'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleExport('csv')}
              disabled={exportingFormat !== null}
              className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#19191d] hover:bg-[#24242a] text-[#b4b4bc] hover:text-[#f4f4f5] text-xs font-medium transition-colors disabled:opacity-50"
            >
              <ArrowDownTrayIcon className="w-3.5 h-3.5" />
              <span>{exportingFormat === 'csv' ? 'Exporting' : 'CSV'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] text-xs font-semibold transition-colors"
            >
              <ArrowUpTrayIcon className="w-3.5 h-3.5" />
              <span>Import MAL</span>
            </button>
          </div>
        </header>

        {/* Underline Tabs */}
        <nav className="flex items-center gap-6 border-b border-white/[0.07] mb-6 overflow-x-auto scrollbar-none">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative pb-3 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  isActive ? 'text-[#f4f4f5]' : 'text-[#8c8c96] hover:text-[#d4d4d9]'
                }`}
              >
                {tab.label}
                {isActive && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#ff6b6b] rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        {/* List Rows */}
        {loading ? (
          <Loader />
        ) : watchlist.length === 0 ? (
          <div className="text-center py-24 px-6">
            <FolderOpenIcon className="w-8 h-8 text-[#52525b] mx-auto mb-3" />
            <h3 className="text-lg font-display font-medium text-[#f4f4f5] mb-1.5">
              Nothing in {activeTabLabel}
            </h3>
            <p className="text-[#8c8c96] text-sm mb-6">
              Add anime or manga to start tracking progress here.
            </p>
            <Link
              to="/browse"
              className="h-10 inline-flex items-center px-5 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] text-sm font-semibold transition-colors"
            >
              Browse anime
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {watchlist.map((item) => {
              const anime = item.anime || {};
              const isManga = Boolean(anime.isManga);
              const contentPath = isManga ? 'manga' : 'anime';
              const malId = anime.malId || item.malId;
              const watched = item.episodesWatched || 0;
              const total = anime.episodes || 0;
              const progressPct = total > 0 ? Math.min((watched / total) * 100, 100) : 0;
              const nextNum = Math.max(1, watched + 1);

              return (
                <article
                  key={item._id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center gap-4 group"
                >
                  <div className="flex items-center gap-4 flex-1 min-w-0">
                    <Link
                      to={`/${contentPath}/${malId}`}
                      className="shrink-0 w-14 sm:w-16 aspect-[2/3] rounded-lg overflow-hidden bg-[#16161a]"
                    >
                      <img
                        src={anime.imageUrl || 'https://via.placeholder.com/80x120'}
                        alt={anime.title || 'Unknown Title'}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    </Link>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline gap-2 mb-1">
                        <Link
                          to={`/${contentPath}/${malId}`}
                          className="min-w-0"
                        >
                          <h3
                            className={`text-sm sm:text-base font-medium text-[#f4f4f5] truncate transition-colors ${
                              isManga ? 'group-hover:text-[#a78bfa]' : 'group-hover:text-[#ff6b6b]'
                            }`}
                          >
                            {anime.title || 'Unknown Title'}
                          </h3>
                        </Link>
                        {isManga && (
                          <span className="shrink-0 text-[11px] font-medium text-[#a78bfa]">
                            Manga
                          </span>
                        )}
                      </div>

                      {activeTab === 'watching' && (
                        <div className="max-w-sm mt-2">
                          <div className="flex items-center justify-between text-xs text-[#8c8c96] mb-1.5 tabular-nums">
                            <span>{isManga ? 'Chapters' : 'Episodes'}</span>
                            <span className="font-mono text-[#d4d4d9]">
                              {watched} / {total || '?'}
                            </span>
                          </div>
                          <div className="w-full bg-[#19191d] rounded-full h-1.5 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-[width] duration-300"
                              style={{
                                width: `${progressPct}%`,
                                backgroundColor: isManga ? '#a78bfa' : '#ff6b6b',
                              }}
                            />
                          </div>
                        </div>
                      )}

                      {item.userRating && (
                        <div className="mt-2 inline-flex items-center gap-1 text-xs font-mono tabular-nums text-[#b4b4bc]">
                          <StarIcon className="w-3.5 h-3.5 text-[#ff6b6b]" />
                          <span className="text-[#f4f4f5]">{item.userRating}</span>
                          <span>/10</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 shrink-0">
                    {activeTab === 'watching' && (
                      <Link
                        to={isManga ? `/read/${malId}/${nextNum}` : `/watch/${malId}/${nextNum}`}
                        className="h-8 inline-flex items-center px-3.5 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] text-xs font-semibold transition-colors whitespace-nowrap"
                      >
                        {isManga ? `Continue ch ${nextNum}` : `Continue ep ${nextNum}`}
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItem(item);
                        setShowModal(true);
                      }}
                      title="Edit entry"
                      aria-label="Edit entry"
                      className="w-8 h-8 flex items-center justify-center rounded-lg text-[#8c8c96] hover:text-[#f4f4f5] hover:bg-white/[0.06] transition-colors"
                    >
                      <PencilIcon className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item._id)}
                      title="Remove from watchlist"
                      aria-label="Remove from watchlist"
                      className="w-8 h-8 flex items-center justify-center rounded-lg text-[#8c8c96] hover:text-red-300 hover:bg-red-500/10 transition-colors"
                    >
                      <TrashIcon className="w-4 h-4" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <AddToWatchlistModal
        anime={
          editingItem?.anime
            ? { ...editingItem.anime, malId: editingItem.anime.malId || editingItem.malId }
            : null
        }
        isOpen={showModal}
        onClose={() => {
          setShowModal(false);
          setEditingItem(null);
        }}
        onSuccess={() => {
          setShowModal(false);
          setEditingItem(null);
          fetchWatchlist();
        }}
        isManga={editingItem?.anime?.isManga || editingItem?.isManga || false}
      />

      <WatchlistImportExportModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        onSuccess={() => {
          fetchWatchlist();
        }}
      />
    </div>
  );
};

export default Watchlist;
