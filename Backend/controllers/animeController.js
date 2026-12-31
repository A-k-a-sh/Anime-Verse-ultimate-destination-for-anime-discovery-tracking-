const Anime = require('../models/Anime');
const Watchlist = require('../models/Watchlist');
const MediaExtrasCache = require('../models/MediaExtrasCache');
const aniListApi = require('../utils/aniListApi');
const { resolveGenreName } = require('../utils/genreMap');
const escapeRegex = require('../utils/escapeRegex');
const {
  ANIME_META_VERSION,
  EXTRAS_CACHE_VERSION,
  ACTIVE_META_TTL_MS,
  COMPLETED_META_TTL_MS,
  ACTIVE_EXTRAS_TTL_MS,
  COMPLETED_EXTRAS_TTL_MS,
  RETRY_COOLDOWN_MS,
  isActiveAnimeStatus
} = require('../config/cacheConfig');

// Track recent background refresh attempts to avoid hammering AniList on repeated hits
const animeRefreshCooldown = new Map();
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

// @desc    Get all anime with filters and pagination
// @route   GET /api/anime
// @access  Public
const getAllAnime = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 20,
      genre,
      year,
      season,
      status,
      sort = 'score_desc',
      search
    } = req.query;

    // Build query
    const query = {};
    
    if (genre) {
      const genres = genre.split(',').map(resolveGenreName).filter(Boolean);
      query.genres = { $in: genres.map(g => new RegExp(`^${escapeRegex(g.trim())}$`, 'i')) };
    }
    
    if (year) query.year = parseInt(year);
    if (season) query.season = season.toLowerCase();
    if (status) {
      const s = status.toLowerCase();
      if (s === 'airing' || s === 'currently airing') {
        query.status = { $in: ['Airing', 'Currently Airing'] };
      } else if (s === 'complete' || s === 'completed' || s === 'finished airing') {
        query.status = { $in: ['Completed', 'Finished Airing'] };
      } else if (s === 'upcoming' || s === 'not yet aired') {
        query.status = { $in: ['Upcoming', 'Not yet aired'] };
      } else {
        query.status = new RegExp(`^${escapeRegex(status)}$`, 'i');
      }
    }
    if (search) {
      const safeSearch = escapeRegex(search);
      query.$or = [
        { title: { $regex: safeSearch, $options: 'i' } },
        { titleEnglish: { $regex: safeSearch, $options: 'i' } },
        { titleJapanese: { $regex: safeSearch, $options: 'i' } }
      ];
    }

    // Determine sort
    let sortOption = {};
    switch (sort) {
      case 'score_desc':
        sortOption = { score: -1, scoredBy: -1 };
        break;
      case 'score_asc':
        sortOption = { score: 1 };
        break;
      case 'title_asc':
        sortOption = { title: 1 };
        break;
      case 'year_desc':
        sortOption = { year: -1, score: -1 };
        break;
      default:
        sortOption = { score: -1, scoredBy: -1 };
    }

    const parsedPage = Math.max(parseInt(page) || 1, 1);
    const parsedLimit = Math.min(Math.max(parseInt(limit) || 20, 1), 100);
    const skip = (parsedPage - 1) * parsedLimit;
    const total = await Anime.countDocuments(query);
    const anime = await Anime.find(query)
      .sort(sortOption)
      .skip(skip)
      .limit(parsedLimit);

    if (anime.length > 0) {
      const hasNextPage = (parsedPage * parsedLimit < total) || parsedPage < 100;
      return res.json({
        success: true,
        data: anime,
        pagination: {
          currentPage: parsedPage,
          totalPages: Math.ceil(total / parsedLimit) || 1,
          totalResults: total,
          hasNextPage,
          hasPrevPage: parsedPage > 1,
          last_visible_page: Math.ceil(total / parsedLimit) || 1,
          current_page: parsedPage,
          has_next_page: hasNextPage
        }
      });
    }

    // Fallback to AniList getTopAnime on page exhaustion
    try {
      const topResult = await aniListApi.getTopAnime(parsedPage, parsedLimit);
      return res.json({
        success: true,
        data: topResult.data,
        pagination: topResult.pagination
      });
    } catch (apiErr) {
      console.error('AniList getTopAnime fallback error:', apiErr.message);
    }

    res.json({
      success: true,
      data: [],
      pagination: {
        currentPage: parsedPage,
        totalPages: Math.ceil(total / parsedLimit) || 1,
        totalResults: total,
        hasNextPage: false,
        hasPrevPage: parsedPage > 1,
        last_visible_page: 1,
        current_page: parsedPage,
        has_next_page: false
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Search anime
// @route   GET /api/anime/search
// @access  Public
const searchAnime = async (req, res, next) => {
  try {
    const { q, page = 1, limit = 25, type, status, rating, genre, genres, order_by, sort } = req.query;

    const parsedPage = Math.max(parseInt(page) || 1, 1);
    const parsedLimit = Math.min(Math.max(parseInt(limit) || 25, 1), 100);
    const skip = (parsedPage - 1) * parsedLimit;
    const trimmedQ = q && q.trim() ? q.trim() : '';
    const genreParam = genre || genres;
    const resolvedGenreParam = genreParam
      ? genreParam.split(',').map(resolveGenreName).filter(Boolean).join(',')
      : '';

    const isRxRating = Boolean(rating && (rating.toLowerCase() === 'rx' || rating.toLowerCase().includes('hentai')));
    const isHentaiGenre = Boolean(resolvedGenreParam && resolvedGenreParam.toLowerCase().split(',').some((g) => g.trim() === 'hentai'));
    const isAdultRequested = isRxRating || isHentaiGenre;
    const isLegacyAgeRating = Boolean(rating && !isRxRating);
    // On explicit text searches without a rating/Hentai filter, omit isAdult (null) so 18+ titles can be found by name.
    // On browse (empty q), default to isAdult: false so feeds stay safe unless Hentai/Rx is explicitly selected.
    const isAdultFilter = isAdultRequested ? true : (trimmedQ && !rating ? null : false);

    const filters = {
      page: parsedPage,
      limit: parsedLimit,
      type,
      status,
      rating,
      isAdult: isAdultFilter,
      genre: resolvedGenreParam,
      order_by,
      sort
    };

    // Query AniList first (with 5-min in-memory cache + write-through upsert into MongoDB)
    // so both text searches and /browse filters (status=airing, type=movie, sort=popularity, etc.)
    // return complete, up-to-date data. Falls back to MongoDB on API error.
    // Legacy MAL age ratings (g/pg/pg13/r17/r) have no AniList equivalent, so those stay on MongoDB.
    if (!isLegacyAgeRating) {
      const cacheKey = JSON.stringify({
        q: trimmedQ.toLowerCase(),
        page: parsedPage,
        limit: parsedLimit,
        type: (type || '').toLowerCase(),
        status: (status || '').toLowerCase(),
        rating: (rating || '').toLowerCase(),
        genre: resolvedGenreParam.toLowerCase(),
        order_by: order_by || '',
        sort: (sort || '').toLowerCase()
      });

      const cachedPayload = getCachedSearch(cacheKey);
      if (cachedPayload) {
        return res.json(cachedPayload);
      }

      try {
        const result = await aniListApi.searchAnime(trimmedQ, filters);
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
        console.warn(`AniList search failed (q="${trimmedQ}", status="${status || ''}", type="${type || ''}"), falling back to MongoDB:`, apiError.message);
      }
    }

    // Build MongoDB query
    const query = {};
    const andConditions = [];

    if (trimmedQ) {
      const safeQ = escapeRegex(trimmedQ);
      andConditions.push({
        $or: [
          { title: { $regex: safeQ, $options: 'i' } },
          { titleEnglish: { $regex: safeQ, $options: 'i' } },
          { titleRomaji: { $regex: safeQ, $options: 'i' } },
          { titleJapanese: { $regex: safeQ, $options: 'i' } }
        ]
      });
    }

    if (status) {
      const s = status.toLowerCase();
      if (s === 'airing' || s === 'currently airing') {
        query.status = { $in: ['Airing', 'Currently Airing'] };
      } else if (s === 'complete' || s === 'completed' || s === 'finished airing') {
        query.status = { $in: ['Completed', 'Finished Airing'] };
      } else if (s === 'upcoming' || s === 'not yet aired') {
        query.status = { $in: ['Upcoming', 'Not yet aired'] };
      } else {
        query.status = new RegExp(`^${escapeRegex(status)}$`, 'i');
      }
    }

    if (genreParam) {
      const genreList = genreParam.split(',').map(resolveGenreName).filter(Boolean);
      if (genreList.length > 0) {
        query.genres = { $all: genreList.map(g => new RegExp(`^${escapeRegex(g)}$`, 'i')) };
      }
    }

    if (type) {
      // Note: AniList transformAnimeData stores media.format (TV, MOVIE, OVA, etc.) in rating
      query.rating = new RegExp(`^${escapeRegex(type.trim())}$`, 'i');
    }

    if (rating) {
      if (isRxRating) {
        andConditions.push({
          $or: [
            { rating: { $regex: 'rx', $options: 'i' } },
            { genres: { $regex: 'hentai', $options: 'i' } }
          ]
        });
      } else {
        query.rating = { $regex: `^${escapeRegex(rating.trim())}\\b`, $options: 'i' };
      }
    }

    if (andConditions.length > 0) {
      query.$and = andConditions;
    }

    // Determine sort option
    let sortOption = {};
    const sortDirection = (sort && sort.toLowerCase() === 'asc') ? 1 : -1;

    if (order_by === 'popularity') {
      sortOption = { popularity: sortDirection, score: -1 };
    } else if (order_by === 'score') {
      sortOption = { score: sortDirection, scoredBy: -1 };
    } else if (order_by === 'title') {
      sortOption = { title: sortDirection };
    } else if (order_by === 'start_date' || order_by === 'year') {
      sortOption = { 'aired.from': sortDirection, year: sortDirection, score: -1 };
    } else if (order_by === 'end_date') {
      sortOption = { 'aired.to': sortDirection, year: sortDirection, score: -1 };
    } else {
      sortOption = { score: -1, scoredBy: -1 };
    }

    // Query MongoDB first - always prioritize database
    const total = await Anime.countDocuments(query);
    const results = await Anime.find(query)
      .sort(sortOption)
      .skip(skip)
      .limit(parsedLimit);

    // If results found in MongoDB, return immediately (<15ms)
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

    // Fallback for hentai / Rx when page results are empty in DB
    if (rating && (rating.toLowerCase() === 'rx' || rating.toLowerCase().includes('hentai'))) {
      try {
        const hentaiResult = await aniListApi.getHentaiAnime(parsedPage, parsedLimit);
        if (hentaiResult.data?.length > 0) {
          return res.json({
            success: true,
            data: hentaiResult.data,
            pagination: hentaiResult.pagination
          });
        }
      } catch (err) {
        console.error('Error fetching hentai from AniList:', err.message);
      }
    }

    // Avoid double-calling AniList when we already tried AniList-first above
    if (isLegacyAgeRating) {
      try {
        const result = await aniListApi.searchAnime('', filters);
        return res.json({
          success: true,
          data: result.data || [],
          pagination: result.pagination || {
            last_visible_page: parsedPage,
            has_next_page: false,
            current_page: parsedPage,
            total_items: 0
          }
        });
      } catch (apiError) {
        console.error('AniList API fallback error for browse:', apiError.message);
      }
    }

    // If query returned 0 items from DB and AniList fallback failed/empty, return empty results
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
    console.error('Search error:', error.message);
    res.status(500).json({
      success: false,
      data: [],
      pagination: { last_visible_page: 1, has_next_page: false, current_page: 1 },
      message: process.env.NODE_ENV === 'production'
        ? 'Error occurred while searching anime.'
        : (error.message || 'Error occurred while searching anime.')
    });
  }
};

// @desc    Get anime by ID
// @route   GET /api/anime/:id
// @access  Public
const getAnimeById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const malId = parseInt(id);

    if (isNaN(malId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid anime ID'
      });
    }

    // 1. Check MongoDB cache first (Instant return: < 10ms)
    let anime = await Anime.findOne({ malId });
    if (anime) {
      // 1a. Version mismatch (e.g. schema/mapping change): refresh inline so both localhost and Vercel get fresh data
      if ((anime.metaVersion || 0) < ANIME_META_VERSION) {
        try {
          const freshAnime = await aniListApi.fetchAnimeById(malId, true);
          if (freshAnime) {
            return res.json({ success: true, data: freshAnime, cached: false, migrated: true });
          }
        } catch (refreshErr) {
          console.warn(`Inline metaVersion refresh failed for anime ${malId}, serving stale doc:`, refreshErr.message);
        }
      }

      // Return immediately - 0 waiting for AniList
      res.json({ success: true, data: anime, cached: true });

      // 2. Background revalidation (Non-blocking Stale-While-Revalidate)
      //    - Active (airing/upcoming): 24h TTL (+ nextAiringEpisode expiry check)
      //    - Completed: 30d TTL so scores/ranks never stay frozen forever
      const statusLower = (anime.status || '').toLowerCase();
      const isAiring = statusLower === 'airing' || statusLower === 'currently airing';
      const isActive = isActiveAnimeStatus(anime.status);
      const ttlMs = isActive ? ACTIVE_META_TTL_MS : COMPLETED_META_TTL_MS;
      const lastUpdatedTime = anime.lastUpdated ? new Date(anime.lastUpdated).getTime() : 0;
      const ageMs = Date.now() - lastUpdatedTime;
      const isStale = ageMs > ttlMs;
      const airingAt = anime.nextAiringEpisode?.airingAt;
      const nextAiringExpired = isAiring && Number.isFinite(airingAt) && airingAt <= Math.floor(Date.now() / 1000);
      const missingNextAiring = isAiring && !airingAt;
      const recentlyChecked = ageMs <= RETRY_COOLDOWN_MS;

      if ((isStale || ((missingNextAiring || nextAiringExpired) && !recentlyChecked)) && shouldAttemptBgRefresh(animeRefreshCooldown, malId)) {
        aniListApi.fetchAnimeById(malId, true).catch(err => {
          console.warn(`Background revalidation failed for ${malId}:`, err.message);
        });
      }
      return;
    }

    // 3. Cache Miss (anime not in DB yet)
    try {
      const freshAnime = await aniListApi.fetchAnimeById(malId);
      if (!freshAnime) {
        return res.status(404).json({
          success: false,
          message: 'Anime not found'
        });
      }
      return res.json({ success: true, data: freshAnime });
    } catch (apiError) {
      console.error(`AniList API fetch error for anime ${malId}:`, apiError.message);
      if (apiError.response?.status === 404) {
        return res.status(404).json({
          success: false,
          message: 'Anime not found'
        });
      }
      return res.status(502).json({
        success: false,
        message: 'Unable to fetch anime details from external provider.'
      });
    }
  } catch (error) {
    if (error.response?.status === 404) {
      return res.status(404).json({
        success: false,
        message: 'Anime not found'
      });
    }
    next(error);
  }
};

