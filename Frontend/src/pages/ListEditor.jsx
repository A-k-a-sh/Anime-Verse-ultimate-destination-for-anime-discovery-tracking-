import { useState, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { listService } from '../services/listService';
import { animeService } from '../services/animeService';
import Loader from '../components/Loader';
import {
  ArrowLeftIcon,
  ArrowUpIcon,
  ArrowDownIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';

const CARD_CLASS =
  'bg-[#141728]/60 backdrop-blur-xl border border-white/[0.12] rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)]';

const INPUT_CLASS =
  'w-full bg-[#121524]/60 border border-white/[0.12] text-white placeholder-gray-500 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition-all';

const getImageUrl = (entry) =>
  entry?.imageUrl ||
  entry?.images?.jpg?.large_image_url ||
  entry?.images?.jpg?.image_url ||
  entry?.coverImage?.large ||
  null;

const ListEditor = () => {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [isRanked, setIsRanked] = useState(false);
  const [items, setItems] = useState([]);

  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isEditing) return;

    const loadList = async () => {
      try {
        setLoading(true);
        const res = await listService.getList(id);
        const list = res?.data;
        if (list) {
          setTitle(list.title || '');
          setDescription(list.description || '');
          setIsPublic(list.isPublic !== false);
          setIsRanked(Boolean(list.isRanked));
          const sorted = [...(list.items || [])].sort(
            (a, b) => (a.order ?? 0) - (b.order ?? 0)
          );
          setItems(sorted);
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load list for editing');
      } finally {
        setLoading(false);
      }
    };

    loadList();
  }, [id, isEditing]);

  const handleSearch = async (e) => {
    e.preventDefault();
    const q = searchTerm.trim();
    if (!q) return;

    try {
      setSearching(true);
      const res = await animeService.searchAnime({ q, limit: 8 });
      setSearchResults(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      console.error('Search failed:', err);
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleAddItem = (entry) => {
    const malId = Number(entry?.malId || entry?.mal_id);
    if (!Number.isFinite(malId) || malId <= 0) return;

    const isManga = Boolean(entry?.isManga);
    const exists = items.some((i) => i.malId === malId && Boolean(i.isManga) === isManga);
    if (exists) return;

    if (items.length >= 100) {
      setError('A custom list cannot exceed 100 items');
      return;
    }

    setError('');
    setItems((prev) => [
      ...prev,
      {
        malId,
        isManga,
        title: entry.title || entry.titleEnglish || entry.title_english || `Anime #${malId}`,
        imageUrl: getImageUrl(entry),
        note: '',
        order: prev.length,
      },
    ]);
  };

  const handleRemoveItem = (index) => {
    setItems((prev) =>
      prev
        .filter((_, i) => i !== index)
        .map((item, idx) => ({ ...item, order: idx }))
    );
  };

  const handleMoveItem = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= items.length) return;

    setItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next.map((item, idx) => ({ ...item, order: idx }));
    });
  };

  const handleNoteChange = (index, note) => {
    setItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, note } : item))
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please enter a title for your list.');
      return;
    }

    try {
      setSaving(true);
      setError('');

      const payload = {
        title: title.trim(),
        description: description.trim(),
        isPublic,
        isRanked,
        items: items.map((item, idx) => ({
          malId: item.malId,
          isManga: Boolean(item.isManga),
          title: item.title,
          imageUrl: item.imageUrl || null,
          note: (item.note || '').trim(),
          order: idx,
        })),
      };

      const res = isEditing
        ? await listService.updateList(id, payload)
        : await listService.createList(payload);

      const saved = res?.data;
      navigate(`/lists/${saved?.slug || saved?._id || id}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save list');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loader fullScreen />;

  return (
    <div className="relative min-h-screen py-12 overflow-hidden bg-dark-100">
      <div className="absolute -top-24 left-1/4 w-96 h-96 bg-primary/10 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute top-32 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-[140px] pointer-events-none" />

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <Link
          to={isEditing ? `/lists/${id}` : '/lists'}
          className="inline-flex items-center gap-2 text-sm font-semibold text-gray-400 hover:text-white mb-6 transition-colors"
        >
          <ArrowLeftIcon className="w-4 h-4" />
          {isEditing ? 'Back to List' : 'Back to Lists'}
        </Link>

        <h1 className="text-3xl md:text-4xl font-display font-black tracking-tight text-white mb-8">
          {isEditing ? 'Edit Custom List' : 'Create Custom List'}
        </h1>

        {error && (
          <div className="mb-6 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-8">
          {/* Metadata Card */}
          <div className={`${CARD_CLASS} p-6 sm:p-8 space-y-5`}>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
                List Title *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={100}
                placeholder="e.g., My Top 10 Sci-Fi Masterpieces"
                className={INPUT_CLASS}
                required
              />
              <p className="text-[11px] text-gray-500 mt-1 text-right">{title.length}/100</p>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
                Description
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={1000}
                rows={3}
                placeholder="Tell others what makes this collection special..."
                className={`${INPUT_CLASS} resize-none`}
              />
              <p className="text-[11px] text-gray-500 mt-1 text-right">{description.length}/1000</p>
            </div>

            <div className="flex flex-wrap gap-6 pt-2">
              <label className="inline-flex items-center gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="w-4 h-4 rounded accent-primary"
                />
                <span className="text-sm font-medium text-gray-200">
                  Public list (visible in community feed)
                </span>
              </label>

              <label className="inline-flex items-center gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isRanked}
                  onChange={(e) => setIsRanked(e.target.checked)}
                  className="w-4 h-4 rounded accent-primary"
                />
                <span className="text-sm font-medium text-gray-200">
                  Ranked list (#1, #2, #3...)
                </span>
              </label>
            </div>
          </div>

          {/* Search & Add Anime */}
          <div className={`${CARD_CLASS} p-6 sm:p-8`}>
            <h2 className="text-lg font-display font-bold text-white mb-4">Add Titles</h2>
            <div className="flex flex-col sm:flex-row gap-3 mb-5">
              <div className="relative flex-1">
                <MagnifyingGlassIcon className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSearch(e);
                    }
                  }}
                  placeholder="Search anime to add..."
                  className={`${INPUT_CLASS} pl-10`}
                />
              </div>
              <button
                type="button"
                onClick={handleSearch}
                disabled={searching}
                className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-sm font-semibold text-white transition-all disabled:opacity-50 shrink-0"
              >
                {searching ? 'Searching...' : 'Search'}
              </button>
            </div>

            {searchResults.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {searchResults.map((entry) => {
                  const malId = Number(entry.malId || entry.mal_id);
                  const isAdded = items.some((i) => i.malId === malId && !i.isManga);
                  const img = getImageUrl(entry);
                  return (
                    <div
                      key={malId}
                      className="flex items-center gap-3 p-2.5 rounded-xl bg-[#121524]/60 border border-white/[0.08]"
                    >
                      <div className="w-10 h-14 rounded-lg overflow-hidden bg-dark-300 shrink-0">
                        {img && (
                          <img src={img} alt={entry.title} className="w-full h-full object-cover" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-white truncate">
                          {entry.title || entry.titleEnglish}
                        </p>
                        <p className="text-xs text-gray-400">
                          {entry.year || entry.type || 'Anime'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAddItem(entry)}
                        disabled={isAdded}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shrink-0 ${
                          isAdded
                            ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 cursor-default'
                            : 'bg-primary/15 hover:bg-primary/25 border border-primary/35 text-primary'
                        }`}
                      >
                        {isAdded ? 'Added' : (
                          <>
                            <PlusIcon className="w-3.5 h-3.5" /> Add
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Current Items */}
          <div className={`${CARD_CLASS} p-6 sm:p-8`}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-display font-bold text-white">
                List Items ({items.length}/100)
              </h2>
            </div>

            {items.length === 0 ? (
              <p className="text-sm text-gray-400 py-8 text-center">
                No titles added yet. Use the search bar above to add anime to this list.
              </p>
            ) : (
              <div className="space-y-3">
                {items.map((item, idx) => (
                  <div
                    key={`${item.isManga ? 'm' : 'a'}-${item.malId}-${idx}`}
                    className="flex flex-col sm:flex-row gap-3 p-3.5 rounded-xl bg-[#121524]/60 border border-white/[0.08]"
                  >
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="w-7 text-center text-sm font-display font-bold text-gray-400">
                        {isRanked ? `#${idx + 1}` : idx + 1}
                      </span>
                      <div className="w-12 h-16 rounded-lg overflow-hidden bg-dark-300 shrink-0">
                        {item.imageUrl && (
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                    </div>

                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${
                            item.isManga
                              ? 'bg-purple-500/15 border-purple-500/30 text-purple-300'
                              : 'bg-primary/15 border-primary/30 text-primary'
                          }`}
                        >
                          {item.isManga ? 'Manga' : 'Anime'}
                        </span>
                        <span className="text-sm font-semibold text-white truncate">
                          {item.title}
                        </span>
                      </div>
                      <input
                        type="text"
                        value={item.note || ''}
                        onChange={(e) => handleNoteChange(idx, e.target.value)}
                        maxLength={500}
                        placeholder="Optional note about why this title is on the list..."
                        className="w-full bg-[#0C0E18]/70 border border-white/[0.08] text-gray-200 placeholder-gray-500 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-primary transition-all"
                      />
                    </div>

                    <div className="flex sm:flex-col items-center justify-end gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleMoveItem(idx, -1)}
                        disabled={idx === 0}
                        title="Move up"
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 disabled:opacity-30 transition-all"
                      >
                        <ArrowUpIcon className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveItem(idx, 1)}
                        disabled={idx === items.length - 1}
                        title="Move down"
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 disabled:opacity-30 transition-all"
                      >
                        <ArrowDownIcon className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        title="Remove"
                        className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 transition-all"
                      >
                        <TrashIcon className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3">
            <Link
              to={isEditing ? `/lists/${id}` : '/lists'}
              className="px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-semibold text-gray-200 transition-all"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-primary to-secondary text-white font-bold text-sm shadow-lg hover:shadow-glow-md hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:hover:scale-100"
            >
              {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Create List'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ListEditor;
