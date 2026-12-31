const dns = require('dns').promises;
const net = require('net');
const { Readable } = require('stream');
const Manga = require('../models/Manga');
const MediaExtrasCache = require('../models/MediaExtrasCache');
const aniListApi = require('../utils/aniListApi');
const { resolveGenreName } = require('../utils/genreMap');
const escapeRegex = require('../utils/escapeRegex');
const mangaContentService = require('../services/mangaContentService');
const {
  MANGA_META_VERSION,
  EXTRAS_CACHE_VERSION,
  ACTIVE_META_TTL_MS,
  COMPLETED_META_TTL_MS,
  ACTIVE_EXTRAS_TTL_MS,
  COMPLETED_EXTRAS_TTL_MS,
  RETRY_COOLDOWN_MS,
  isActiveMangaStatus
} = require('../config/cacheConfig');

// Track recent background refresh attempts to avoid hammering AniList on repeated hits
const mangaRefreshCooldown = new Map();
const extrasRefreshCooldown = new Map();
const shouldAttemptBgRefresh = (map, key) => {
  const last = map.get(key) || 0;
  if (Date.now() - last < RETRY_COOLDOWN_MS) return false;
  map.set(key, Date.now());
  return true;
};

// Short-lived in-memory cache for text search responses (prevents StrictMode/repeat calls from draining AniList quota)
const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;
const SEARCH_CACHE_MAX_ENTRIES = 100;
const searchResponseCache = new Map();

const getCachedSearch = (key) => {
  const entry = searchResponseCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > SEARCH_CACHE_TTL_MS) {
    searchResponseCache.delete(key);
    return null;
  }
  return entry.payload;
};

const setCachedSearch = (key, payload) => {
  if (searchResponseCache.size >= SEARCH_CACHE_MAX_ENTRIES) {
    const oldestKey = searchResponseCache.keys().next().value;
    if (oldestKey) searchResponseCache.delete(oldestKey);
  }
  searchResponseCache.set(key, { timestamp: Date.now(), payload });
};

