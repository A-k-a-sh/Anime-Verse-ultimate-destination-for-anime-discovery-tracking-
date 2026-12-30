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
} from '@heroicons/react/24/outline';

const VALID_TABS = ['watching', 'completed', 'plan-to-watch', 'dropped'];
const DEFAULT_TAB = 'watching';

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

  const tabs = [
    { id: 'watching', label: 'Watching', icon: '📺' },
    { id: 'completed', label: 'Completed', icon: '✔️' },
    { id: 'plan-to-watch', label: 'Plan to Watch', icon: '📝' },
    { id: 'dropped', label: 'Dropped', icon: '🚫' },
  ];

  return (
    <div className="relative min-h-screen py-12 overflow-hidden bg-dark-100">
      {/* Ambient Neon Glow */}
      <div className="absolute -top-24 left-1/4 w-96 h-96 bg-primary/10 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute top-40 right-1/4 w-96 h-96 bg-purple-600/10 rounded-full blur-[140px] pointer-events-none" />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl md:text-4xl font-display font-black tracking-tight text-white mb-2">
              My <span className="text-gradient">Watchlist</span>
            </h1>
            <p className="text-gray-400 text-sm">Track your anime and manga progress in one place</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleExport('json')}
              disabled={exportingFormat !== null}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#141728]/60 hover:bg-white/10 backdrop-blur-xl border border-white/[0.12] text-gray-200 hover:text-white text-xs font-semibold transition-all disabled:opacity-50"
            >
              <ArrowDownTrayIcon className="w-4 h-4 text-primary" />
              <span>{exportingFormat === 'json' ? 'Exporting...' : 'Export JSON'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleExport('csv')}
              disabled={exportingFormat !== null}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#141728]/60 hover:bg-white/10 backdrop-blur-xl border border-white/[0.12] text-gray-200 hover:text-white text-xs font-semibold transition-all disabled:opacity-50"
            >
              <ArrowDownTrayIcon className="w-4 h-4 text-primary" />
              <span>{exportingFormat === 'csv' ? 'Exporting...' : 'Export CSV'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary/15 hover:bg-primary/25 border border-primary/35 text-primary hover:text-white text-xs font-semibold transition-all"
            >
              <ArrowUpTrayIcon className="w-4 h-4" />
              <span>Import MAL</span>
            </button>
          </div>
        </div>

        {/* Segmented Pill Tabs */}
        <div className="mb-8 overflow-x-auto pb-1">
          <div className="inline-flex p-1 rounded-xl bg-[#141728]/60 backdrop-blur-xl border border-white/[0.12] gap-1 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)]">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-all duration-200 ${
                  activeTab === tab.id
                    ? 'bg-primary text-white shadow-glow-sm'
                    : 'text-gray-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Watchlist Items */}
        {loading ? (
          <Loader />
        ) : watchlist.length === 0 ? (
          <div className="bg-[#141728]/60 backdrop-blur-xl border border-white/[0.12] rounded-3xl text-center py-20 px-6 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)]">
            <div className="text-6xl mb-4">📁</div>
            <h3 className="text-2xl font-display font-bold text-white mb-2">No Titles Here</h3>
            <p className="text-gray-400 text-sm mb-6">Start adding anime or manga to your {activeTab} list</p>
            <Link
              to="/browse"
              className="inline-flex items-center gap-2 bg-gradient-to-r from-primary to-secondary text-white px-6 py-3 rounded-xl font-bold text-sm shadow-lg hover:shadow-glow-md hover:scale-105 active:scale-95 transition-all duration-200"
            >
              Browse Anime
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {watchlist.map((item) => {
              // Backend returns: item.anime = { ...animeData, malId, isManga }
              const anime = item.anime || {};
              const contentPath = anime.isManga ? 'manga' : 'anime';
              const malId = anime.malId || item.malId;

              return (
              <div
                key={item._id}
                className={`bg-[#141728]/60 backdrop-blur-xl rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-4 border border-white/[0.12] transition-all duration-200 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] ${
                  anime.isManga ? 'hover:border-purple-500/40' : 'hover:border-primary/40'
                }`}
              >
                <div className="flex items-center gap-4 flex-1 min-w-0">
                  <Link to={`/${contentPath}/${malId}`} className="flex-shrink-0 overflow-hidden rounded-xl border border-white/10">
                    <img
                      src={anime.imageUrl || 'https://via.placeholder.com/80x120'}
                      alt={anime.title || 'Unknown Title'}
                      className="w-20 h-28 object-cover hover:scale-105 transition-transform duration-300"
                    />
                  </Link>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <Link to={`/${contentPath}/${malId}`} className="min-w-0">
                        <h3 className={`text-base sm:text-lg font-bold text-white truncate transition-colors ${
                          anime.isManga ? 'hover:text-purple-400' : 'hover:text-primary'
                        }`}>
                          {anime.title || 'Unknown Title'}
                        </h3>
                      </Link>
                      {anime.isManga && (
                        <span className="shrink-0 px-2 py-0.5 rounded-md bg-purple-500/20 border border-purple-500/30 text-purple-400 text-[10px] font-extrabold uppercase">
                          Manga
                        </span>
                      )}
                    </div>
                    {activeTab === 'watching' && (
                      <div className="mb-2 max-w-md">
                        <div className="flex items-center justify-between text-xs text-gray-400 mb-1.5">
                          <span>Progress ({anime.isManga ? 'Chapters' : 'Episodes'})</span>
                          <span className="font-semibold text-gray-300">{item.episodesWatched || 0} / {anime.episodes || '?'}</span>
                        </div>
                        <div className="w-full bg-white/10 rounded-full h-2 overflow-hidden">
                          <div
                            className={`h-2 rounded-full transition-all duration-300 ${
                              anime.isManga
                                ? 'bg-gradient-to-r from-purple-500 to-purple-400'
                                : 'bg-gradient-to-r from-primary to-secondary'
                            }`}
                            style={{
                              width: `${
                                anime.episodes > 0
                                  ? Math.min(((item.episodesWatched || 0) / anime.episodes) * 100, 100)
                                  : 0
                              }%`,
                            }}
                          ></div>
                        </div>
                      </div>
                    )}
                    {item.userRating && (
                      <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 text-xs font-semibold">
                        <span>⭐</span>
                        <span>{item.userRating}/10</span>
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2 shrink-0">
                  {activeTab === 'watching' && (
                    anime.isManga ? (
                      <Link
                        to={`/read/${malId}/${Math.max(1, (item.episodesWatched || 0) + 1)}`}
                        className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold shadow-lg hover:shadow-purple-500/30 transition-all hover:scale-105 active:scale-95 whitespace-nowrap"
                        title="Resume reading next chapter"
                      >
                        Resume Ch {Math.max(1, (item.episodesWatched || 0) + 1)}
                      </Link>
                    ) : (
                      <Link
                        to={`/watch/${malId}/${Math.max(1, (item.episodesWatched || 0) + 1)}`}
                        className="px-3.5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white text-xs font-bold shadow-lg hover:shadow-glow-sm transition-all hover:scale-105 active:scale-95 whitespace-nowrap"
                        title="Resume watching next episode"
                      >
                        Resume Ep {Math.max(1, (item.episodesWatched || 0) + 1)}
                      </Link>
                    )
                  )}
                  <button
                    onClick={() => {
                      setEditingItem(item);
                      setShowModal(true);
                    }}
                    className="p-2 bg-white/5 hover:bg-white/10 border border-white/10 text-gray-300 hover:text-white rounded-xl transition-all duration-200"
                    title="Edit entry"
                  >
                    <PencilIcon className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() => handleDelete(item._id)}
                    className="p-2 bg-white/5 hover:bg-red-500/20 border border-white/10 hover:border-red-500/30 text-gray-300 hover:text-red-400 rounded-xl transition-all duration-200"
                    title="Remove from watchlist"
                  >
                    <TrashIcon className="w-5 h-5" />
                  </button>
                </div>
              </div>
            )})}
          </div>
        )}
      </div>

      <AddToWatchlistModal
        anime={editingItem?.anime ? { ...editingItem.anime, malId: editingItem.anime.malId || editingItem.malId } : null}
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
