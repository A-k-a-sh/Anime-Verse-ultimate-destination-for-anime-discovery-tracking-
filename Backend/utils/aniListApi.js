const axios = require('axios');
const Anime = require('../models/Anime');
const Manga = require('../models/Manga');
const Character = require('../models/Character');
const MediaExtrasCache = require('../models/MediaExtrasCache');
const { resolveGenreName } = require('./genreMap');
const {
  ANIME_META_VERSION,
  MANGA_META_VERSION,
  EXTRAS_CACHE_VERSION
} = require('../config/cacheConfig');

const ANILIST_URL = process.env.ANILIST_API_URL || 'https://graphql.anilist.co';
const REQUEST_TIMEOUT = 8000;
const ANILIST_MAX_CONCURRENT = 4;
const ANILIST_MAX_RETRY_WAIT_MS = 6000;

// Lightweight header-aware rate-limit queue for AniList GraphQL
const aniListQueue = [];
let activeAniListRequests = 0;
let aniListRemaining = 90;
let aniListPauseUntil = 0;
let queueTimer = null;

const scheduleQueue = (delayMs = 0) => {
  if (queueTimer) return;
  queueTimer = setTimeout(() => {
    queueTimer = null;
    drainAniListQueue();
  }, Math.max(0, delayMs));
};

const drainAniListQueue = () => {
  if (aniListQueue.length === 0) return;

  const now = Date.now();
  if (now < aniListPauseUntil) {
    scheduleQueue(aniListPauseUntil - now);
    return;
  }

  while (activeAniListRequests < ANILIST_MAX_CONCURRENT && aniListQueue.length > 0) {
    // Pace slightly when approaching AniList's rate limit
    if (aniListRemaining <= 10 && activeAniListRequests > 0) {
      scheduleQueue(300);
      return;
    }

    const task = aniListQueue.shift();
    activeAniListRequests++;
    task()
      .finally(() => {
        activeAniListRequests--;
        const paceDelay = aniListRemaining <= 10 ? 300 : 0;
        if (paceDelay > 0) {
          scheduleQueue(paceDelay);
        } else {
          drainAniListQueue();
        }
      });
  }
};

const enqueueAniListRequest = (fn) =>
  new Promise((resolve, reject) => {
    aniListQueue.push(() => fn().then(resolve, reject));
    drainAniListQueue();
  });

const updateRateLimitState = (headers = {}) => {
  const rem = parseInt(headers['x-ratelimit-remaining'], 10);
  if (!isNaN(rem)) {
    aniListRemaining = rem;
  }
};

const executeAniListAttempt = async (query, variables, attempt) => {
  try {
    const response = await axios.post(
      ANILIST_URL,
      { query, variables },
      {
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'User-Agent': 'AnimeVerse/2.0'
        },
        timeout: REQUEST_TIMEOUT
      }
    );
    updateRateLimitState(response.headers);
    return response.data.data;
  } catch (error) {
    updateRateLimitState(error.response?.headers);
    const status = error.response?.status;

    if (status === 429 && attempt < 1) {
      const retryAfterSec = parseInt(error.response?.headers?.['retry-after'], 10);
      const rawWaitMs = !isNaN(retryAfterSec) ? retryAfterSec * 1000 : 2000;
      const waitMs = Math.min(Math.max(rawWaitMs, 1000), ANILIST_MAX_RETRY_WAIT_MS);
      aniListRemaining = 0;
      aniListPauseUntil = Date.now() + waitMs;
      console.warn(`AniList 429 rate limited — pausing queue for ${waitMs}ms and retrying once.`);
      await new Promise((r) => setTimeout(r, waitMs));
      return executeAniListAttempt(query, variables, attempt + 1);
    }

    const errMsg = error.response?.data?.errors?.[0]?.message || error.message;
    console.error(`AniList API Error (${status || 'network'}): ${errMsg}`);
    const wrapped = new Error(errMsg);
    wrapped.statusCode = status || 502;
    throw wrapped;
  }
};

/**
 * Execute GraphQL Query against AniList with header-aware pacing & bounded 429 retry
 */
const queryAniList = (query, variables = {}) =>
  enqueueAniListRequest(() => executeAniListAttempt(query, variables, 0));

// Map AniList anime status to AnimeVerse Mongoose status enum
const mapAnimeStatus = (status) => {
  switch (status) {
    case 'FINISHED': return 'Completed';
    case 'RELEASING': return 'Airing';
    case 'NOT_YET_RELEASED': return 'Upcoming';
    case 'CANCELLED': return 'Completed';
    case 'HIATUS': return 'Not yet aired';
    default: return 'Completed';
  }
};

// Map AniList manga status to AnimeVerse Mongoose manga status enum
const mapMangaStatus = (status) => {
  switch (status) {
    case 'FINISHED': return 'Completed';
    case 'RELEASING': return 'Publishing';
    case 'NOT_YET_RELEASED': return 'Not yet published';
    case 'CANCELLED': return 'Discontinued';
    case 'HIATUS': return 'On Hiatus';
    default: return 'Completed';
  }
};

// Map AniList manga format + countryOfOrigin to AnimeVerse type enum
const mapMangaType = (format, countryOfOrigin) => {
  switch (format) {
    case 'MANGA':
      if (countryOfOrigin === 'KR') return 'Manhwa';
      if (countryOfOrigin === 'CN') return 'Manhua';
      return 'Manga';
    case 'NOVEL': return 'Light Novel';
    case 'ONE_SHOT': return 'One-shot';
    default: return 'Manga';
  }
};

// Transform AniList Media to Anime schema
const transformAnimeData = (media) => {
  const mainStudios = media.studios?.edges?.filter(e => e.isMain).map(e => e.node.name) || [];
  const prodStudios = media.studios?.edges?.filter(e => !e.isMain).map(e => e.node.name) || [];

  return {
    // Keep real MAL IDs positive; namespace AniList-only titles (idMal === null) as negative AniList IDs
    // so they can never collide with an unrelated MAL manga sharing the same integer.
    malId: media.idMal ? media.idMal : -media.id,
    anilistId: media.id || null,
    title: media.title?.english || media.title?.romaji || 'Unknown Title',
    titleEnglish: media.title?.english || null,
    titleRomaji: media.title?.romaji || null,
    titleJapanese: media.title?.native || null,
    synonyms: Array.isArray(media.synonyms) ? media.synonyms.filter(Boolean).slice(0, 8) : [],
    synopsis: media.description ? media.description.replace(/<[^>]*>?/gm, '').trim() : '',
    background: null,
    imageUrl: media.coverImage?.extraLarge || media.coverImage?.large,
    bannerImage: media.bannerImage || null,
    trailerUrl: media.trailer?.site === 'youtube' ? `https://www.youtube.com/embed/${media.trailer.id}` : null,
    episodes: media.episodes || null,
    duration: media.duration ? `${media.duration} min` : null,
    status: mapAnimeStatus(media.status),
    aired: {
      from: media.startDate?.year ? new Date(media.startDate.year, (media.startDate.month || 1) - 1, media.startDate.day || 1) : null,
      to: media.endDate?.year ? new Date(media.endDate.year, (media.endDate.month || 1) - 1, media.endDate.day || 1) : null
    },
    rating: media.format || 'TV',
    nextAiringEpisode: media.nextAiringEpisode?.airingAt
      ? {
          episode: media.nextAiringEpisode.episode || null,
          airingAt: media.nextAiringEpisode.airingAt,
          timeUntilAiring: media.nextAiringEpisode.timeUntilAiring ?? null
        }
      : null,
    genres: media.genres || [],
    studios: mainStudios.length > 0 ? mainStudios : (prodStudios.slice(0, 1)),
    producers: prodStudios,
    licensors: [],
    score: media.averageScore ? media.averageScore / 10 : null,
    scoredBy: media.popularity || 0,
    popularity: media.popularity || 0,
    year: media.seasonYear || media.startDate?.year || null,
    season: media.season ? media.season.toLowerCase() : null,
    lastUpdated: Date.now(),
    metaVersion: ANIME_META_VERSION
  };
};