// @desc    Search manga (AniList-first for text queries, DB-first for browse)
// @route   GET /api/manga/search or GET /api/manga
// @access  Public
const searchManga = async (req, res, next) => {
  try {
    const { q, page = 1, limit = 25, type, status, order_by, sort, genre, genres, adult } = req.query;

    const parsedPage = Math.max(parseInt(page) || 1, 1);
    const parsedLimit = Math.min(Math.max(parseInt(limit) || 25, 1), 50);
    const skip = (parsedPage - 1) * parsedLimit;
    const trimmedQ = q && q.trim() ? q.trim() : '';
    const genreParam = genre || genres;
    const isHentaiGenre = Boolean(genreParam && (genreParam.toLowerCase().includes('hentai') || genreParam.trim() === '12'));
    const isAdultRequested = Boolean(adult === 'only_adult' || isHentaiGenre);
    // null tells aniListApi.searchManga to omit isAdult (return both safe + 18+ content)
    // On explicit text searches without an adult filter, omit isAdult so 18+ manga can be found by name.
    const isAdultFilter = adult === 'all'
      ? null
      : (isAdultRequested ? true : (trimmedQ && !adult ? null : false));
    const resolvedGenreParam = genreParam
      ? genreParam.split(',').map(resolveGenreName).filter(Boolean).join(',')
      : '';

    const filters = {
      page: parsedPage,
      limit: parsedLimit,
      type,
      status,
      order_by,
      sort,
      genre: resolvedGenreParam,
      isAdult: isAdultFilter
    };

    // Query AniList first (with 5-min in-memory cache + write-through upsert into MongoDB)
    // for both text searches and /manga browse filters so results match live AniList data.
    // Falls back to local MongoDB if AniList is unavailable.
    const cacheKey = JSON.stringify({
      q: trimmedQ.toLowerCase(),
      page: parsedPage,
      limit: parsedLimit,
      type: (type || '').toLowerCase(),
      status: (status || '').toLowerCase(),
      genre: resolvedGenreParam.toLowerCase(),
      order_by: order_by || '',
      sort: (sort || '').toLowerCase(),
      adult: adult || ''
    });

    const cachedPayload = getCachedSearch(cacheKey);
    if (cachedPayload) {
      return res.json(cachedPayload);
    }

    try {
      const result = await aniListApi.searchManga(trimmedQ, filters);
      const payload = {
        success: true,
        data: result.data || [],
        pagination: result.pagination || {
          last_visible_page: parsedPage,
          has_next_page: false,
          current_page: parsedPage,
          total_items: (result.data || []).length
        }
      };
      setCachedSearch(cacheKey, payload);
      return res.json(payload);
    } catch (apiError) {
      console.warn(`AniList manga search failed (q="${trimmedQ}", status="${status || ''}", type="${type || ''}"), falling back to MongoDB:`, apiError.message);
    }

    const query = {};

    if (trimmedQ) {
      const safeQ = escapeRegex(trimmedQ);
      query.$or = [
        { title: { $regex: safeQ, $options: 'i' } },
        { titleEnglish: { $regex: safeQ, $options: 'i' } },
        { titleRomaji: { $regex: safeQ, $options: 'i' } },
        { titleJapanese: { $regex: safeQ, $options: 'i' } }
      ];
    }

    if (status) {
      const s = status.toLowerCase();
      if (s === 'publishing' || s === 'releasing') {
        query.status = { $in: ['Publishing', 'Releasing'] };
      } else if (s === 'complete' || s === 'completed' || s === 'finished') {
        query.status = { $in: ['Completed', 'Finished'] };
      } else if (s === 'upcoming' || s === 'not yet published') {
        query.status = { $in: ['Upcoming', 'Not yet published'] };
      } else {
        query.status = new RegExp(`^${escapeRegex(status)}$`, 'i');
      }
    }

    if (type) {
      query.type = new RegExp(`^${escapeRegex(type)}$`, 'i');
    }

    if (genreParam) {
      const genreList = genreParam.split(',').map(resolveGenreName).filter(Boolean);
      if (genreList.length > 0) {
        query.genres = { $all: genreList.map(g => new RegExp(`^${escapeRegex(g)}$`, 'i')) };
      }
    } else if (adult === 'only_adult') {
      query.genres = { $in: [/^hentai$/i, /^ecchi$/i] };
    } else if (!isAdultRequested) {
      // Exclude adult/hentai content by default unless explicitly requested
      query.genres = { $nin: ['Hentai', 'hentai'] };
    }

    // Determine sort option
    let sortOption = {};
    const sortDirection = (sort && sort.toLowerCase() === 'asc') ? 1 : -1;

    if (order_by === 'popularity') {
      sortOption = { popularity: -1, score: -1 };
    } else if (order_by === 'score') {
      sortOption = { score: sortDirection, scoredBy: -1 };
    } else if (order_by === 'title') {
      sortOption = { title: sortDirection };
    } else if (order_by === 'start_date' || order_by === 'year') {
      sortOption = { 'published.from': sortDirection, score: -1 };
    } else {
      sortOption = { popularity: -1, score: -1 };
    }

    // 1. Query MongoDB first (Database-First: < 15ms)
    const total = await Manga.countDocuments(query);
    const results = await Manga.find(query)
      .sort(sortOption)
      .skip(skip)
      .limit(parsedLimit);

    if (results.length > 0) {
      const hasMoreInDb = (parsedPage * parsedLimit) < total;
      // Option A: If we've reached the end of cached DB results, keep has_next_page true (up to page 100)
      // so user can click "Load More" and dynamically expand cache from AniList
      const hasNextPage = hasMoreInDb || parsedPage < 100;

      return res.json({
        success: true,
        data: results,
        pagination: {
          last_visible_page: Math.ceil(total / parsedLimit) || 1,
          has_next_page: hasNextPage,
          current_page: parsedPage,
          total_items: total
        }
      });
    }

    // Fallback for hentai / adult manga when page results are empty
    if (isAdultRequested) {
      try {
        const hentaiMangaResult = await aniListApi.getHentaiManga(parsedPage, parsedLimit);
        if (hentaiMangaResult.data?.length > 0) {
          return res.json({
            success: true,
            data: hentaiMangaResult.data,
            pagination: hentaiMangaResult.pagination
          });
        }
      } catch (err) {
        console.error('Error fetching hentai manga from AniList:', err.message);
      }
    }

    // Fallback to MongoDB only — AniList was already attempted above.
    return res.json({
      success: true,
      data: [],
      pagination: {
        last_visible_page: 1,
        has_next_page: false,
        current_page: parsedPage,
        total_items: 0
      }
    });
  } catch (error) {
    console.error('Manga search error:', error.message);
    res.status(500).json({
      success: false,
      data: [],
      pagination: { last_visible_page: 1, has_next_page: false, current_page: 1 },
      message: process.env.NODE_ENV === 'production'
        ? 'Error occurred while searching manga.'
        : (error.message || 'Error occurred while searching manga.')
    });
  }
};