// @desc    Get anime pictures
// @route   GET /api/anime/:id/pictures
// @access  Public
const getAnimePictures = async (req, res, next) => {
  try {
    const { id } = req.params;
    const pictures = await aniListApi.getAnimePictures(id);

    res.json({
      success: true,
      data: pictures
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get anime characters
// @route   GET /api/anime/:id/characters
// @access  Public
const getAnimeCharacters = async (req, res, next) => {
  try {
    const { id } = req.params;
    const characters = await aniListApi.getAnimeCharacters(id);

    res.json({
      success: true,
      data: characters
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get anime staff
// @route   GET /api/anime/:id/staff
// @access  Public
const getAnimeStaff = async (req, res, next) => {
  try {
    const { id } = req.params;
    const staff = await aniListApi.getAnimeStaff(id);

    res.json({
      success: true,
      data: staff
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get anime episodes
// @route   GET /api/anime/:id/episodes
// @access  Public
const getAnimeEpisodes = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { page = 1 } = req.query;
    
    const result = await aniListApi.getAnimeEpisodes(id, page);

    res.json({
      success: true,
      data: result.data,
      pagination: result.pagination
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get batched anime extras (characters, staff, pictures, reviews, recommendations, relations)
//          from MongoDB cache with SWR refresh & 1 single AniList GraphQL query on miss/stale
// @route   GET /api/anime/:id/extras
// @access  Public
const getAnimeExtras = async (req, res, next) => {
  try {
    const malId = parseInt(req.params.id);
    if (isNaN(malId)) {
      return res.status(400).json({ success: false, message: 'Invalid anime ID' });
    }

    const cached = await MediaExtrasCache.findOne({ mediaType: 'anime', malId }).lean();
    if (cached) {
      if ((cached.cacheVersion || 0) < EXTRAS_CACHE_VERSION) {
        try {
          const fresh = await aniListApi.fetchAnimeExtras(malId);
          if (fresh) {
            return res.json({ success: true, data: fresh, cached: false, migrated: true });
          }
        } catch (refreshErr) {
          console.warn(`Inline extras cacheVersion refresh failed for anime ${malId}, serving stale doc:`, refreshErr.message);
        }
      }

      res.json({ success: true, data: cached, cached: true });

      const anime = await Anime.findOne({ malId }).select('status').lean();
      const ttl = isActiveAnimeStatus(anime?.status) ? ACTIVE_EXTRAS_TTL_MS : COMPLETED_EXTRAS_TTL_MS;
      const age = Date.now() - new Date(cached.updatedAt || 0).getTime();

      if (age > ttl && shouldAttemptBgRefresh(extrasRefreshCooldown, malId)) {
        aniListApi.fetchAnimeExtras(malId).catch((err) => {
          console.warn(`Background extras refresh failed for anime ${malId}:`, err.message);
        });
      }
      return;
    }

    const fresh = await aniListApi.fetchAnimeExtras(malId);
    if (!fresh) {
      return res.status(404).json({ success: false, message: 'Anime extras not found' });
    }
    return res.json({ success: true, data: fresh, cached: false });
  } catch (error) {
    const status = error.statusCode === 429 ? 429 : 502;
    console.error(`Error fetching extras for anime ${req.params.id}:`, error.message);
    return res.status(status).json({
      success: false,
      code: status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
      message: status === 429
        ? 'AniList rate limit reached. Please retry in a moment.'
        : 'Unable to load anime extras right now.'
    });
  }
};

// @desc    Get anime relations (same-type seasons, prequels, sequels, side stories)
// @route   GET /api/anime/:id/relations
// @access  Public
const RELATIONS_CACHE_TTL_MS = 60 * 60 * 1000;
const getAnimeRelations = async (req, res, next) => {
  try {
    const { id } = req.params;
    const cacheKey = `relations:${id}`;
    const cached = getCachedFeed(cacheKey, RELATIONS_CACHE_TTL_MS);
    if (cached) return res.json(cached);

    const relations = await aniListApi.getAnimeRelations(id);
    const payload = { success: true, data: relations };
    setCachedFeed(cacheKey, payload);
    res.json(payload);
  } catch (error) {
    console.error(`❌ Error fetching relations for anime ${req.params.id}:`, error.message);
    res.json({
      success: true,
      data: [],
      message: 'Relations temporarily unavailable'
    });
  }
};

// @desc    Get personalized anime recommendations based on user's watchlist genre affinity
// @route   GET /api/anime/recommendations/for-me
// @access  Private
const getPersonalizedRecommendations = async (req, res, next) => {
  try {
    const parsedPage = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const parsedLimit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 50);
    const skip = (parsedPage - 1) * parsedLimit;

    const watchlistItems = await Watchlist.find({
      userId: req.user._id,
      isManga: false
    }).lean();

    const buildPagination = (total) => {
      const totalPages = Math.ceil(total / parsedLimit) || 1;
      const hasNextPage = parsedPage * parsedLimit < total;
      return {
        current_page: parsedPage,
        last_visible_page: totalPages,
        has_next_page: hasNextPage,
        total_items: total,
        currentPage: parsedPage,
        totalPages,
        hasNextPage
      };
    };

    const fallbackToTopRated = async () => {
      const query = { score: { $gt: 0 } };
      const total = await Anime.countDocuments(query);
      const data = await Anime.find(query)
        .sort({ score: -1, scoredBy: -1 })
        .skip(skip)
        .limit(parsedLimit)
        .lean();

      return res.json({
        success: true,
        data,
        topGenres: [],
        personalized: false,
        pagination: buildPagination(total)
      });
    };

    if (!watchlistItems.length) {
      return fallbackToTopRated();
    }

    const trackedMalIds = watchlistItems.map((item) => item.malId).filter((id) => typeof id === 'number');

    // Look up cached Anime docs for any watchlist entries missing genres in animeData
    const missingGenreIds = watchlistItems
      .filter((item) => !Array.isArray(item.animeData?.genres) || item.animeData.genres.length === 0)
      .map((item) => item.malId)
      .filter((id) => typeof id === 'number');

    const genresByMalId = new Map();
    if (missingGenreIds.length > 0) {
      const cachedDocs = await Anime.find({ malId: { $in: missingGenreIds } })
        .select('malId genres')
        .lean();
      for (const doc of cachedDocs) {
        if (Array.isArray(doc.genres) && doc.genres.length > 0) {
          genresByMalId.set(doc.malId, doc.genres);
        }
      }
    }

    // Weight genres: +3 favorite, +2 rating >= 8, +1 otherwise
    const genreWeights = new Map();
    for (const item of watchlistItems) {
      const genres = (Array.isArray(item.animeData?.genres) && item.animeData.genres.length > 0)
        ? item.animeData.genres
        : (genresByMalId.get(item.malId) || []);

      if (!genres.length) continue;

      let weight = 1;
      if (item.isFavorite) {
        weight = 3;
      } else if (item.userRating !== null && item.userRating !== undefined && item.userRating >= 8) {
        weight = 2;
      }

      for (const rawGenre of genres) {
        const genre = typeof rawGenre === 'string' ? rawGenre.trim() : '';
        if (!genre) continue;
        genreWeights.set(genre, (genreWeights.get(genre) || 0) + weight);
      }
    }

    const topGenres = Array.from(genreWeights.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 5)
      .map(([genre]) => genre);

    if (!topGenres.length) {
      return fallbackToTopRated();
    }

    const matchStage = {
      malId: { $nin: trackedMalIds },
      genres: { $in: topGenres }
    };

    const total = await Anime.countDocuments(matchStage);
    if (total === 0) {
      return fallbackToTopRated();
    }

    const data = await Anime.aggregate([
      { $match: matchStage },
      {
        $addFields: {
          genreOverlap: {
            $size: {
              $setIntersection: [{ $ifNull: ['$genres', []] }, topGenres]
            }
          }
        }
      },
      {
        $sort: {
          genreOverlap: -1,
          score: -1,
          scoredBy: -1
        }
      },
      { $skip: skip },
      { $limit: parsedLimit }
    ]);

    return res.json({
      success: true,
      data,
      topGenres,
      personalized: true,
      pagination: buildPagination(total)
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get anime recommendations
// @route   GET /api/anime/:id/recommendations
// @access  Public
const getAnimeRecommendations = async (req, res, next) => {
  try {
    const { id } = req.params;
    const recommendations = await aniListApi.getAnimeRecommendations(id);

    res.json({
      success: true,
      data: recommendations
    });
  } catch (error) {
    console.error(`❌ Error fetching recommendations for anime ${req.params.id}:`, error.message);
    res.json({
      success: true,
      data: [],
      message: 'Recommendations temporarily unavailable'
    });
  }
};

// @desc    Get anime reviews from MAL / AniList
// @route   GET /api/anime/:id/reviews
// @access  Public
const getAnimeReviews = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { page = 1 } = req.query;
    
    const result = await aniListApi.getAnimeReviews(id, page);

    res.json({
      success: true,
      data: result.data,
      pagination: result.pagination
    });
  } catch (error) {
    console.error(`❌ Error fetching reviews for anime ${req.params.id}:`, error.message);
    res.json({
      success: true,
      data: [],
      pagination: { last_visible_page: 1, has_next_page: false },
      message: 'Reviews temporarily unavailable'
    });
  }
};

// @desc    Get seasonal anime (AniList-first with 15m cache & DB fallback)
// @route   GET /api/anime/seasonal/:year/:season
// @access  Public
const getSeasonalAnime = async (req, res, next) => {
  try {
    const { year, season } = req.params;
    const { page = 1, limit = 25, refresh } = req.query;
    const parsedYear = parseInt(year);
    const parsedPage = Math.max(parseInt(page) || 1, 1);
    const parsedLimit = Math.min(Math.max(parseInt(limit) || 25, 1), 50);
    const skip = (parsedPage - 1) * parsedLimit;
    const s = (season || 'winter').toLowerCase();
    const cacheKey = `seasonal:${parsedYear}:${s}:${parsedPage}:${parsedLimit}`;

    if (!refresh) {
      const cachedPayload = getCachedFeed(cacheKey, FEED_CACHE_TTL_MS);
      if (cachedPayload) {
        return res.json(cachedPayload);
      }
    }

    try {
      const result = await aniListApi.getSeasonalAnime(parsedYear, s, parsedPage, parsedLimit);
      const payload = {
        success: true,
        data: result.data,
        pagination: result.pagination,
        cached: false
      };
      setCachedFeed(cacheKey, payload);
      return res.json(payload);
    } catch (apiError) {
      console.error(`AniList seasonal fetch failed for ${parsedYear}/${s}, falling back to MongoDB:`, apiError.message);
      const cached = await Anime.find({
        year: parsedYear,
        season: s
      }).sort({ popularity: -1, score: -1 }).skip(skip).limit(parsedLimit);

      return res.json({
        success: true,
        data: cached,
        pagination: {
          has_next_page: cached.length === parsedLimit,
          current_page: parsedPage,
          total_items: cached.length
        },
        cached: true,
        message: 'Showing cached results due to API unavailability'
      });
    }
  } catch (error) {
    console.error('Error fetching seasonal anime:', error.message);
    res.json({
      success: true,
      data: [],
      pagination: { last_visible_page: 1, has_next_page: false },
      message: 'Seasonal anime temporarily unavailable. Please try again in a moment.'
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

// @desc    Get top anime (AniList-first with 30m cache & DB fallback)
// @route   GET /api/anime/top
// @access  Public
const getTopAnime = async (req, res, next) => {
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
      const result = await aniListApi.getTopAnime(parsedPage, parsedLimit);
      const payload = {
        success: true,
        data: result.data,
        pagination: result.pagination,
        cached: false
      };
      setCachedFeed(cacheKey, payload);
      return res.json(payload);
    } catch (apiError) {
      console.error('API error in getTopAnime, falling back to MongoDB:', apiError.message);
      const total = await Anime.countDocuments({ score: { $gt: 0 } });
      const cached = await Anime.find({ score: { $gt: 0 } })
        .sort({ score: -1, scoredBy: -1 })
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
          cached: true,
          message: 'Showing cached results due to API unavailability'
        });
      }
      throw apiError;
    }
  } catch (error) {
    console.error('Error fetching top anime:', error.message);
    res.json({
      success: true,
      data: [],
      pagination: { last_visible_page: 1, has_next_page: false },
      message: 'Top anime temporarily unavailable. Please try again in a moment.'
    });
  }
};

// @desc    Get trending anime from AniList (15m cache & DB fallback)
// @route   GET /api/anime/trending
// @access  Public
const getTrendingAnime = async (req, res, next) => {
  try {
    const { page = 1, limit = 15, refresh } = req.query;
    const parsedLimit = Math.min(Math.max(parseInt(limit) || 15, 1), 50);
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
      const result = await aniListApi.getTrendingAnime(parsedPage, parsedLimit);
      const payload = {
        success: true,
        data: result.data,
        pagination: result.pagination,
        cached: false
      };
      setCachedFeed(cacheKey, payload);
      return res.json(payload);
    } catch (apiError) {
      console.error('API error in getTrendingAnime, falling back to MongoDB:', apiError.message);
      const cached = await Anime.find({ score: { $gt: 0 } })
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
        cached: true,
        message: 'Showing cached results due to API unavailability'
      });
    }
  } catch (error) {
    console.error('Error fetching trending anime:', error.message);
    res.json({
      success: true,
      data: [],
      pagination: { last_visible_page: 1, has_next_page: false },
      message: 'Trending anime temporarily unavailable.'
    });
  }
};

// @desc    Get currently airing anime from AniList (15m cache & DB fallback)
// @route   GET /api/anime/airing
// @access  Public
const getAiringAnime = async (req, res, next) => {
  try {
    const { page = 1, limit = 18, refresh } = req.query;
    const parsedLimit = Math.min(Math.max(parseInt(limit) || 18, 1), 50);
    const parsedPage = Math.max(parseInt(page) || 1, 1);
    const skip = (parsedPage - 1) * parsedLimit;
    const cacheKey = `airing:${parsedPage}:${parsedLimit}`;

    if (!refresh) {
      const cachedPayload = getCachedFeed(cacheKey, FEED_CACHE_TTL_MS);
      if (cachedPayload) {
        return res.json(cachedPayload);
      }
    }

    try {
      const result = await aniListApi.getAiringAnime(parsedPage, parsedLimit);
      const payload = {
        success: true,
        data: result.data,
        pagination: result.pagination,
        cached: false
      };
      setCachedFeed(cacheKey, payload);
      return res.json(payload);
    } catch (apiError) {
      console.error('API error in getAiringAnime, falling back to MongoDB:', apiError.message);
      const cached = await Anime.find({ status: { $in: ['Airing', 'Currently Airing'] } })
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
        cached: true,
        message: 'Showing cached results due to API unavailability'
      });
    }
  } catch (error) {
    console.error('Error fetching airing anime:', error.message);
    res.json({
      success: true,
      data: [],
      pagination: { last_visible_page: 1, has_next_page: false },
      message: 'Airing anime temporarily unavailable.'
    });
  }
};

// @desc    Get random anime
// @route   GET /api/anime/random
// @access  Public
const getRandomAnime = async (req, res, next) => {
  try {
    const anime = await aniListApi.getRandomAnime();

    res.json({
      success: true,
      data: anime
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Sync currently airing anime episodes and scores (Cron / Automation)
// @route   POST /api/anime/sync-airing
// @access  Private (Admin or CRON_SECRET)
const syncAiringAnime = async (req, res, next) => {
  try {
    const { pages = 2 } = req.query;
    const targetPages = Math.min(Math.max(parseInt(pages) || 2, 1), 5);
    const { updatedCount } = await aniListApi.syncCurrentlyAiring(targetPages);

    res.json({
      success: true,
      message: `Successfully synchronized ${updatedCount} currently airing anime titles.`,
      updatedCount,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error in syncAiringAnime:', error.message);
    res.status(500).json({
      success: false,
      message: 'Failed to sync currently airing anime.',
      ...(process.env.NODE_ENV !== 'production' ? { error: error.message } : {})
    });
  }
};

// @desc    Force refresh anime metadata (and extras) from AniList (Admin only)
// @route   POST /api/anime/:id/refresh
// @access  Private (Admin)
const refreshAnimeById = async (req, res) => {
  try {
    const malId = parseInt(req.params.id, 10);
    if (isNaN(malId)) {
      return res.status(400).json({ success: false, message: 'Invalid anime ID' });
    }

    const includeExtras = req.query.extras !== 'false';
    const freshAnime = await aniListApi.fetchAnimeById(malId, true);
    if (!freshAnime) {
      return res.status(404).json({ success: false, message: 'Anime not found on AniList' });
    }

    let freshExtras = null;
    if (includeExtras) {
      freshExtras = await aniListApi.fetchAnimeExtras(malId);
    }

    return res.json({
      success: true,
      data: freshAnime,
      extras: freshExtras,
      refreshedAt: new Date().toISOString()
    });
  } catch (error) {
    const status = error.statusCode === 429 ? 429 : 502;
    console.error(`Admin refresh failed for anime ${req.params.id}:`, error.message);
    return res.status(status).json({
      success: false,
      code: status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
      message: status === 429
        ? 'AniList rate limit reached. Please retry in a moment.'
        : 'Unable to refresh anime metadata from AniList.'
    });
  }
};

module.exports = {
  getAllAnime,
  searchAnime,
  getAnimeById,
  refreshAnimeById,
  getAnimePictures,
  getAnimeCharacters,
  getAnimeStaff,
  getAnimeEpisodes,
  getPersonalizedRecommendations,
  getAnimeRecommendations,
  getAnimeRelations,
  getAnimeExtras,
  getAnimeReviews,
  getSeasonalAnime,
  getTopAnime,
  getTrendingAnime,
  getAiringAnime,
  getRandomAnime,
  syncAiringAnime
};