// Transform AniList Media to Manga schema
const transformMangaData = (media) => {
  const authors = media.staff?.edges?.map(e => e.node?.name?.full).filter(Boolean) || [];

  return {
    // Keep real MAL IDs positive; namespace AniList-only titles (idMal === null) as negative AniList IDs
    // so they can never collide with an unrelated MAL manga sharing the same integer.
    malId: media.idMal ? media.idMal : -media.id,
    anilistId: media.id || null,
    isAdult: Boolean(media.isAdult),
    title: media.title?.english || media.title?.romaji || 'Unknown Manga',
    titleEnglish: media.title?.english || null,
    titleRomaji: media.title?.romaji || null,
    titleJapanese: media.title?.native || null,
    synonyms: Array.isArray(media.synonyms) ? media.synonyms.filter(Boolean).slice(0, 8) : [],
    synopsis: media.description ? media.description.replace(/<[^>]*>?/gm, '').trim() : '',
    imageUrl: media.coverImage?.extraLarge || media.coverImage?.large,
    bannerImage: media.bannerImage || null,
    type: mapMangaType(media.format, media.countryOfOrigin),
    chapters: media.chapters || null,
    volumes: media.volumes || null,
    status: mapMangaStatus(media.status),
    published: {
      from: media.startDate?.year ? new Date(media.startDate.year, (media.startDate.month || 1) - 1, media.startDate.day || 1) : null,
      to: media.endDate?.year ? new Date(media.endDate.year, (media.endDate.month || 1) - 1, media.endDate.day || 1) : null
    },
    score: media.averageScore ? media.averageScore / 10 : null,
    scoredBy: media.popularity || 0,
    popularity: media.popularity || 0,
    genres: media.genres || [],
    authors: authors,
    lastUpdated: Date.now(),
    metaVersion: MANGA_META_VERSION
  };
};

// ==========================================
// ANIME API METHODS
// ==========================================

const fetchAnimeById = async (malId, forceRefresh = false) => {
  const numericId = parseInt(malId);

  // Check MongoDB cache first if not forced refresh
  if (!forceRefresh) {
    const cached = await Anime.findOne({ malId: numericId });
    if (cached) {
      if (!cached.anilistId) {
        queryAniList(
          `query ($idMal: Int) { Media(idMal: $idMal, type: ANIME) { id } }`,
          { idMal: numericId }
        )
          .then((res) => {
            if (res?.Media?.id) {
              Anime.updateOne(
                { malId: numericId },
                { $set: { anilistId: res.Media.id } }
              ).exec();
            }
          })
          .catch(() => {});
      }
      return cached;
    }
  }

  const isAniListOnly = numericId < 0;
  const query = `
    query ($lookupId: Int) {
      Media(${isAniListOnly ? 'id' : 'idMal'}: $lookupId, type: ANIME) {
        id
        idMal
        title { romaji english native }
        synonyms
        description(asHtml: false)
        bannerImage
        coverImage { large extraLarge }
        episodes
        duration
        status
        format
        countryOfOrigin
        startDate { year month day }
        endDate { year month day }
        season
        seasonYear
        averageScore
        popularity
        genres
        nextAiringEpisode { episode timeUntilAiring airingAt }
        studios {
          edges {
            isMain
            node { name }
          }
        }
        trailer { id site }
      }
    }
  `;

  // Fallback to search if idMal isn't matched directly
  let data = null;
  try {
    data = await queryAniList(query, { lookupId: isAniListOnly ? Math.abs(numericId) : numericId });
  } catch (err) {
    // If idMal lookup fails, try AniList ID directly
    const fallbackQuery = `
      query ($id: Int) {
        Media(id: $id, type: ANIME) {
          id
          idMal
          title { romaji english native }
          description(asHtml: false)
          bannerImage
          coverImage { large extraLarge }
          episodes
          duration
          status
          format
          countryOfOrigin
          startDate { year month day }
          endDate { year month day }
          season
          seasonYear
          averageScore
          popularity
          genres
          nextAiringEpisode { episode timeUntilAiring airingAt }
          studios { edges { isMain node { name } } }
          trailer { id site }
        }
      }
    `;
    data = await queryAniList(fallbackQuery, { id: Math.abs(numericId) });
  }

  if (!data || !data.Media) return null;

  const animeData = transformAnimeData(data.Media);
  const anime = await Anime.findOneAndUpdate(
    { malId: animeData.malId },
    animeData,
    { upsert: true, new: true }
  );

  return anime;
};

const mapAnimeStatusParam = (status) => {
  if (!status) return undefined;
  const s = status.toLowerCase();
  if (s === 'airing' || s === 'currently airing' || s === 'releasing') return 'RELEASING';
  if (s === 'complete' || s === 'completed' || s === 'finished' || s === 'finished airing') return 'FINISHED';
  if (s === 'upcoming' || s === 'not yet aired' || s === 'not_yet_released') return 'NOT_YET_RELEASED';
  return undefined;
};

const mapAnimeFormatParam = (type) => {
  if (!type) return undefined;
  const t = type.toLowerCase();
  if (t === 'tv') return 'TV';
  if (t === 'movie') return 'MOVIE';
  if (t === 'ova') return 'OVA';
  if (t === 'special') return 'SPECIAL';
  if (t === 'ona') return 'ONA';
  if (t === 'music') return 'MUSIC';
  return undefined;
};

const searchAnime = async (searchQuery, filters = {}) => {
  const page = Math.max(parseInt(filters.page) || 1, 1);
  const perPage = Math.min(Math.max(parseInt(filters.limit) || 25, 1), 50);

  const query = `
    query ($search: String, $page: Int, $perPage: Int, $sort: [MediaSort], $genres: [String], $status: MediaStatus, $format: MediaFormat, $isAdult: Boolean) {
      Page(page: $page, perPage: $perPage) {
        pageInfo {
          currentPage
          hasNextPage
          lastPage
        }
        media(search: $search, type: ANIME, sort: $sort, genre_in: $genres, status: $status, format: $format, isAdult: $isAdult) {
          id
          idMal
          title { romaji english native }
          description(asHtml: false)
          bannerImage
          coverImage { large extraLarge }
          episodes
          duration
          status
          format
          countryOfOrigin
          startDate { year month day }
          endDate { year month day }
          season
          seasonYear
          averageScore
          popularity
          genres
          nextAiringEpisode { episode timeUntilAiring airingAt }
          studios(isMain: true) { nodes { name } }
        }
      }
    }
  `;

  // Determine sort (prefer SEARCH_MATCH when a text query is provided)
  const trimmedSearch = searchQuery && searchQuery.trim() ? searchQuery.trim() : undefined;
  const isAsc = filters.sort && filters.sort.toLowerCase() === 'asc';
  let sort = trimmedSearch ? ['SEARCH_MATCH', 'POPULARITY_DESC'] : ['POPULARITY_DESC'];
  if (filters.order_by === 'score') sort = [isAsc ? 'SCORE' : 'SCORE_DESC'];
  if (filters.order_by === 'title') sort = [isAsc ? 'TITLE_ROMAJI' : 'TITLE_ROMAJI_DESC'];
  if (filters.order_by === 'start_date' || filters.order_by === 'year') sort = [isAsc ? 'START_DATE' : 'START_DATE_DESC'];
  if (filters.order_by === 'end_date') sort = [isAsc ? 'END_DATE' : 'END_DATE_DESC'];
  if (filters.order_by === 'popularity') sort = [isAsc ? 'POPULARITY' : 'POPULARITY_DESC'];

  const genreParam = filters.genre || filters.genres;
  const genreList = genreParam
    ? genreParam.split(',').map((g) => resolveGenreName(g.trim())).filter(Boolean)
    : [];
  const mappedStatus = mapAnimeStatusParam(filters.status);
  const mappedFormat = mapAnimeFormatParam(filters.type);
  // null omits isAdult on AniList (searches both safe + adult); true/false filters strictly
  const isAdult = filters.isAdult === null
    ? undefined
    : (filters.isAdult !== undefined
      ? Boolean(filters.isAdult)
      : Boolean(filters.rating && (filters.rating.toLowerCase() === 'rx' || filters.rating.toLowerCase().includes('hentai'))));

  const variables = {
    search: trimmedSearch,
    page,
    perPage,
    sort,
    genres: genreList.length > 0 ? genreList : undefined,
    status: mappedStatus,
    format: mappedFormat
  };
  if (isAdult !== undefined) variables.isAdult = isAdult;

  const data = await queryAniList(query, variables);

  const mediaList = data?.Page?.media || [];

  // Upsert fetched items into MongoDB
  const animeList = await Promise.all(
    mediaList.map(async (item) => {
      const animeData = transformAnimeData(item);
      return await Anime.findOneAndUpdate(
        { malId: animeData.malId },
        animeData,
        { upsert: true, new: true }
      );
    })
  );

  return {
    data: animeList,
    pagination: {
      last_visible_page: data?.Page?.pageInfo?.lastPage || 1,
      has_next_page: data?.Page?.pageInfo?.hasNextPage || false,
      current_page: data?.Page?.pageInfo?.currentPage || page
    }
  };
};