// @desc    Get manga by ID (Database-First)
// @route   GET /api/manga/:id
// @access  Public
const getMangaById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const malId = parseInt(id);

    if (isNaN(malId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid manga ID'
      });
    }

    // 1. Check MongoDB cache first (< 10ms)
    const manga = await Manga.findOne({ malId });
    if (manga) {
      // 1a. Version mismatch (e.g. Manga -> Manhwa mapping change): refresh inline so both localhost and Vercel update
      if ((manga.metaVersion || 0) < MANGA_META_VERSION) {
        try {
          const freshManga = await aniListApi.fetchMangaById(malId, true);
          if (freshManga) {
            return res.json({
              success: true,
              data: freshManga,
              cached: false,
              migrated: true
            });
          }
        } catch (refreshErr) {
          console.warn(`Inline metaVersion refresh failed for manga ${malId}, serving stale doc:`, refreshErr.message);
        }
      }

      res.json({
        success: true,
        data: manga,
        cached: true
      });

      // Background revalidation (SWR):
      //   - Active (publishing/upcoming): 24h TTL
      //   - Completed: 30d TTL so scores/ranks never stay frozen forever
      const isActive = isActiveMangaStatus(manga.status);
      const ttlMs = isActive ? ACTIVE_META_TTL_MS : COMPLETED_META_TTL_MS;
      const lastUpdatedTime = manga.lastUpdated ? new Date(manga.lastUpdated).getTime() : 0;
      const isStale = (Date.now() - lastUpdatedTime) > ttlMs;

      if (isStale && shouldAttemptBgRefresh(mangaRefreshCooldown, malId)) {
        aniListApi.fetchMangaById(malId, true).catch(err => {
          console.warn(`Background revalidation failed for manga ${malId}:`, err.message);
        });
      }
      return;
    }

    // 2. Fetch from AniList API and persist in MongoDB
    try {
      const freshManga = await aniListApi.fetchMangaById(malId);
      if (!freshManga) {
        return res.status(404).json({
          success: false,
          message: 'Manga not found'
        });
      }
      return res.json({
        success: true,
        data: freshManga
      });
    } catch (apiError) {
      console.error(`AniList fetch error for manga ${malId}:`, apiError.message);
      return res.status(502).json({
        success: false,
        message: 'Unable to fetch manga details from external provider.'
      });
    }
  } catch (error) {
    next(error);
  }
};

