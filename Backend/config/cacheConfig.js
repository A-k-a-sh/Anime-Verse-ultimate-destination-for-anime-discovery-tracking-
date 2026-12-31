// Centralized cache version and TTL policy across Anime, Manga, and MediaExtrasCache.
// Bump the relevant version whenever transform/mapping logic changes so stale docs
// in both local MongoDB and Atlas auto-refresh lazily on next read.

const ANIME_META_VERSION = 1;
const MANGA_META_VERSION = 3; // Bumped for synonyms field + AniList-only negative ID namespacing
const EXTRAS_CACHE_VERSION = 2; // Bumped for Hentai isolation in fetchMangaExtras DB fallback

const ACTIVE_META_TTL_MS = 24 * 60 * 60 * 1000;        // 24h for airing/publishing/upcoming
const COMPLETED_META_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30d for completed titles
const ACTIVE_EXTRAS_TTL_MS = 24 * 60 * 60 * 1000;      // 24h for airing/publishing/upcoming
const COMPLETED_EXTRAS_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7d for completed titles
const RETRY_COOLDOWN_MS = 5 * 60 * 1000;               // 5m guard against hammering AniList

const isActiveAnimeStatus = (status = '') => {
  const s = String(status || '').toLowerCase();
  return (
    s === 'airing' ||
    s === 'currently airing' ||
    s === 'upcoming' ||
    s === 'not yet aired' ||
    s === 'not_yet_released'
  );
};

const isActiveMangaStatus = (status = '') => {
  const s = String(status || '').toLowerCase();
  return (
    s === 'publishing' ||
    s === 'releasing' ||
    s === 'upcoming' ||
    s === 'not yet published' ||
    s === 'not_yet_released'
  );
};

module.exports = {
  ANIME_META_VERSION,
  MANGA_META_VERSION,
  EXTRAS_CACHE_VERSION,
  ACTIVE_META_TTL_MS,
  COMPLETED_META_TTL_MS,
  ACTIVE_EXTRAS_TTL_MS,
  COMPLETED_EXTRAS_TTL_MS,
  RETRY_COOLDOWN_MS,
  isActiveAnimeStatus,
  isActiveMangaStatus
};