const getTopAnime = async (page = 1, limit = 25) => {
  const parsedPage = Math.max(parseInt(page) || 1, 1);
  const parsedLimit = Math.min(Math.max(parseInt(limit) || 25, 1), 50);

  const query = `
    query ($page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        pageInfo {
          currentPage
          hasNextPage
          lastPage
        }
        media(type: ANIME, sort: SCORE_DESC) {
          id
          idMal
          title { romaji english native }
          description(asHtml: false)
          bannerImage
          coverImage { large extraLarge }
          episodes
          duration
          status
          format
          countryOfOrigin
          startDate { year month day }
          season
          seasonYear
          averageScore
          popularity
          genres
          nextAiringEpisode { episode timeUntilAiring airingAt }
          studios(isMain: true) { nodes { name } }
        }
      }
    }
  `;

  const data = await queryAniList(query, { page: parsedPage, perPage: parsedLimit });
  const mediaList = data?.Page?.media || [];

  const animeList = await Promise.all(
    mediaList.map(async (item) => {
      const animeData = transformAnimeData(item);
      return await Anime.findOneAndUpdate(
        { malId: animeData.malId },
        animeData,
        { upsert: true, new: true }
      );
    })
  );

  return {
    data: animeList,
    pagination: {
      last_visible_page: data?.Page?.pageInfo?.lastPage || 1,
      has_next_page: data?.Page?.pageInfo?.hasNextPage || false,
      current_page: parsedPage
    }
  };
};

const getTrendingAnime = async (page = 1, limit = 25) => {
  const parsedPage = Math.max(parseInt(page) || 1, 1);
  const parsedLimit = Math.min(Math.max(parseInt(limit) || 25, 1), 50);

  const query = `
    query ($page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        pageInfo {
          currentPage
          hasNextPage
          lastPage
        }
        media(type: ANIME, sort: TRENDING_DESC) {
          id
          idMal
          title { romaji english native }
          description(asHtml: false)
          bannerImage
          coverImage { large extraLarge }
          episodes
          duration
          status
          format
          countryOfOrigin
          startDate { year month day }
          season
          seasonYear
          averageScore
          popularity
          genres
          nextAiringEpisode { episode timeUntilAiring airingAt }
          studios(isMain: true) { nodes { name } }
        }
      }
    }
  `;

  const data = await queryAniList(query, { page: parsedPage, perPage: parsedLimit });
  const mediaList = data?.Page?.media || [];

  const animeList = await Promise.all(
    mediaList.map(async (item) => {
      const animeData = transformAnimeData(item);
      if (item.nextAiringEpisode?.episode && item.nextAiringEpisode.episode > 1) {
        animeData.episodes = item.nextAiringEpisode.episode - 1;
      }
      return await Anime.findOneAndUpdate(
        { malId: animeData.malId },
        animeData,
        { upsert: true, new: true }
      );
    })
  );

  return {
    data: animeList,
    pagination: {
      last_visible_page: data?.Page?.pageInfo?.lastPage || 1,
      has_next_page: data?.Page?.pageInfo?.hasNextPage || false,
      current_page: parsedPage
    }
  };
};

const getAiringAnime = async (page = 1, limit = 25) => {
  const parsedPage = Math.max(parseInt(page) || 1, 1);
  const parsedLimit = Math.min(Math.max(parseInt(limit) || 25, 1), 50);

  const query = `
    query ($page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        pageInfo {
          currentPage
          hasNextPage
          lastPage
        }
        media(type: ANIME, status: RELEASING, sort: [TRENDING_DESC, POPULARITY_DESC]) {
          id
          idMal
          title { romaji english native }
          description(asHtml: false)
          bannerImage
          coverImage { large extraLarge }
          episodes
          duration
          status
          format
          countryOfOrigin
          startDate { year month day }
          season
          seasonYear
          averageScore
          popularity
          genres
          nextAiringEpisode { episode timeUntilAiring airingAt }
          studios(isMain: true) { nodes { name } }
        }
      }
    }
  `;

  const data = await queryAniList(query, { page: parsedPage, perPage: parsedLimit });
  const mediaList = data?.Page?.media || [];

  const animeList = await Promise.all(
    mediaList.map(async (item) => {
      const animeData = transformAnimeData(item);
      if (item.nextAiringEpisode?.episode && item.nextAiringEpisode.episode > 1) {
        animeData.episodes = item.nextAiringEpisode.episode - 1;
      }
      return await Anime.findOneAndUpdate(
        { malId: animeData.malId },
        animeData,
        { upsert: true, new: true }
      );
    })
  );

  return {
    data: animeList,
    pagination: {
      last_visible_page: data?.Page?.pageInfo?.lastPage || 1,
      has_next_page: data?.Page?.pageInfo?.hasNextPage || false,
      current_page: parsedPage
    }
  };
};

const getHentaiAnime = async (page = 1, limit = 25) => {
  const parsedPage = Math.max(parseInt(page) || 1, 1);
  const parsedLimit = Math.min(Math.max(parseInt(limit) || 25, 1), 50);

  const query = `
    query ($page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        pageInfo {
          currentPage
          hasNextPage
          lastPage
        }
        media(genre: "Hentai", type: ANIME, sort: POPULARITY_DESC) {
          id
          idMal
          title { romaji english native }
          description(asHtml: false)
          bannerImage
          coverImage { large extraLarge }
          episodes
          duration
          status
          format
          countryOfOrigin
          startDate { year month day }
          season
          seasonYear
          averageScore
          popularity
          genres
          studios(isMain: true) { nodes { name } }
        }
      }
    }
  `;

  try {
    const data = await queryAniList(query, { page: parsedPage, perPage: parsedLimit });
    const mediaList = data?.Page?.media || [];

    const animeList = await Promise.all(
      mediaList.map(async (item) => {
        const animeData = transformAnimeData(item);
        animeData.rating = 'Rx - Hentai';
        if (!animeData.genres.includes('Hentai')) {
          animeData.genres.push('Hentai');
        }
        return await Anime.findOneAndUpdate(
          { malId: animeData.malId },
          animeData,
          { upsert: true, new: true }
        );
      })
    );

    return {
      data: animeList,
      pagination: {
        last_visible_page: data?.Page?.pageInfo?.lastPage || 1,
        has_next_page: data?.Page?.pageInfo?.hasNextPage || false,
        current_page: parsedPage
      }
    };
  } catch (err) {
    console.error('Error fetching hentai anime:', err.message);
    return { data: [], pagination: { last_visible_page: 1, has_next_page: false, current_page: parsedPage } };
  }
};

const getSeasonalAnime = async (year, season, page = 1, limit = 25) => {
  const parsedPage = Math.max(parseInt(page) || 1, 1);
  const parsedLimit = Math.min(Math.max(parseInt(limit) || 25, 1), 50);
  const s = (season || 'winter').toUpperCase();

  const query = `
    query ($season: MediaSeason, $seasonYear: Int, $page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        pageInfo {
          currentPage
          hasNextPage
          lastPage
        }
        media(season: $season, seasonYear: $seasonYear, type: ANIME, sort: POPULARITY_DESC) {
          id
          idMal
          title { romaji english native }
          description(asHtml: false)
          bannerImage
          coverImage { large extraLarge }
          episodes
          duration
          status
          format
          countryOfOrigin
          startDate { year month day }
          season
          seasonYear
          averageScore
          popularity
          genres
          nextAiringEpisode { episode timeUntilAiring airingAt }
          studios(isMain: true) { nodes { name } }
        }
      }
    }
  `;

  const data = await queryAniList(query, {
    season: s,
    seasonYear: parseInt(year),
    page: parsedPage,
    perPage: parsedLimit
  });

  const mediaList = data?.Page?.media || [];

  const animeList = await Promise.all(
    mediaList.map(async (item) => {
      const animeData = transformAnimeData(item);
      return await Anime.findOneAndUpdate(
        { malId: animeData.malId },
        animeData,
        { upsert: true, new: true }
      );
    })
  );

  return {
    data: animeList,
    pagination: {
      last_visible_page: data?.Page?.pageInfo?.lastPage || 1,
      has_next_page: data?.Page?.pageInfo?.hasNextPage || false,
      current_page: parsedPage
    }
  };
};

const getRandomAnime = async () => {
  const randomPage = Math.floor(Math.random() * 20) + 1;
  const result = await getTopAnime(randomPage, 10);
  if (result.data && result.data.length > 0) {
    const randomIndex = Math.floor(Math.random() * result.data.length);
    return result.data[randomIndex];
  }
  return null;
};

// ==========================================
// SUB-RESOURCES (Characters, Staff, Recommendations, Reviews)
// ==========================================

const getAnimeCharacters = async (malId) => {
  const numericId = parseInt(malId);
  const query = `
    query ($idMal: Int) {
      Media(idMal: $idMal, type: ANIME) {
        characters(sort: [ROLE, RELEVANCE], perPage: 15) {
          edges {
            role
            node {
              id
              name { full native }
              image { large }
            }
            voiceActors(language: JAPANESE) {
              id
              name { full }
              image { large }
              languageV2
            }
          }
        }
      }
    }
  `;

  try {
    const data = await queryAniList(query, { idMal: numericId });
    const edges = data?.Media?.characters?.edges || [];

    // Map to shape required by CharacterCard.jsx
    return edges.map(edge => ({
      role: edge.role === 'MAIN' ? 'Main' : 'Supporting',
      character: {
        mal_id: edge.node?.id,
        name: edge.node?.name?.full || edge.node?.name?.native,
        images: {
          jpg: {
            image_url: edge.node?.image?.large
          }
        }
      },
      voice_actors: edge.voiceActors?.map(va => ({
        person: {
          name: va.name?.full,
          images: {
            jpg: {
              image_url: va.image?.large
            }
          }
        },
        language: 'Japanese'
      })) || []
    }));
  } catch (err) {
    console.warn(`Error getting characters for ${malId}:`, err.message);
    return [];
  }
};

