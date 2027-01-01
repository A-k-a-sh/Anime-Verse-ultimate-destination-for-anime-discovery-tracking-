import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { listService } from '../services/listService';
import { animeService } from '../services/animeService';
import { mangaService } from '../services/mangaService';
import Loader from '../components/Loader';
import {
  ArrowLeftIcon,
  ArrowUpIcon,
  ArrowDownIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';

const INPUT_CLASS =
  'w-full bg-[#141417] border border-white/[0.08] text-[#f4f4f5] placeholder-[#8c8c96] rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-white/25 transition-colors';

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

  const [searchType, setSearchType] = useState('anime');
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const searchRequestIdRef = useRef(0);
  const debounceTimerRef = useRef(null);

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

  const runSearch = useCallback(async (rawQuery, type) => {
    const q = rawQuery.trim();
    if (!q) {
      setSearchResults([]);
      setSearchError('');
      setHasSearched(false);
      setSearching(false);
      return;
    }

    const requestId = ++searchRequestIdRef.current;

    try {
      setSearching(true);
      setSearchError('');

      const res =
        type === 'manga'
          ? await mangaService.search(q, { limit: 8 })
          : await animeService.search(q, { limit: 8 });

      if (requestId !== searchRequestIdRef.current) return;

      if (res?.success === false) {
        setSearchResults([]);
        setSearchError(res.error || res.message || `Failed to search ${type}.`);
      } else {
        setSearchResults(Array.isArray(res?.data) ? res.data : []);
      }
      setHasSearched(true);
    } catch (err) {
      if (requestId !== searchRequestIdRef.current) return;
      console.error('Search failed:', err);
      setSearchResults([]);
      setSearchError(
        err?.response?.data?.message || `Failed to search ${type}. Please try again.`
      );
      setHasSearched(true);
    } finally {
      if (requestId === searchRequestIdRef.current) {
        setSearching(false);
      }
    }
  }, []);

  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    const q = searchTerm.trim();
    if (!q || q.length < 2) {
      searchRequestIdRef.current += 1;
      setSearchResults([]);
      setSearchError('');
      setHasSearched(false);
      setSearching(false);
      return;
    }

    debounceTimerRef.current = setTimeout(() => {
      runSearch(q, searchType);
    }, 350);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [searchTerm, searchType, runSearch]);

  const handleSearch = (e) => {
    e?.preventDefault();
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    const q = searchTerm.trim();
    if (!q) return;
    runSearch(q, searchType);
  };

  const handleSearchTypeChange = (nextType) => {
    if (nextType === searchType) return;
    searchRequestIdRef.current += 1;
    setSearchType(nextType);
    setSearchResults([]);
    setSearchError('');
    setHasSearched(false);
    setSearching(false);
  };

  const handleAddItem = (entry, forceIsManga) => {
    const malId = Number(entry?.malId ?? entry?.mal_id);
    if (!Number.isInteger(malId) || malId === 0) return;

    const isManga =
      forceIsManga !== undefined ? Boolean(forceIsManga) : Boolean(entry?.isManga);
    const exists = items.some(
      (i) => i.malId === malId && Boolean(i.isManga) === isManga
    );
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
        title:
          entry.title ||
          entry.titleEnglish ||
          entry.title_english ||
          `${isManga ? 'Manga' : 'Anime'} #${malId}`,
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
    <div className="min-h-screen bg-[#0d0d0f] pt-6 sm:pt-8 pb-24">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <Link
          to={isEditing ? `/lists/${id}` : '/lists'}
          className="inline-flex items-center gap-1.5 text-sm text-[#8c8c96] hover:text-[#f4f4f5] mb-6 transition-colors"
        >
          <ArrowLeftIcon className="w-4 h-4" />
          <span>{isEditing ? 'Back to list' : 'Back to lists'}</span>
        </Link>

        <h1 className="text-3xl font-semibold tracking-tight text-[#f4f4f5] mb-8">
          {isEditing ? 'Edit list' : 'Create list'}
        </h1>

        {error && (
          <div className="mb-6 px-4 py-3 rounded-lg bg-[#19191d] border border-[#ff6b6b]/30 text-[#f4f4f5] text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-10">
          {/* Metadata */}
          <section className="space-y-5">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="list-title" className="text-xs text-[#8c8c96]">
                  Title
                </label>
                <span className="text-xs font-mono tabular-nums text-[#8c8c96]">
                  {title.length}/100
                </span>
              </div>
              <input
                id="list-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={100}
                placeholder="Top 10 sci-fi anime"
                className={INPUT_CLASS}
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="list-description" className="text-xs text-[#8c8c96]">
                  Description (optional)
                </label>
                <span className="text-xs font-mono tabular-nums text-[#8c8c96]">
                  {description.length}/1000
                </span>
              </div>
              <textarea
                id="list-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={1000}
                rows={3}
                placeholder="What connects the titles in this list?"
                className={`${INPUT_CLASS} resize-none`}
              />
            </div>

            <div className="flex flex-wrap gap-6 pt-1">
              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#ff6b6b]"
                />
                <span className="text-sm text-[#d4d4d9]">Public list</span>
              </label>

              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isRanked}
                  onChange={(e) => setIsRanked(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#ff6b6b]"
                />
                <span className="text-sm text-[#d4d4d9]">Ranked order (#1, #2, #3)</span>
              </label>
            </div>
          </section>

          {/* Search & add titles */}
          <section className="pt-8 border-t border-white/[0.08]">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
              <h2 className="text-lg font-medium text-[#f4f4f5]">Add titles</h2>
              <div className="flex items-center gap-5 border-b border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => handleSearchTypeChange('anime')}
                  className={`relative pb-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    searchType === 'anime'
                      ? 'text-[#f4f4f5]'
                      : 'text-[#8c8c96] hover:text-[#d4d4d9]'
                  }`}
                >
                  Anime
                  {searchType === 'anime' && (
                    <span className="absolute inset-x-0 bottom-[-1px] h-[2px] bg-[#ff6b6b] rounded-full" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleSearchTypeChange('manga')}
                  className={`relative pb-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    searchType === 'manga'
                      ? 'text-[#f4f4f5]'
                      : 'text-[#8c8c96] hover:text-[#d4d4d9]'
                  }`}
                >
                  Manga
                  {searchType === 'manga' && (
                    <span className="absolute inset-x-0 bottom-[-1px] h-[2px] bg-[#a78bfa] rounded-full" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 mb-5">
              <div className="relative flex-1">
                <MagnifyingGlassIcon className="w-4 h-4 text-[#8c8c96] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                  placeholder={`Search ${searchType} to add`}
                  className={`${INPUT_CLASS} pl-10 pr-9`}
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#8c8c96] hover:text-[#f4f4f5] transition-colors cursor-pointer"
                  >
                    <XMarkIcon className="w-4 h-4" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={handleSearch}
                disabled={searching || !searchTerm.trim()}
                className="px-4 py-2.5 rounded-lg bg-[#19191d] hover:bg-[#232329] text-sm font-medium text-[#f4f4f5] transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
              >
                {searching ? 'Searching…' : 'Search'}
              </button>
            </div>

            {searching && (
              <div className="flex items-center justify-center gap-2 py-6 text-sm text-[#8c8c96]">
                <span className="w-4 h-4 border-2 border-white/15 border-t-[#f4f4f5] rounded-full animate-spin" />
                <span>Searching {searchType}…</span>
              </div>
            )}

            {!searching && searchError && (
              <p className="text-sm text-[#ff6b6b] py-2">{searchError}</p>
            )}

            {!searching && !searchError && hasSearched && searchResults.length === 0 && (
              <p className="text-sm text-[#8c8c96] py-6 text-center">
                No {searchType} found for &ldquo;{searchTerm.trim()}&rdquo;.
              </p>
            )}

            {!searching && !searchError && searchResults.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {searchResults.map((entry) => {
                  const malId = Number(entry.malId ?? entry.mal_id);
                  if (!Number.isInteger(malId) || malId === 0) return null;
                  const entryIsManga = searchType === 'manga';
                  const isAdded = items.some(
                    (i) => i.malId === malId && Boolean(i.isManga) === entryIsManga
                  );
                  const img = getImageUrl(entry);
                  const displayTitle =
                    entry.title || entry.titleEnglish || entry.title_english;
                  return (
                    <div
                      key={`${searchType}-${malId}`}
                      className="flex items-center gap-3 p-2.5 rounded-lg bg-[#141417]"
                    >
                      <div className="w-10 h-14 rounded overflow-hidden bg-[#19191d] shrink-0">
                        {img && (
                          <img
                            src={img}
                            alt={displayTitle}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-[#f4f4f5] truncate">
                          {displayTitle}
                        </p>
                        <p className="text-xs text-[#8c8c96] tabular-nums">
                          {entry.year || entry.type || (entryIsManga ? 'Manga' : 'Anime')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAddItem(entry, entryIsManga)}
                        disabled={isAdded}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-medium transition-colors shrink-0 ${
                          isAdded
                            ? 'text-[#6ee7b7] cursor-default'
                            : 'bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] cursor-pointer'
                        }`}
                      >
                        {isAdded ? (
                          'Added'
                        ) : (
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
          </section>

          {/* Items list */}
          <section className="pt-8 border-t border-white/[0.08]">
            <div className="flex items-baseline justify-between mb-4">
              <h2 className="text-lg font-medium text-[#f4f4f5]">Items</h2>
              <span className="text-xs font-mono tabular-nums text-[#8c8c96]">
                {items.length}/100
              </span>
            </div>

            {items.length === 0 ? (
              <p className="text-sm text-[#8c8c96] py-8 text-center">
                No titles added yet. Search above to start building your list.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {items.map((item, idx) => (
                  <div
                    key={`${item.isManga ? 'm' : 'a'}-${item.malId}-${idx}`}
                    className="py-4 flex flex-col sm:flex-row gap-3"
                  >
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="w-7 text-right text-xs font-mono tabular-nums text-[#8c8c96]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="w-11 h-16 rounded overflow-hidden bg-[#19191d] shrink-0">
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
                          className={`text-xs font-medium ${
                            item.isManga ? 'text-[#a78bfa]' : 'text-[#8c8c96]'
                          }`}
                        >
                          {item.isManga ? 'Manga' : 'Anime'}
                        </span>
                        <span className="text-[#5a5a63]">·</span>
                        <span className="text-sm font-medium text-[#f4f4f5] truncate">
                          {item.title}
                        </span>
                      </div>
                      <input
                        type="text"
                        value={item.note || ''}
                        onChange={(e) => handleNoteChange(idx, e.target.value)}
                        maxLength={500}
                        placeholder="Optional note"
                        className="w-full bg-[#141417] border border-white/[0.08] text-[#d4d4d9] placeholder-[#8c8c96] rounded-md px-3 py-1.5 text-xs focus:outline-none focus:border-white/25 transition-colors"
                      />
                    </div>

                    <div className="flex sm:flex-col items-center justify-end gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleMoveItem(idx, -1)}
                        disabled={idx === 0}
                        aria-label="Move up"
                        className="p-1.5 rounded-md text-[#8c8c96] hover:text-[#f4f4f5] hover:bg-[#19191d] disabled:opacity-25 transition-colors cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowUpIcon className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveItem(idx, 1)}
                        disabled={idx === items.length - 1}
                        aria-label="Move down"
                        className="p-1.5 rounded-md text-[#8c8c96] hover:text-[#f4f4f5] hover:bg-[#19191d] disabled:opacity-25 transition-colors cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowDownIcon className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        aria-label="Remove item"
                        className="p-1.5 rounded-md text-[#8c8c96] hover:text-[#ff6b6b] hover:bg-[#19191d] transition-colors cursor-pointer"
                      >
                        <TrashIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/[0.08]">
            <Link
              to={isEditing ? `/lists/${id}` : '/lists'}
              className="px-4 py-2 rounded-lg text-sm font-medium text-[#b4b4bc] hover:text-[#f4f4f5] transition-colors"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-[#f4f4f5] hover:bg-white text-[#0d0d0f] font-medium text-sm transition-colors disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving…' : isEditing ? 'Save changes' : 'Create list'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ListEditor;