// @desc    Get manga pictures
// @route   GET /api/manga/:id/pictures
// @access  Public
const getMangaPictures = async (req, res, next) => {
  try {
    const { id } = req.params;
    const pictures = await aniListApi.getMangaPictures(id);

    res.json({
      success: true,
      data: pictures
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get manga characters
// @route   GET /api/manga/:id/characters
// @access  Public
const getMangaCharacters = async (req, res, next) => {
  try {
    const { id } = req.params;
    const characters = await aniListApi.getMangaCharacters(id);

    res.json({
      success: true,
      data: characters
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get batched manga extras (characters, pictures, recommendations, relations)
//          from MongoDB cache with SWR refresh & 1 single AniList GraphQL query on miss/stale
// @route   GET /api/manga/:id/extras
// @access  Public
const getMangaExtras = async (req, res, next) => {
  try {
    const malId = parseInt(req.params.id);
    if (isNaN(malId)) {
      return res.status(400).json({ success: false, message: 'Invalid manga ID' });
    }

    const cached = await MediaExtrasCache.findOne({ mediaType: 'manga', malId }).lean();
    if (cached) {
      if ((cached.cacheVersion || 0) < EXTRAS_CACHE_VERSION) {
        try {
          const fresh = await aniListApi.fetchMangaExtras(malId);
          if (fresh) {
            return res.json({ success: true, data: fresh, cached: false, migrated: true });
          }
        } catch (refreshErr) {
          console.warn(`Inline extras cacheVersion refresh failed for manga ${malId}, serving stale doc:`, refreshErr.message);
        }
      }

      res.json({ success: true, data: cached, cached: true });

      const manga = await Manga.findOne({ malId }).select('status').lean();
      const ttl = isActiveMangaStatus(manga?.status) ? ACTIVE_EXTRAS_TTL_MS : COMPLETED_EXTRAS_TTL_MS;
      const age = Date.now() - new Date(cached.updatedAt || 0).getTime();

      if (age > ttl && shouldAttemptBgRefresh(extrasRefreshCooldown, malId)) {
        aniListApi.fetchMangaExtras(malId).catch((err) => {
          console.warn(`Background extras refresh failed for manga ${malId}:`, err.message);
        });
      }
      return;
    }

    const fresh = await aniListApi.fetchMangaExtras(malId);
    if (!fresh) {
      return res.status(404).json({ success: false, message: 'Manga extras not found' });
    }
    return res.json({ success: true, data: fresh, cached: false });
  } catch (error) {
    const status = error.statusCode === 429 ? 429 : 502;
    console.error(`Error fetching extras for manga ${req.params.id}:`, error.message);
    return res.status(status).json({
      success: false,
      code: status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
      message: status === 429
        ? 'AniList rate limit reached. Please retry in a moment.'
        : 'Unable to load manga extras right now.'
    });
  }
};

// @desc    Get manga relations (same-type prequels, sequels, side stories, spin-offs)
// @route   GET /api/manga/:id/relations
// @access  Public
const RELATIONS_CACHE_TTL_MS = 60 * 60 * 1000;
const getMangaRelations = async (req, res, next) => {
  try {
    const { id } = req.params;
    const cacheKey = `relations:${id}`;
    const cached = getCachedFeed(cacheKey, RELATIONS_CACHE_TTL_MS);
    if (cached) return res.json(cached);

    const relations = await aniListApi.getMangaRelations(id);
    const payload = { success: true, data: relations };
    setCachedFeed(cacheKey, payload);
    res.json(payload);
  } catch (error) {
    console.error(`❌ Error fetching relations for manga ${req.params.id}:`, error.message);
    res.json({
      success: true,
      data: [],
      message: 'Relations temporarily unavailable'
    });
  }
};

// @desc    Get manga recommendations
// @route   GET /api/manga/:id/recommendations
// @access  Public
const getMangaRecommendations = async (req, res, next) => {
  try {
    const { id } = req.params;
    const recommendations = await aniListApi.getMangaRecommendations(id);

    res.json({
      success: true,
      data: recommendations
    });
  } catch (error) {
    console.error(`❌ Error fetching recommendations for manga ${req.params.id}:`, error.message);
    res.json({
      success: true,
      data: [],
      message: 'Recommendations temporarily unavailable'
    });
  }
};

const FEED_CACHE_TTL_MS = 15 * 60 * 1000;
const TOP_CACHE_TTL_MS = 30 * 60 * 1000;
const feedResponseCache = new Map();

const getCachedFeed = (key, ttlMs = FEED_CACHE_TTL_MS) => {
  const entry = feedResponseCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > ttlMs) {
    feedResponseCache.delete(key);
    return null;
  }
  return entry.payload;
};

const setCachedFeed = (key, payload) => {
  if (feedResponseCache.size >= 50) {
    const oldestKey = feedResponseCache.keys().next().value;
    if (oldestKey) feedResponseCache.delete(oldestKey);
  }
  feedResponseCache.set(key, { timestamp: Date.now(), payload });
};

// @desc    Get top manga (AniList-first with 30m cache & DB fallback)
// @route   GET /api/manga/top
// @access  Public
const getTopManga = async (req, res, next) => {
  try {
    const { page = 1, limit = 25, refresh } = req.query;
    const parsedLimit = Math.min(Math.max(parseInt(limit) || 25, 1), 50);
    const parsedPage = Math.max(parseInt(page) || 1, 1);
    const skip = (parsedPage - 1) * parsedLimit;
    const cacheKey = `top:${parsedPage}:${parsedLimit}`;

    if (!refresh) {
      const cachedPayload = getCachedFeed(cacheKey, TOP_CACHE_TTL_MS);
      if (cachedPayload) {
        return res.json(cachedPayload);
      }
    }

    // Fetch fresh rankings from AniList (overwrites legacy Jikan decimal scores via upsert)
    try {
      const result = await aniListApi.getTopManga(parsedPage, parsedLimit);
      const payload = {
        success: true,
        data: result.data,
        pagination: result.pagination,
        cached: false
      };
      setCachedFeed(cacheKey, payload);
      return res.json(payload);
    } catch (apiError) {
      console.error('AniList getTopManga error, falling back to MongoDB:', apiError.message);
      const baseQuery = { score: { $gt: 0 }, genres: { $nin: ['Hentai', 'hentai'] } };
      const total = await Manga.countDocuments(baseQuery);
      const cached = await Manga.find(baseQuery)
        .sort({ score: -1, scoredBy: -1, popularity: -1 })
        .skip(skip)
        .limit(parsedLimit);

      if (cached.length > 0) {
        return res.json({
          success: true,
          data: cached,
          pagination: {
            last_visible_page: Math.ceil(total / parsedLimit) || 1,
            has_next_page: (parsedPage * parsedLimit) < total,
            current_page: parsedPage,
            total_items: total
          },
          cached: true
        });
      }
      return res.json({
        success: true,
        data: [],
        pagination: { last_visible_page: 1, has_next_page: false }
      });
    }
  } catch (error) {
    console.error('Error fetching top manga:', error.message);
    res.json({
      success: true,
      data: [],
      pagination: { last_visible_page: 1, has_next_page: false },
      message: 'Top manga temporarily unavailable.'
    });
  }
};

// @desc    Get trending manga from AniList (15m cache & DB fallback)
// @route   GET /api/manga/trending
// @access  Public
const getTrendingManga = async (req, res, next) => {
  try {
    const { page = 1, limit = 12, refresh } = req.query;
    const parsedLimit = Math.min(Math.max(parseInt(limit) || 12, 1), 50);
    const parsedPage = Math.max(parseInt(page) || 1, 1);
    const skip = (parsedPage - 1) * parsedLimit;
    const cacheKey = `trending:${parsedPage}:${parsedLimit}`;

    if (!refresh) {
      const cachedPayload = getCachedFeed(cacheKey, FEED_CACHE_TTL_MS);
      if (cachedPayload) {
        return res.json(cachedPayload);
      }
    }

    try {
      const result = await aniListApi.getTrendingManga(parsedPage, parsedLimit);
      const payload = {
        success: true,
        data: result.data,
        pagination: result.pagination,
        cached: false
      };
      setCachedFeed(cacheKey, payload);
      return res.json(payload);
    } catch (apiError) {
      console.error('AniList getTrendingManga error, falling back to MongoDB:', apiError.message);
      const baseQuery = { score: { $gt: 0 }, genres: { $nin: ['Hentai', 'hentai'] } };
      const cached = await Manga.find(baseQuery)
        .sort({ popularity: -1, score: -1 })
        .skip(skip)
        .limit(parsedLimit);

      return res.json({
        success: true,
        data: cached,
        pagination: {
          last_visible_page: parsedPage,
          has_next_page: cached.length === parsedLimit,
          current_page: parsedPage
        },
        cached: true
      });
    }
  } catch (error) {
    console.error('Error fetching trending manga:', error.message);
    res.json({
      success: true,
      data: [],
      pagination: { last_visible_page: 1, has_next_page: false },
      message: 'Trending manga temporarily unavailable.'
    });
  }
};

// @desc    Get random manga
// @route   GET /api/manga/random
// @access  Public
const getRandomManga = async (req, res, next) => {
  try {
    const manga = await aniListApi.getRandomManga();

    res.json({
      success: true,
      data: manga
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get chapters list for a manga (Database-First Waterfall)
// @route   GET /api/manga/:id/chapters
// @access  Public
const getMangaChapters = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { title } = req.query;
    const malId = parseInt(id);

    // Avoid scraping wrong chapters (e.g. title collisions) for unreleased manga
    if (!isNaN(malId)) {
      const cachedManga = await Manga.findOne({ malId }).select('status');
      const statusLower = (cachedManga?.status || '').toLowerCase();
      if (
        statusLower === 'upcoming' ||
        statusLower === 'not yet published' ||
        statusLower === 'not_yet_released'
      ) {
        return res.json({
          success: true,
          data: {
            malId,
            provider: 'none',
            totalChapters: 0,
            chapters: [],
            upcoming: true
          }
        });
      }
    }

    const chaptersData = await mangaContentService.getChapters(id, title);

    res.json({
      success: true,
      data: chaptersData
    });
  } catch (error) {
    console.error('getMangaChapters error:', error.message);
    res.status(error.message.includes('not found') ? 404 : 500).json({
      success: false,
      message: error.message || 'Failed to fetch manga chapters'
    });
  }
};

// @desc    Get pages for a specific manga chapter (Database-First 7-day TTL Cache)
// @route   GET /api/manga/:id/chapter/:chapterNumber
// @access  Public
const getChapterPages = async (req, res, next) => {
  try {
    const { id, chapterNumber } = req.params;
    const { title } = req.query;

    const pagesData = await mangaContentService.getChapterPages(id, chapterNumber, title);

    res.json({
      success: true,
      data: pagesData
    });
  } catch (error) {
    console.error('getChapterPages error:', error.message);
    res.status(error.message.includes('not found') ? 404 : 500).json({
      success: false,
      message: error.message || 'Failed to fetch chapter pages'
    });
  }
};

// Concurrency Limiter Queue for upstream CDN image fetching
class ConcurrencyLimiter {
  constructor(concurrency = 15) {
    this.concurrency = concurrency;
    this.running = 0;
    this.queue = [];
  }

  run(task, isCancelledCheck) {
    return new Promise((resolve, reject) => {
      this.queue.push({ task, resolve, reject, isCancelledCheck });
      this.next();
    });
  }

  next() {
    if (this.running >= this.concurrency || this.queue.length === 0) {
      return;
    }

    const { task, resolve, reject, isCancelledCheck } = this.queue.shift();

    if (isCancelledCheck && isCancelledCheck()) {
      // Client disconnected before proxy slot was allocated
      reject(new Error('Client aborted'));
      this.next();
      return;
    }

    this.running++;

    task()
      .then(resolve)
      .catch(reject)
      .finally(() => {
        this.running--;
        this.next();
      });
  }
}

const cdnLimiter = new ConcurrencyLimiter(6);

const ALLOWED_MANGA_CDN_SUFFIXES = [
  'mangadex.org',
  'mangadex.network',
  'mangapill.com',
  'readdetectiveconan.com',
  'planeptune.us',
  'lowee.us',
  'weebcentral.com',
  'mangakatana.com',
  'nhentai.net',
  'hentaiera.com',
  'manhwa18.cc',
  'manhwa18.com',
  'manhwa18.net',
  'pornwa.us'
];

const MAX_PROXY_REDIRECTS = 3;
const MAX_PROXY_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB cap per proxied manga page

const isAllowedCdnHostname = (hostname) => {
  if (!hostname || typeof hostname !== 'string') return false;
  const normalized = hostname.toLowerCase().replace(/\.$/, '');
  return ALLOWED_MANGA_CDN_SUFFIXES.some(
    (suffix) => normalized === suffix || normalized.endsWith(`.${suffix}`)
  );
};

const isPrivateOrReservedIpv4 = (ip) => {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC 1918
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 192 && b === 168) return true; // RFC 1918
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true; // multicast & reserved
  return false;
};

const isPrivateOrReservedIp = (ip) => {
  if (!ip || typeof ip !== 'string') return true;
  const clean = ip.toLowerCase();
  const family = net.isIP(clean);
  if (family === 4) {
    return isPrivateOrReservedIpv4(clean);
  }
  if (family === 6) {
    if (clean === '::' || clean === '::1') return true;
    if (clean.startsWith('::ffff:')) {
      const mapped = clean.slice(7);
      if (net.isIP(mapped) === 4) {
        return isPrivateOrReservedIpv4(mapped);
      }
      return true;
    }
    if (/^(fc|fd)/.test(clean)) return true; // unique local
    if (/^fe[89ab]/.test(clean)) return true; // link-local
    if (clean.startsWith('ff')) return true; // multicast
    if (clean.startsWith('2001:db8:')) return true; // documentation
    return false;
  }
  return true;
};

const getTrustedRefererForHost = (hostname) => {
  const normalized = (hostname || '').toLowerCase();
  if (normalized === 'mangadex.org' || normalized.endsWith('.mangadex.org') || normalized.endsWith('.mangadex.network')) {
    return 'https://mangadex.org/';
  }
  if (normalized === 'mangakatana.com' || normalized.endsWith('.mangakatana.com')) {
    return 'https://mangakatana.com/';
  }
  if (normalized === 'nhentai.net' || normalized.endsWith('.nhentai.net')) {
    return 'https://nhentai.net/';
  }
  if (normalized === 'hentaiera.com' || normalized.endsWith('.hentaiera.com')) {
    return 'https://hentaiera.com/';
  }
  if (normalized === 'manhwa18.cc' || normalized.endsWith('.manhwa18.cc')) {
    return 'https://manhwa18.cc/';
  }
  if (
    normalized === 'manhwa18.com' ||
    normalized.endsWith('.manhwa18.com') ||
    normalized === 'manhwa18.net' ||
    normalized.endsWith('.manhwa18.net') ||
    normalized === 'pornwa.us' ||
    normalized.endsWith('.pornwa.us')
  ) {
    return 'https://manhwa18.com/';
  }
  if (
    normalized === 'planeptune.us' ||
    normalized.endsWith('.planeptune.us') ||
    normalized === 'lowee.us' ||
    normalized.endsWith('.lowee.us') ||
    normalized === 'weebcentral.com' ||
    normalized.endsWith('.weebcentral.com')
  ) {
    return 'https://weebcentral.com/';
  }
  return 'https://mangapill.com/';
};

const validateMangaImageUrl = async (rawUrl) => {
  let parsedUrl;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return { ok: false, status: 400, message: 'Invalid URL format' };
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    return { ok: false, status: 400, message: 'Invalid URL protocol' };
  }

  if (parsedUrl.username || parsedUrl.password) {
    return { ok: false, status: 400, message: 'URL credentials are not allowed' };
  }

  const hostname = parsedUrl.hostname.toLowerCase();
  if (net.isIP(hostname)) {
    return { ok: false, status: 403, message: 'Direct IP addresses are not allowed' };
  }

  if (!isAllowedCdnHostname(hostname)) {
    return { ok: false, status: 403, message: 'Image host is not in the allowed CDN list' };
  }

  let addresses;
  try {
    addresses = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    return { ok: false, status: 502, message: 'Failed to resolve image host' };
  }

  if (!addresses || addresses.length === 0) {
    return { ok: false, status: 502, message: 'No DNS records found for image host' };
  }

  for (const entry of addresses) {
    if (isPrivateOrReservedIp(entry.address)) {
      return { ok: false, status: 403, message: 'Resolved IP address is not allowed' };
    }
  }

  return { ok: true, parsedUrl };
};

// @desc    Zero-storage streaming proxy for protected manga CDN images
// @route   GET /api/manga/proxy-image
// @access  Public
const proxyMangaImage = async (req, res, next) => {
  try {
    const { url } = req.query;

    if (!url || typeof url !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Image URL is required'
      });
    }

    // SSRF check: enforce protocol, CDN hostname allowlist, and non-private resolved IPs
    const initialValidation = await validateMangaImageUrl(url);
    if (!initialValidation.ok) {
      return res.status(initialValidation.status).json({
        success: false,
        message: initialValidation.message
      });
    }

    // Wrap upstream fetch & streaming in cdnLimiter (max 6 parallel upstream connections)
    await cdnLimiter.run(
      () =>
        new Promise(async (resolveTask, rejectTask) => {
          let taskDone = false;
          const finish = (err) => {
            if (!taskDone) {
              taskDone = true;
              if (err) rejectTask(err);
              else resolveTask();
            }
          };

          // If client disconnects or completes streaming, release slot immediately
          req.on('close', () => finish());
          res.on('finish', () => finish());
          res.on('error', finish);

          try {
            let currentUrl = initialValidation.parsedUrl;
            let upstreamResponse = null;
            let redirects = 0;

            while (true) {
              let attempts = 0;
              const maxAttempts = 2;

              while (attempts < maxAttempts) {
                attempts++;
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 12000);

                try {
                  upstreamResponse = await fetch(currentUrl.toString(), {
                    signal: controller.signal,
                    redirect: 'manual',
                    headers: {
                      'User-Agent':
                        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                      'Referer': getTrustedRefererForHost(currentUrl.hostname),
                      'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8'
                    }
                  });
                  clearTimeout(timeoutId);

                  // If upstream CDN throttled with 429 or 503, pause and retry once
                  if ((upstreamResponse.status === 429 || upstreamResponse.status === 503) && attempts < maxAttempts) {
                    console.warn(`[ProxyLimiter] Upstream CDN returned ${upstreamResponse.status} for ${currentUrl.hostname}, retrying in 400ms...`);
                    await new Promise((r) => setTimeout(r, 400));
                    continue;
                  }

                  break;
                } catch (fetchErr) {
                  clearTimeout(timeoutId);
                  if (attempts < maxAttempts) {
                    await new Promise((r) => setTimeout(r, 400));
                    continue;
                  }
                  throw fetchErr;
                }
              }

              // Revalidate redirects against allowlist and DNS IP checks
              if (upstreamResponse && upstreamResponse.status >= 300 && upstreamResponse.status < 400) {
                const location = upstreamResponse.headers.get('location');
                if (!location || redirects >= MAX_PROXY_REDIRECTS) {
                  if (!res.headersSent) {
                    res.status(502).send('Too many or invalid upstream redirects');
                  }
                  return finish();
                }

                let nextUrlStr;
                try {
                  nextUrlStr = new URL(location, currentUrl).toString();
                } catch {
                  if (!res.headersSent) {
                    res.status(502).send('Invalid upstream redirect location');
                  }
                  return finish();
                }

                const redirectValidation = await validateMangaImageUrl(nextUrlStr);
                if (!redirectValidation.ok) {
                  if (!res.headersSent) {
                    res.status(redirectValidation.status).json({
                      success: false,
                      message: redirectValidation.message
                    });
                  }
                  return finish();
                }

                currentUrl = redirectValidation.parsedUrl;
                redirects++;
                continue;
              }

              break;
            }

            if (!upstreamResponse || !upstreamResponse.ok) {
              const status = upstreamResponse ? upstreamResponse.status : 502;
              if (!res.headersSent) {
                res.status(status).send('Upstream CDN image error');
              }
              return finish();
            }

            const rawContentType = upstreamResponse.headers.get('content-type');
            const currentHost = currentUrl.hostname.toLowerCase();
            const isOctetOrMissing =
              !rawContentType || rawContentType.toLowerCase().includes('application/octet-stream');
            const contentType =
              isOctetOrMissing && (currentHost === 'mangakatana.com' || currentHost.endsWith('.mangakatana.com'))
                ? 'image/jpeg'
                : rawContentType || 'image/jpeg';
            const contentLengthHeader = upstreamResponse.headers.get('content-length');
            const parsedLength = contentLengthHeader ? parseInt(contentLengthHeader, 10) : NaN;

            if (Number.isFinite(parsedLength) && parsedLength > MAX_PROXY_IMAGE_BYTES) {
              if (upstreamResponse.body) {
                upstreamResponse.body.cancel().catch(() => {});
              }
              if (!res.headersSent) {
                res.status(413).send('Upstream image exceeds maximum allowed size');
              }
              return finish();
            }

            if (!upstreamResponse.body) {
              if (!res.headersSent) {
                res.status(502).send('Empty upstream image response');
              }
              return finish();
            }

            if (!res.headersSent) {
              res.setHeader('Content-Type', contentType);
              if (Number.isFinite(parsedLength) && parsedLength > 0) {
                res.setHeader('Content-Length', parsedLength);
              }
              res.setHeader('Cache-Control', 'public, max-age=604800, immutable'); // 7 days browser cache
            }

            const stream = Readable.fromWeb(upstreamResponse.body);
            let transferredBytes = 0;

            const onClose = () => {
              if (!stream.destroyed) {
                stream.destroy();
              }
              finish();
            };
            req.once('close', onClose);

            stream.on('data', (chunk) => {
              transferredBytes += chunk.length;
              if (transferredBytes > MAX_PROXY_IMAGE_BYTES) {
                stream.destroy(new Error('Image size cap exceeded'));
                if (!res.writableEnded) {
                  res.destroy();
                }
                return;
              }
              if (!res.writableEnded) {
                const canContinue = res.write(chunk);
                if (!canContinue) {
                  stream.pause();
                  res.once('drain', () => stream.resume());
                }
              }
            });

            stream.on('end', () => {
              req.off('close', onClose);
              if (!res.writableEnded) {
                res.end();
              }
              finish();
            });

            stream.on('error', () => {
              req.off('close', onClose);
              if (!res.writableEnded) {
                res.destroy();
              }
              finish();
            });
          } catch (taskErr) {
            finish(taskErr);
          }
        }),
      () => req.destroyed || res.writableEnded
    );
  } catch (error) {
    if (error.message === 'Client aborted') {
      return;
    }
    if (error.name === 'AbortError') {
      if (!res.headersSent) res.status(504).send('Image fetch timed out');
      return;
    }
    console.error('proxyMangaImage error:', error.message);
    if (!res.headersSent) {
      res.status(500).send('Failed to proxy manga image');
    }
  }
};

// @desc    Force refresh manga metadata (and extras) from AniList (Admin only)
// @route   POST /api/manga/:id/refresh
// @access  Private (Admin)
const refreshMangaById = async (req, res) => {
  try {
    const malId = parseInt(req.params.id, 10);
    if (isNaN(malId)) {
      return res.status(400).json({ success: false, message: 'Invalid manga ID' });
    }

    const includeExtras = req.query.extras !== 'false';
    const freshManga = await aniListApi.fetchMangaById(malId, true);
    if (!freshManga) {
      return res.status(404).json({ success: false, message: 'Manga not found on AniList' });
    }

    let freshExtras = null;
    if (includeExtras) {
      freshExtras = await aniListApi.fetchMangaExtras(malId);
    }

    return res.json({
      success: true,
      data: freshManga,
      extras: freshExtras,
      refreshedAt: new Date().toISOString()
    });
  } catch (error) {
    const status = error.statusCode === 429 ? 429 : 502;
    console.error(`Admin refresh failed for manga ${req.params.id}:`, error.message);
    return res.status(status).json({
      success: false,
      code: status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
      message: status === 429
        ? 'AniList rate limit reached. Please retry in a moment.'
        : 'Unable to refresh manga metadata from AniList.'
    });
  }
};

// @desc    Clear chapter caches & re-resolve chapters from live providers (Admin only)
// @route   POST /api/manga/:id/refresh-chapters
// @access  Private (Admin)
const refreshMangaChapters = async (req, res) => {
  try {
    const malId = parseInt(req.params.id, 10);
    if (isNaN(malId)) {
      return res.status(400).json({ success: false, message: 'Invalid manga ID' });
    }

    const cleared = await mangaContentService.clearChapterCaches(malId);
    const mangaDoc = await Manga.findOne({ malId }, 'title titleEnglish').lean();
    const providedTitle = req.body?.title || mangaDoc?.title || mangaDoc?.titleEnglish || null;
    const freshIndex = await mangaContentService.getChapters(malId, providedTitle, { forceRefresh: true });

    return res.json({
      success: true,
      cleared,
      data: freshIndex,
      refreshedAt: new Date().toISOString()
    });
  } catch (error) {
    console.error(`Admin chapter refresh failed for manga ${req.params.id}:`, error.message);
    return res.status(502).json({
      success: false,
      message: error.message || 'Unable to refresh manga chapters right now.'
    });
  }
};

module.exports = {
  searchManga,
  getMangaById,
  refreshMangaById,
  refreshMangaChapters,
  getMangaPictures,
  getMangaCharacters,
  getMangaRecommendations,
  getMangaRelations,
  getMangaExtras,
  getTopManga,
  getTrendingManga,
  getRandomManga,
  getMangaChapters,
  getChapterPages,
  proxyMangaImage
};