const getAnimeStaff = async (malId) => {
  const numericId = parseInt(malId);
  const query = `
    query ($idMal: Int) {
      Media(idMal: $idMal, type: ANIME) {
        staff(perPage: 12) {
          edges {
            role
            node {
              id
              name { full }
              image { large }
            }
          }
        }
      }
    }
  `;

  try {
    const data = await queryAniList(query, { idMal: numericId });
    const edges = data?.Media?.staff?.edges || [];

    return edges.map(edge => ({
      person: {
        name: edge.node?.name?.full,
        images: {
          jpg: {
            image_url: edge.node?.image?.large
          }
        }
      },
      positions: [edge.role]
    }));
  } catch (err) {
    console.warn(`Error getting staff for ${malId}:`, err.message);
    return [];
  }
};

const getAnimePictures = async (malId) => {
  const numericId = parseInt(malId);
  const query = `
    query ($idMal: Int) {
      Media(idMal: $idMal, type: ANIME) {
        coverImage { extraLarge large }
        bannerImage
      }
    }
  `;

  try {
    const data = await queryAniList(query, { idMal: numericId });
    const media = data?.Media;
    const pictures = [];

    if (media?.coverImage?.extraLarge) {
      pictures.push({
        jpg: {
          image_url: media.coverImage.extraLarge,
          large_image_url: media.coverImage.extraLarge
        }
      });
    }
    if (media?.bannerImage) {
      pictures.push({
        jpg: {
          image_url: media.bannerImage,
          large_image_url: media.bannerImage
        }
      });
    }

    return pictures;
  } catch (err) {
    return [];
  }
};

// In-memory cache for resolved anime episode lists
const episodeCache = new Map();

/**
 * Fetch complete episode titles from Kitsu API by MyAnimeList ID mapping.
 * Used when AniList streamingEpisodes has partial coverage (e.g. Naruto, One Piece).
 */
const fetchKitsuEpisodes = async (malId, totalEps) => {
  try {
    const mapRes = await fetch(
      `https://kitsu.io/api/edge/mappings?filter[externalSite]=myanimelist/anime&filter[externalId]=${malId}&include=item`,
      { headers: { 'Accept': 'application/vnd.api+json' } }
    );
    const mapData = await mapRes.json();
    const item = mapData.included?.find((i) => i.type === 'anime');
    if (!item?.id) return null;

    const firstRes = await fetch(
      `https://kitsu.io/api/edge/anime/${item.id}/episodes?sort=number&page[limit]=20&page[offset]=0`,
      { headers: { 'Accept': 'application/vnd.api+json' } }
    );
    const firstPage = await firstRes.json();
    const kitsuMetaCount = firstPage?.meta?.count || 0;
    const kitsuEpisodeCount = item.attributes?.episodeCount || null;

    // Prefer exact known count (e.g. AniList episodes or nextAiringEpisode - 1) over Kitsu meta.count,
    // since Kitsu meta.count can include un-aired placeholders for ongoing series.
    const rawCount = totalEps || kitsuEpisodeCount || kitsuMetaCount || 12;
    const cappedCount = Math.min(rawCount, 2500);
    const totalPages = Math.ceil(Math.min(kitsuMetaCount || cappedCount, cappedCount) / 20);

    const flattened = [...(firstPage?.data || [])];
    const BATCH_SIZE = 8;

    for (let startPage = 1; startPage < totalPages; startPage += BATCH_SIZE) {
      const batchRequests = [];
      const endPage = Math.min(startPage + BATCH_SIZE, totalPages);

      for (let i = startPage; i < endPage; i++) {
        const offset = i * 20;
        batchRequests.push(
          fetch(
            `https://kitsu.io/api/edge/anime/${item.id}/episodes?sort=number&page[limit]=20&page[offset]=${offset}`,
            { headers: { 'Accept': 'application/vnd.api+json' } }
          )
            .then((r) => r.json())
            .then((d) => d.data || [])
            .catch(() => [])
        );
      }

      const batchResults = await Promise.all(batchRequests);
      flattened.push(...batchResults.flat());
    }

    if (flattened.length > 0) {
      const byNumber = new Map();
      for (const ep of flattened) {
        const num = Number(ep.attributes?.number);
        if (!num || num < 1 || num > cappedCount) continue;
        if (!byNumber.has(num)) {
          const rawTitle =
            ep.attributes.canonicalTitle ||
            ep.attributes.titles?.en_us ||
            ep.attributes.titles?.en_jp ||
            ep.attributes.titles?.ja_jp ||
            `Episode ${num}`;

          byNumber.set(num, {
            mal_id: num,
            episode: num,
            title: rawTitle,
            fullTitle: rawTitle === `Episode ${num}` ? rawTitle : `Episode ${num} - ${rawTitle}`,
            thumbnail: ep.attributes.thumbnail?.original || null,
          });
        }
      }

      const sorted = Array.from(byNumber.values()).sort((a, b) => a.episode - b.episode);
      if (sorted.length > 0) {
        return {
          episodes: sorted,
          totalCount: cappedCount,
        };
      }
    }
  } catch (err) {
    console.warn(`Kitsu episode fetch failed for malId ${malId}:`, err.message);
  }
  return null;
};

const getAnimeEpisodes = async (malId, page = 1) => {
  const numericId = parseInt(malId, 10);
  if (episodeCache.has(numericId)) {
    const cached = episodeCache.get(numericId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }
    episodeCache.delete(numericId);
  }

  const anime = await Anime.findOne({ malId: numericId });
  let totalEps = anime?.episodes > 0 ? anime.episodes : null;

  // 1. Try AniList metadata + streamingEpisodes first
  const aniListMap = new Map();
  let isReleasing = anime?.status === 'Airing';
  try {
    const query = `
      query ($idMal: Int) {
        Media(idMal: $idMal, type: ANIME) {
          episodes
          status
          nextAiringEpisode {
            episode
          }
          streamingEpisodes {
            title
            thumbnail
            url
          }
        }
      }
    `;
    const result = await queryAniList(query, { idMal: numericId });
    const media = result?.Media;

    if (media?.status === 'RELEASING') {
      isReleasing = true;
    }

    if (media?.episodes > 0) {
      totalEps = media.episodes;
    } else if (media?.nextAiringEpisode?.episode > 1) {
      totalEps = media.nextAiringEpisode.episode - 1;
    }

    const streaming = media?.streamingEpisodes || [];

    if (streaming.length > 0) {
      streaming.forEach((ep, idx) => {
        const rawTitle = ep.title || '';
        const epNumMatch = rawTitle.match(/Episode\s*(\d+)/i);
        const epNum = epNumMatch ? parseInt(epNumMatch[1], 10) : idx + 1;
        if (!epNum || epNum < 1) return;
        if (totalEps && epNum > totalEps) return;

        let cleanTitle = rawTitle;
        const match = cleanTitle.match(/(?:Episode\s*\d+\s*[-:]\s*|\d+\.\s*)(.+)/i);
        if (match && match[1]) {
          cleanTitle = match[1].trim();
        }

        if (!aniListMap.has(epNum)) {
          aniListMap.set(epNum, {
            mal_id: epNum,
            episode: epNum,
            title: cleanTitle || rawTitle || `Episode ${epNum}`,
            fullTitle: rawTitle || `Episode ${epNum}`,
            thumbnail: ep.thumbnail || null,
          });
        }
      });

      // Only short-circuit when we know the real total AND AniList covers it completely
      if (totalEps && aniListMap.size >= totalEps) {
        const aniListEpisodes = [];
        let allPresent = true;
        for (let i = 1; i <= totalEps; i++) {
          if (!aniListMap.has(i)) {
            allPresent = false;
            break;
          }
          aniListEpisodes.push(aniListMap.get(i));
        }

        if (allPresent) {
          const responseData = {
            data: aniListEpisodes,
            pagination: { last_visible_page: 1, has_next_page: false },
          };
          episodeCache.set(numericId, {
            data: responseData,
            expiresAt: Date.now() + (isReleasing ? 60 * 60 * 1000 : 24 * 60 * 60 * 1000),
          });
          return responseData;
        }
      }
    }
  } catch (err) {
    console.warn(`Failed to fetch streamingEpisodes for malId ${malId}:`, err.message);
  }

  // 2. Query Kitsu when AniList is missing/partial (e.g. Naruto, One Piece)
  const kitsuMap = new Map();
  const kitsuResult = await fetchKitsuEpisodes(numericId, totalEps);
  if (kitsuResult?.episodes?.length > 0) {
    for (const ep of kitsuResult.episodes) {
      kitsuMap.set(ep.episode, ep);
    }
    if (!totalEps && kitsuResult.totalCount > 0) {
      totalEps = kitsuResult.totalCount;
    }
  }

  const maxFound = totalEps
    ? totalEps
    : Math.max(
        ...Array.from(aniListMap.keys()),
        ...Array.from(kitsuMap.keys()),
        0
      );
  const finalTotal = Math.min(maxFound || 12, 2500);

  // 3. Merge Kitsu + AniList by actual episode number and fill any gaps 1..finalTotal
  const mergedEpisodes = [];
  for (let i = 1; i <= finalTotal; i++) {
    if (kitsuMap.has(i)) {
      mergedEpisodes.push(kitsuMap.get(i));
    } else if (aniListMap.has(i)) {
      mergedEpisodes.push(aniListMap.get(i));
    } else {
      mergedEpisodes.push({
        mal_id: i,
        episode: i,
        title: `Episode ${i}`,
        fullTitle: `Episode ${i}`,
        thumbnail: null,
      });
    }
  }

  const responseData = {
    data: mergedEpisodes,
    pagination: { last_visible_page: 1, has_next_page: false },
  };
  if (mergedEpisodes.length > 0) {
    episodeCache.set(numericId, {
      data: responseData,
      expiresAt: Date.now() + (isReleasing ? 60 * 60 * 1000 : 24 * 60 * 60 * 1000),
    });
  }
  return responseData;
};

const RELATION_ORDER = {
  PREQUEL: 1,
  SEQUEL: 2,
  PARENT: 3,
  SIDE_STORY: 4,
  SPIN_OFF: 5,
  ALTERNATIVE: 6,
  SUMMARY: 7,
  COMPILATION: 8
};

const fetchMediaRelations = async (malId, mediaType) => {
  const numericId = parseInt(malId);
  if (isNaN(numericId)) return [];

  const query = `
    query ($idMal: Int, $type: MediaType) {
      Media(idMal: $idMal, type: $type) {
        relations {
          edges {
            relationType(version: 2)
            node {
              id
              idMal
              type
              format
              status
              episodes
              chapters
              seasonYear
              startDate { year }
              averageScore
              title { english romaji }
              coverImage { large extraLarge }
            }
          }
        }
      }
    }
  `;

  const data = await queryAniList(query, { idMal: numericId, type: mediaType });
  const edges = data?.Media?.relations?.edges || [];
  const seen = new Set();

  return edges
    .filter((edge) => {
      const node = edge?.node;
      if (!node || !node.idMal) return false;
      if (node.type !== mediaType) return false;
      if (!RELATION_ORDER[edge.relationType]) return false;
      if (node.idMal === numericId || seen.has(node.idMal)) return false;
      seen.add(node.idMal);
      return true;
    })
    .map((edge) => {
      const n = edge.node;
      return {
        malId: n.idMal,
        anilistId: n.id,
        type: n.type,
        format: n.format || n.type,
        relationType: edge.relationType,
        title: n.title?.english || n.title?.romaji || 'Unknown Title',
        titleEnglish: n.title?.english || null,
        titleRomaji: n.title?.romaji || null,
        imageUrl: n.coverImage?.extraLarge || n.coverImage?.large || null,
        episodes: n.episodes || null,
        chapters: n.chapters || null,
        status: mapAnimeStatus(n.status),
        year: n.seasonYear || n.startDate?.year || null,
        score: n.averageScore ? n.averageScore / 10 : null
      };
    })
    .sort((a, b) => {
      const orderDiff = (RELATION_ORDER[a.relationType] || 99) - (RELATION_ORDER[b.relationType] || 99);
      if (orderDiff !== 0) return orderDiff;
      return (a.year || 9999) - (b.year || 9999);
    });
};

const mapRelationEdges = (edges, mediaType, numericId) => {
  const seen = new Set();
  return (edges || [])
    .filter((edge) => {
      const node = edge?.node;
      if (!node || !node.idMal) return false;
      if (node.type !== mediaType) return false;
      if (!RELATION_ORDER[edge.relationType]) return false;
      if (node.idMal === numericId || seen.has(node.idMal)) return false;
      seen.add(node.idMal);
      return true;
    })
    .map((edge) => {
      const n = edge.node;
      return {
        malId: n.idMal,
        anilistId: n.id,
        type: n.type,
        format: n.format || n.type,
        relationType: edge.relationType,
        title: n.title?.english || n.title?.romaji || 'Unknown Title',
        titleEnglish: n.title?.english || null,
        titleRomaji: n.title?.romaji || null,
        imageUrl: n.coverImage?.extraLarge || n.coverImage?.large || null,
        episodes: n.episodes || null,
        chapters: n.chapters || null,
        status: mapAnimeStatus(n.status),
        year: n.seasonYear || n.startDate?.year || null,
        score: n.averageScore ? n.averageScore / 10 : null
      };
    })
    .sort((a, b) => {
      const orderDiff = (RELATION_ORDER[a.relationType] || 99) - (RELATION_ORDER[b.relationType] || 99);
      if (orderDiff !== 0) return orderDiff;
      return (a.year || 9999) - (b.year || 9999);
    });
};

// Helper: negative IDs are namespaced AniList-only IDs (query by `id` directly).
// Positive IDs try MAL `idMal` first, then fall back to AniList `id` on 404.
const queryMediaWithIdFallback = async (buildQuery, mediaType, numericId) => {
  if (numericId < 0) {
    try {
      return await queryAniList(buildQuery('id'), { id: Math.abs(numericId) });
    } catch (err) {
      if (err.statusCode === 404) return null;
      throw err;
    }
  }
  try {
    const data = await queryAniList(buildQuery('idMal'), { id: numericId });
    if (data?.Media) return data;
  } catch (err) {
    if (err.statusCode !== 404) throw err;
  }
  try {
    return await queryAniList(buildQuery('id'), { id: numericId });
  } catch (err) {
    if (err.statusCode === 404) return null;
    throw err;
  }
};

const fetchAnimeExtras = async (malId) => {
  const numericId = parseInt(malId);
  if (isNaN(numericId)) return null;

  const buildQuery = (idField) => `
    query ($id: Int) {
      Media(${idField}: $id, type: ANIME) {
        bannerImage
        coverImage { extraLarge large }
        characters(sort: ROLE, perPage: 16) {
          edges {
            role
            node {
              id
              name { full native }
              image { large }
            }
            voiceActors(language: JAPANESE, sort: RELEVANCE) {
              id
              name { full }
              image { large }
            }
          }
        }
        staff(perPage: 12) {
          edges {
            role
            node {
              id
              name { full }
              image { large }
            }
          }
        }
        reviews(perPage: 6, sort: RATING_DESC) {
          nodes {
            id
            summary
            body
            score
            createdAt
            user {
              name
              avatar { large }
            }
          }
        }
        recommendations(perPage: 10, sort: RATING_DESC) {
          nodes {
            mediaRecommendation {
              id
              idMal
              title { english romaji }
              coverImage { large }
              averageScore
            }
          }
        }
        relations {
          edges {
            relationType(version: 2)
            node {
              id
              idMal
              type
              format
              status
              episodes
              chapters
              seasonYear
              startDate { year }
              averageScore
              title { english romaji }
              coverImage { large extraLarge }
            }
          }
        }
      }
    }
  `;

  const data = await queryMediaWithIdFallback(buildQuery, 'ANIME', numericId);
  const media = data?.Media;
  if (!media) return null;

  const characters = (media.characters?.edges || []).map((edge) => ({
    role: edge.role === 'MAIN' ? 'Main' : 'Supporting',
    character: {
      mal_id: edge.node?.id,
      name: edge.node?.name?.full || edge.node?.name?.native,
      images: { jpg: { image_url: edge.node?.image?.large } }
    },
    voice_actors: (edge.voiceActors || []).map((va) => ({
      person: {
        name: va.name?.full,
        images: { jpg: { image_url: va.image?.large } }
      },
      language: 'Japanese'
    }))
  }));

  const staff = (media.staff?.edges || []).map((edge) => ({
    person: {
      name: edge.node?.name?.full,
      images: { jpg: { image_url: edge.node?.image?.large } }
    },
    positions: [edge.role]
  }));

  const pictures = [];
  if (media.bannerImage) {
    pictures.push({ jpg: { large_image_url: media.bannerImage, image_url: media.bannerImage } });
  }
  const cover = media.coverImage?.extraLarge || media.coverImage?.large;
  if (cover) {
    pictures.push({ jpg: { large_image_url: cover, image_url: cover } });
  }

  const reviews = (media.reviews?.nodes || []).map((r) => ({
    user: {
      username: r.user?.name || 'AnimeFan',
      images: { jpg: { image_url: r.user?.avatar?.large || 'https://via.placeholder.com/40' } }
    },
    date: new Date(r.createdAt * 1000).toISOString(),
    score: Math.round((r.score || 0) / 10),
    review: r.summary || (r.body ? r.body.slice(0, 300) : '')
  }));

  let recommendations = (media.recommendations?.nodes || [])
    .filter((n) => n.mediaRecommendation && n.mediaRecommendation.idMal)
    .map((n) => ({
      entry: {
        malId: n.mediaRecommendation.idMal,
        mal_id: n.mediaRecommendation.idMal,
        title: n.mediaRecommendation.title?.english || n.mediaRecommendation.title?.romaji,
        imageUrl: n.mediaRecommendation.coverImage?.large,
        score: n.mediaRecommendation.averageScore ? n.mediaRecommendation.averageScore / 10 : null
      }
    }));

  if (recommendations.length === 0) {
    const currentAnime = await Anime.findOne({ malId: numericId }).select('genres');
    if (currentAnime?.genres?.length > 0) {
      const localRecs = await Anime.find({
        genres: { $in: currentAnime.genres },
        malId: { $ne: numericId }
      }).sort({ score: -1 }).limit(10);
      recommendations = localRecs.map((a) => ({
        entry: {
          malId: a.malId,
          mal_id: a.malId,
          title: a.title,
          imageUrl: a.imageUrl,
          score: a.score
        }
      }));
    }
  }

  const relations = mapRelationEdges(media.relations?.edges, 'ANIME', numericId);

  const payload = {
    mediaType: 'anime',
    malId: numericId,
    characters,
    staff,
    pictures,
    reviews,
    recommendations,
    relations,
    cacheVersion: EXTRAS_CACHE_VERSION,
    updatedAt: new Date()
  };

  await MediaExtrasCache.findOneAndUpdate(
    { mediaType: 'anime', malId: numericId },
    payload,
    { upsert: true, new: true }
  );

  return payload;
};

const fetchMangaExtras = async (malId) => {
  const numericId = parseInt(malId);
  if (isNaN(numericId)) return null;

  const buildQuery = (idField) => `
    query ($id: Int) {
      Media(${idField}: $id, type: MANGA) {
        bannerImage
        coverImage { extraLarge large }
        characters(sort: ROLE, perPage: 12) {
          edges {
            role
            node {
              id
              name { full native }
              image { large }
            }
          }
        }
        recommendations(perPage: 10, sort: RATING_DESC) {
          nodes {
            mediaRecommendation {
              id
              idMal
              title { english romaji }
              coverImage { large }
              averageScore
            }
          }
        }
        relations {
          edges {
            relationType(version: 2)
            node {
              id
              idMal
              type
              format
              status
              episodes
              chapters
              seasonYear
              startDate { year }
              averageScore
              title { english romaji }
              coverImage { large extraLarge }
            }
          }
        }
      }
    }
  `;

  const data = await queryMediaWithIdFallback(buildQuery, 'MANGA', numericId);
  const media = data?.Media;
  if (!media) return null;

  const characters = (media.characters?.edges || []).map((edge) => ({
    role: edge.role === 'MAIN' ? 'Main' : 'Supporting',
    character: {
      mal_id: edge.node?.id,
      name: edge.node?.name?.full || edge.node?.name?.native,
      images: { jpg: { image_url: edge.node?.image?.large } }
    },
    voice_actors: []
  }));

  const pictures = [];
  if (media.bannerImage) {
    pictures.push({ jpg: { large_image_url: media.bannerImage, image_url: media.bannerImage } });
  }
  const cover = media.coverImage?.extraLarge || media.coverImage?.large;
  if (cover) {
    pictures.push({ jpg: { large_image_url: cover, image_url: cover } });
  }

  let recommendations = (media.recommendations?.nodes || [])
    .filter((n) => n.mediaRecommendation && n.mediaRecommendation.idMal)
    .map((n) => {
      const m = n.mediaRecommendation;
      return {
        malId: m.idMal,
        title: m.title?.english || m.title?.romaji || 'Unknown Title',
        titleEnglish: m.title?.english || null,
        titleRomaji: m.title?.romaji || null,
        imageUrl: m.coverImage?.large || null,
        score: m.averageScore ? m.averageScore / 10 : null
      };
    });

  if (recommendations.length === 0) {
    const current = await Manga.findOne({ malId: numericId }).select('genres isAdult');
    const isAdultCurrent = Boolean(
      current?.isAdult ||
      (Array.isArray(current?.genres) && current.genres.some((g) => String(g).toLowerCase() === 'hentai'))
    );
    if (isAdultCurrent) {
      recommendations = await Manga.find({
        genres: { $in: ['Hentai', 'hentai'] },
        malId: { $ne: numericId }
      }).sort({ score: -1 }).limit(10).lean();
    } else if (current?.genres?.length > 0) {
      recommendations = await Manga.find({
        genres: { $in: current.genres, $nin: ['Hentai', 'hentai'] },
        malId: { $ne: numericId }
      }).sort({ score: -1 }).limit(10).lean();
    }
  }

  const relations = mapRelationEdges(media.relations?.edges, 'MANGA', numericId);

  const payload = {
    mediaType: 'manga',
    malId: numericId,
    characters,
    staff: [],
    pictures,
    reviews: [],
    recommendations,
    relations,
    cacheVersion: EXTRAS_CACHE_VERSION,
    updatedAt: new Date()
  };

  await MediaExtrasCache.findOneAndUpdate(
    { mediaType: 'manga', malId: numericId },
    payload,
    { upsert: true, new: true }
  );

  return payload;
};

const getAnimeRelations = async (malId) => fetchMediaRelations(malId, 'ANIME');
const getMangaRelations = async (malId) => fetchMediaRelations(malId, 'MANGA');

const getAnimeRecommendations = async (malId) => {
  const numericId = parseInt(malId);
  const query = `
    query ($idMal: Int) {
      Media(idMal: $idMal, type: ANIME) {
        recommendations(perPage: 10, sort: RATING_DESC) {
          nodes {
            mediaRecommendation {
              id
              idMal
              title { english romaji }
              coverImage { large }
              averageScore
            }
          }
        }
      }
    }
  `;

  try {
    const data = await queryAniList(query, { idMal: numericId });
    const nodes = data?.Media?.recommendations?.nodes || [];

    const recs = nodes
      .filter(n => n.mediaRecommendation && n.mediaRecommendation.idMal)
      .map(n => ({
        entry: {
          malId: n.mediaRecommendation.idMal,
          mal_id: n.mediaRecommendation.idMal,
          title: n.mediaRecommendation.title?.english || n.mediaRecommendation.title?.romaji,
          imageUrl: n.mediaRecommendation.coverImage?.large,
          score: n.mediaRecommendation.averageScore ? n.mediaRecommendation.averageScore / 10 : null
        }
      }));

    if (recs.length > 0) return recs;
  } catch (err) {
    console.warn(`AniList recommendation query failed for ${malId}:`, err.message);
  }

  // Smart local MongoDB Fallback: find anime with matching genres
  try {
    const currentAnime = await Anime.findOne({ malId: numericId });
    if (currentAnime && currentAnime.genres && currentAnime.genres.length > 0) {
      const localRecs = await Anime.find({
        genres: { $in: currentAnime.genres },
        malId: { $ne: numericId }
      })
        .sort({ score: -1 })
        .limit(10);

      return localRecs.map(item => ({
        entry: {
          malId: item.malId,
          mal_id: item.malId,
          title: item.title,
          imageUrl: item.imageUrl,
          score: item.score
        }
      }));
    }
  } catch (localErr) {
    console.error('Local recommendation fallback error:', localErr.message);
  }

  return [];
};

const getAnimeReviews = async (malId, page = 1) => {
  const numericId = parseInt(malId);
  const query = `
    query ($idMal: Int) {
      Media(idMal: $idMal, type: ANIME) {
        reviews(perPage: 5, sort: RATING_DESC) {
          nodes {
            id
            summary
            body(asHtml: false)
            score
            user {
              name
              avatar { large }
            }
            createdAt
          }
        }
      }
    }
  `;

  try {
    const data = await queryAniList(query, { idMal: numericId });
    const nodes = data?.Media?.reviews?.nodes || [];

    const reviews = nodes.map(r => ({
      user: {
        username: r.user?.name || 'AnimeFan',
        images: {
          jpg: {
            image_url: r.user?.avatar?.large || 'https://via.placeholder.com/40'
          }
        }
      },
      date: new Date(r.createdAt * 1000).toISOString(),
      score: Math.round(r.score / 10),
      review: r.summary || (r.body ? r.body.slice(0, 300) : '')
    }));

    return {
      data: reviews,
      pagination: { last_visible_page: 1, has_next_page: false }
    };
  } catch (err) {
    return {
      data: [],
      pagination: { last_visible_page: 1, has_next_page: false }
    };
  }
};

// ==========================================
// MANGA API METHODS
// ==========================================

const fetchMangaById = async (malId, forceRefresh = false) => {
  const numericId = parseInt(malId);

  // Check MongoDB cache first unless a forced refresh is requested
  if (!forceRefresh) {
    const cached = await Manga.findOne({ malId: numericId });
    if (cached) return cached;
  }

  const isAniListOnly = numericId < 0;
  const query = `
    query ($lookupId: Int) {
      Media(${isAniListOnly ? 'id' : 'idMal'}: $lookupId, type: MANGA) {
        id
        idMal
        isAdult
        title { romaji english native }
        synonyms
        description(asHtml: false)
        bannerImage
        coverImage { large extraLarge }
        chapters
        volumes
        status
        format
        countryOfOrigin
        startDate { year month day }
        endDate { year month day }
        averageScore
        popularity
        genres
        staff(perPage: 3) {
          edges {
            role
            node { name { full } }
          }
        }
      }
    }
  `;

  try {
    const data = await queryAniList(query, { lookupId: isAniListOnly ? Math.abs(numericId) : numericId });
    if (!data?.Media) return null;

    const mangaData = transformMangaData(data.Media);
    const manga = await Manga.findOneAndUpdate(
      { malId: mangaData.malId },
      mangaData,
      { upsert: true, new: true }
    );
    return manga;
  } catch (err) {
    console.error(`Error fetching manga ${malId}:`, err.message);
    return null;
  }
};

const mapMangaStatusParam = (status) => {
  if (!status) return undefined;
  const s = status.toLowerCase();
  if (s === 'publishing' || s === 'releasing') return 'RELEASING';
  if (s === 'complete' || s === 'completed' || s === 'finished') return 'FINISHED';
  if (s === 'upcoming' || s === 'not yet published' || s === 'not_yet_released') return 'NOT_YET_RELEASED';
  return undefined;
};

const mapMangaTypeParam = (type) => {
  if (!type) return {};
  const t = type.toLowerCase();
  if (t === 'manga') return { format: 'MANGA', countryOfOrigin: 'JP' };
  if (t === 'novel' || t === 'light novel') return { format: 'NOVEL' };
  if (t === 'oneshot' || t === 'one-shot' || t === 'one_shot') return { format: 'ONE_SHOT' };
  if (t === 'manhwa') return { format: 'MANGA', countryOfOrigin: 'KR' };
  if (t === 'manhua') return { format: 'MANGA', countryOfOrigin: 'CN' };
  return {};
};

const searchManga = async (searchQuery, filters = {}) => {
  const page = Math.max(parseInt(filters.page) || 1, 1);
  const perPage = Math.min(Math.max(parseInt(filters.limit) || 25, 1), 50);
  // undefined omits the filter on AniList (returns both safe + adult); true/false filters strictly
  const isAdult = filters.isAdult === null ? undefined : (filters.isAdult !== undefined ? Boolean(filters.isAdult) : false);

  const query = `
    query ($search: String, $page: Int, $perPage: Int, $sort: [MediaSort], $genres: [String], $status: MediaStatus, $format: MediaFormat, $countryOfOrigin: CountryCode, $isAdult: Boolean) {
      Page(page: $page, perPage: $perPage) {
        pageInfo {
          currentPage
          hasNextPage
          lastPage
        }
        media(search: $search, type: MANGA, sort: $sort, genre_in: $genres, status: $status, format: $format, countryOfOrigin: $countryOfOrigin, isAdult: $isAdult) {
          id
          idMal
          title { romaji english native }
          description(asHtml: false)
          bannerImage
          coverImage { large extraLarge }
          chapters
          volumes
          status
          format
          countryOfOrigin
          startDate { year month day }
          averageScore
          popularity
          genres
          staff(perPage: 2) {
            edges {
              role
              node { name { full } }
            }
          }
        }
      }
    }
  `;

  const trimmedSearch = searchQuery && searchQuery.trim() ? searchQuery.trim() : undefined;
  const isAsc = filters.sort && filters.sort.toLowerCase() === 'asc';
  let sort = trimmedSearch ? ['SEARCH_MATCH', 'POPULARITY_DESC'] : ['POPULARITY_DESC'];
  if (filters.order_by === 'score') sort = [isAsc ? 'SCORE' : 'SCORE_DESC'];
  if (filters.order_by === 'title') sort = [isAsc ? 'TITLE_ROMAJI' : 'TITLE_ROMAJI_DESC'];
  if (filters.order_by === 'start_date' || filters.order_by === 'year') sort = [isAsc ? 'START_DATE' : 'START_DATE_DESC'];
  if (filters.order_by === 'popularity') sort = [isAsc ? 'POPULARITY' : 'POPULARITY_DESC'];

  const genreParam = filters.genre || filters.genres;
  const genreList = genreParam
    ? genreParam.split(',').map((g) => resolveGenreName(g.trim())).filter(Boolean)
    : [];
  const mappedStatus = mapMangaStatusParam(filters.status);
  const { format: mappedFormat, countryOfOrigin } = mapMangaTypeParam(filters.type);

  const variables = {
    search: trimmedSearch,
    page,
    perPage,
    sort,
    genres: genreList.length > 0 ? genreList : undefined,
    status: mappedStatus,
    format: mappedFormat,
    countryOfOrigin
  };
  if (isAdult !== undefined) variables.isAdult = isAdult;

  const data = await queryAniList(query, variables);

  const mediaList = data?.Page?.media || [];

  const mangaList = await Promise.all(
    mediaList.map(async (item) => {
      const mangaData = transformMangaData(item);
      return await Manga.findOneAndUpdate(
        { malId: mangaData.malId },
        mangaData,
        { upsert: true, new: true }
      );
    })
  );

  return {
    data: mangaList,
    pagination: {
      last_visible_page: data?.Page?.pageInfo?.lastPage || 1,
      has_next_page: data?.Page?.pageInfo?.hasNextPage || false,
      current_page: data?.Page?.pageInfo?.currentPage || page
    }
  };
};

const getTopManga = async (page = 1, limit = 25) => {
  const parsedPage = Math.max(parseInt(page) || 1, 1);
  const parsedLimit = Math.min(Math.max(parseInt(limit) || 25, 1), 50);

  const query = `
    query ($page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        pageInfo {
          currentPage
          hasNextPage
          lastPage
        }
        media(type: MANGA, isAdult: false, sort: SCORE_DESC) {
          id
          idMal
          title { romaji english native }
          description(asHtml: false)
          bannerImage
          coverImage { large extraLarge }
          chapters
          volumes
          status
          format
          countryOfOrigin
          startDate { year month day }
          averageScore
          popularity
          genres
          staff(perPage: 2) {
            edges {
              role
              node { name { full } }
            }
          }
        }
      }
    }
  `;

  const data = await queryAniList(query, { page: parsedPage, perPage: parsedLimit });
  const mediaList = data?.Page?.media || [];

  const mangaList = await Promise.all(
    mediaList.map(async (item) => {
      const mangaData = transformMangaData(item);
      return await Manga.findOneAndUpdate(
        { malId: mangaData.malId },
        mangaData,
        { upsert: true, new: true }
      );
    })
  );

  return {
    data: mangaList,
    pagination: {
      last_visible_page: data?.Page?.pageInfo?.lastPage || 1,
      has_next_page: data?.Page?.pageInfo?.hasNextPage || false,
      current_page: parsedPage
    }
  };
};

const getTrendingManga = async (page = 1, limit = 25) => {
  const parsedPage = Math.max(parseInt(page) || 1, 1);
  const parsedLimit = Math.min(Math.max(parseInt(limit) || 25, 1), 50);

  const query = `
    query ($page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        pageInfo {
          currentPage
          hasNextPage
          lastPage
        }
        media(type: MANGA, isAdult: false, sort: TRENDING_DESC) {
          id
          idMal
          title { romaji english native }
          description(asHtml: false)
          bannerImage
          coverImage { large extraLarge }
          chapters
          volumes
          status
          format
          countryOfOrigin
          startDate { year month day }
          averageScore
          popularity
          genres
          staff(perPage: 2) {
            edges {
              role
              node { name { full } }
            }
          }
        }
      }
    }
  `;

  const data = await queryAniList(query, { page: parsedPage, perPage: parsedLimit });
  const mediaList = data?.Page?.media || [];

  const mangaList = await Promise.all(
    mediaList.map(async (item) => {
      const mangaData = transformMangaData(item);
      return await Manga.findOneAndUpdate(
        { malId: mangaData.malId },
        mangaData,
        { upsert: true, new: true }
      );
    })
  );

  return {
    data: mangaList,
    pagination: {
      last_visible_page: data?.Page?.pageInfo?.lastPage || 1,
      has_next_page: data?.Page?.pageInfo?.hasNextPage || false,
      current_page: parsedPage
    }
  };
};

const getRandomManga = async () => {
  const randomPage = Math.floor(Math.random() * 10) + 1;
  const result = await getTopManga(randomPage, 10);
  if (result.data && result.data.length > 0) {
    const randomIndex = Math.floor(Math.random() * result.data.length);
    return result.data[randomIndex];
  }
  return null;
};

const getMangaPictures = async (malId) => {
  const manga = await Manga.findOne({ malId: parseInt(malId) });
  if (manga?.imageUrl) {
    return [{ jpg: { image_url: manga.imageUrl, large_image_url: manga.imageUrl } }];
  }
  return [];
};

const getMangaCharacters = async (malId) => {
  return [];
};

const getMangaRecommendations = async (malId) => {
  const numericId = parseInt(malId);
  const query = `
    query ($idMal: Int) {
      Media(idMal: $idMal, type: MANGA) {
        isAdult
        genres
        recommendations(perPage: 15, sort: RATING_DESC) {
          nodes {
            mediaRecommendation {
              id
              idMal
              isAdult
              genres
              title { english romaji }
              coverImage { large }
              averageScore
            }
          }
        }
      }
    }
  `;

  try {
    const data = await queryAniList(query, { idMal: numericId });
    const isSourceAdult = Boolean(
      data?.Media?.isAdult ||
      (Array.isArray(data?.Media?.genres) && data.Media.genres.includes('Hentai'))
    );
    const nodes = data?.Media?.recommendations?.nodes || [];
    const recs = nodes
      .filter((n) => {
        const m = n.mediaRecommendation;
        if (!m || !m.idMal) return false;
        const isRecAdult = Boolean(m.isAdult || (Array.isArray(m.genres) && m.genres.includes('Hentai')));
        return isSourceAdult ? isRecAdult : !isRecAdult;
      })
      .slice(0, 10)
      .map((n) => {
        const m = n.mediaRecommendation;
        return {
          malId: m.idMal,
          title: m.title?.english || m.title?.romaji || 'Unknown Title',
          titleEnglish: m.title?.english || null,
          titleRomaji: m.title?.romaji || null,
          imageUrl: m.coverImage?.large || null,
          score: m.averageScore ? m.averageScore / 10 : null
        };
      });
    if (recs.length > 0) return recs;
  } catch (err) {
    console.warn(`AniList manga recommendation query failed for ${malId}:`, err.message);
  }

  // Fallback: MongoDB genre match (strictly isolate adult/Hentai from non-adult)
  const current = await Manga.findOne({ malId: numericId });
  if (current && current.genres?.length > 0) {
    const isAdultSource = current.genres.includes('Hentai');
    const filter = isAdultSource
      ? { genres: 'Hentai', malId: { $ne: numericId } }
      : { genres: { $in: current.genres, $nin: ['Hentai'] }, malId: { $ne: numericId } };
    const recs = await Manga.find(filter).sort({ score: -1 }).limit(10);
    return recs;
  }
  return [];
};

const getHentaiManga = async (page = 1, limit = 25) => {
  const parsedPage = Math.max(parseInt(page) || 1, 1);
  const parsedLimit = Math.min(Math.max(parseInt(limit) || 25, 1), 50);

  const query = `
    query ($page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        pageInfo {
          currentPage
          hasNextPage
          lastPage
        }
        media(genre: "Hentai", type: MANGA, sort: POPULARITY_DESC) {
          id
          idMal
          title { romaji english native }
          description(asHtml: false)
          bannerImage
          coverImage { large extraLarge }
          chapters
          volumes
          status
          format
          countryOfOrigin
          startDate { year month day }
          averageScore
          popularity
          genres
          staff(perPage: 2) {
            edges {
              role
              node { name { full } }
            }
          }
        }
      }
    }
  `;

  try {
    const data = await queryAniList(query, { page: parsedPage, perPage: parsedLimit });
    const mediaList = data?.Page?.media || [];

    const mangaList = await Promise.all(
      mediaList.map(async (item) => {
        const mangaData = transformMangaData(item);
        if (!mangaData.genres.includes('Hentai')) {
          mangaData.genres.push('Hentai');
        }
        return await Manga.findOneAndUpdate(
          { malId: mangaData.malId },
          mangaData,
          { upsert: true, new: true }
        );
      })
    );

    return {
      data: mangaList,
      pagination: {
        last_visible_page: data?.Page?.pageInfo?.lastPage || 1,
        has_next_page: data?.Page?.pageInfo?.hasNextPage || false,
        current_page: parsedPage
      }
    };
  } catch (err) {
    console.error('Error fetching hentai manga:', err.message);
    return { data: [], pagination: { last_visible_page: 1, has_next_page: false, current_page: parsedPage } };
  }
};

// ==========================================
// CHARACTER API METHODS
// ==========================================

const fetchCharacterById = async (characterId) => {
  const numericId = parseInt(characterId);
  const cached = await Character.findOne({ malId: numericId });
  if (cached) return cached;

  const query = `
    query ($id: Int) {
      Character(id: $id) {
        id
        name { full native alternative }
        image { large }
        description(asHtml: false)
        favourites
        media(type: ANIME, sort: POPULARITY_DESC, perPage: 6) {
          edges {
            characterRole
            node {
              id
              idMal
              title { english romaji }
              coverImage { large extraLarge }
            }
            voiceActors(language: JAPANESE) {
              id
              name { full }
              image { large }
            }
          }
        }
      }
    }
  `;

  try {
    const data = await queryAniList(query, { id: numericId });
    if (!data?.Character) return null;

    const char = data.Character;
    const voiceActors = [];
    char.media?.edges?.forEach(e => {
      e.voiceActors?.forEach(va => {
        if (!voiceActors.some(v => v.name === va.name?.full)) {
          voiceActors.push({
            malId: va.id,
            name: va.name?.full,
            imageUrl: va.image?.large,
            language: 'Japanese'
          });
        }
      });
    });

    const newChar = {
      malId: char.id,
      name: char.name?.full || char.name?.native,
      nameKanji: char.name?.native,
      nicknames: char.name?.alternative || [],
      about: char.description ? char.description.replace(/<[^>]*>?/gm, '') : '',
      imageUrl: char.image?.large,
      favorites: char.favourites || 0,
      animeAppearances: char.media?.edges?.map(e => ({
        malId: e.node?.idMal || e.node?.id,
        title: e.node?.title?.english || e.node?.title?.romaji,
        imageUrl: e.node?.coverImage?.extraLarge || e.node?.coverImage?.large || '',
        role: e.characterRole === 'MAIN' ? 'Main' : 'Supporting'
      })) || [],
      voiceActors,
      lastUpdated: Date.now()
    };

    return await Character.findOneAndUpdate(
      { malId: newChar.malId },
      newChar,
      { upsert: true, new: true }
    );
  } catch (err) {
    console.error(`Error fetching character ${characterId}:`, err.message);
    return null;
  }
};

const getCharacterPictures = async (characterId) => {
  const char = await Character.findOne({ malId: parseInt(characterId) });
  if (char?.imageUrl) {
    return [{ jpg: { image_url: char.imageUrl } }];
  }
  return [];
};

// ==========================================
// SYNC CURRENTLY AIRING ANIME
// ==========================================

const syncCurrentlyAiring = async (targetPages = 2) => {
  const query = `
    query ($page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        pageInfo {
          currentPage
          hasNextPage
        }
        media(type: ANIME, status: RELEASING, sort: POPULARITY_DESC) {
          id
          idMal
          title { romaji english native }
          description(asHtml: false)
          bannerImage
          coverImage { large extraLarge }
          episodes
          duration
          status
          format
          countryOfOrigin
          startDate { year month day }
          season
          seasonYear
          averageScore
          popularity
          genres
          nextAiringEpisode { episode timeUntilAiring airingAt }
          studios(isMain: true) { nodes { name } }
        }
      }
    }
  `;

  let updatedCount = 0;
  for (let page = 1; page <= targetPages; page++) {
    const data = await queryAniList(query, { page, perPage: 25 });
    const mediaList = data?.Page?.media || [];
    if (mediaList.length === 0) break;

    for (const item of mediaList) {
      const animeData = transformAnimeData(item);
      if (item.nextAiringEpisode?.episode && item.nextAiringEpisode.episode > 1) {
        animeData.episodes = item.nextAiringEpisode.episode - 1;
      }
      await Anime.findOneAndUpdate(
        { malId: animeData.malId },
        { $set: animeData },
        { upsert: true, new: true }
      );
      updatedCount++;
    }

    if (!data?.Page?.pageInfo?.hasNextPage) break;
  }

  return { updatedCount };
};

module.exports = {
  // Anime
  fetchAnimeById,
  searchAnime,
  getTopAnime,
  getTrendingAnime,
  getAiringAnime,
  getSeasonalAnime,
  getRandomAnime,
  getAnimeCharacters,
  getAnimeStaff,
  getAnimePictures,
  getAnimeEpisodes,
  getAnimeRecommendations,
  getAnimeRelations,
  fetchAnimeExtras,
  getAnimeReviews,
  getHentaiAnime,
  syncCurrentlyAiring,

  // Manga
  fetchMangaById,
  searchManga,
  getTopManga,
  getTrendingManga,
  getRandomManga,
  getMangaPictures,
  getMangaCharacters,
  getMangaRecommendations,
  getMangaRelations,
  fetchMangaExtras,
  getHentaiManga,

  // Character
  fetchCharacterById,
  getCharacterPictures
};

