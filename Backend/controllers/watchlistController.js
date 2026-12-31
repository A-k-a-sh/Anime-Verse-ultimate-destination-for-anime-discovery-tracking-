const Watchlist = require('../models/Watchlist');
const aniListApi = require('../utils/aniListApi');

// @desc    Get user's watchlist
// @route   GET /api/watchlist
// @access  Private
const getWatchlist = async (req, res, next) => {
  try {
    const { status } = req.query;
    
    const query = { userId: req.user._id };
    if (status) query.status = status;

    const watchlist = await Watchlist.find(query).sort({ updatedAt: -1 });

    // Return cached data immediately, don't wait for API calls
    // This prevents slow response times and rate limit issues
    const populatedWatchlist = await Promise.all(watchlist.map(async (item) => {
      const itemObj = item.toObject();
      let animeData = itemObj.animeData;
      
      // If animeData is missing or incomplete, try to get from cache
      if (!animeData || !animeData.title || !animeData.imageUrl) {
        console.log(`Missing data for ${itemObj.isManga ? 'manga' : 'anime'} ${itemObj.malId}, checking cache...`);
        const CacheModel = itemObj.isManga ? require('../models/Manga') : require('../models/Anime');
        const cached = await CacheModel.findOne({ malId: itemObj.malId });
        
        if (cached) {
          const cachedObj = cached.toObject ? cached.toObject() : cached;
          animeData = {
            title: cachedObj.title || cachedObj.titleEnglish || animeData?.title || 'Unknown',
            imageUrl: cachedObj.imageUrl || animeData?.imageUrl || null,
            episodes: itemObj.isManga ? (cachedObj.chapters || animeData?.episodes || 0) : (cachedObj.episodes || animeData?.episodes || 0)
          };
          
          // Update the database entry for future requests
          await Watchlist.updateOne(
            { _id: itemObj._id },
            { $set: { animeData } }
          );
          
          console.log(`Updated cache data for ${itemObj.malId}:`, animeData);
        }
      }
      
      const anime = {
        ...(animeData || { title: 'Unknown' }),
        malId: itemObj.malId,
        isManga: itemObj.isManga || false
      };
      
      return {
        ...itemObj,
        anime
      };
    }));

    res.json({
      success: true,
      data: populatedWatchlist
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Add anime/manga to watchlist
// @route   POST /api/watchlist
// @access  Private
const addToWatchlist = async (req, res, next) => {
  try {
    const { malId, status = 'plan-to-watch', episodesWatched = 0, userRating, isManga = false } = req.body;
    const normalizedIsManga = Boolean(isManga);

    // Check if already in watchlist first (scoped by media type)
    const existing = await Watchlist.findOne({
      userId: req.user._id,
      malId,
      isManga: normalizedIsManga
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'Already in watchlist'
      });
    }

    // Get data from cache ONLY - never make API calls here to avoid blocking
    const CacheModel = isManga ? require('../models/Manga') : require('../models/Anime');
    const cached = await CacheModel.findOne({ malId });
    
    console.log(`Adding ${isManga ? 'manga' : 'anime'} ${malId} to watchlist. Cached:`, !!cached);
    
    let contentData;
    if (cached) {
      // Use cached data - convert Mongoose doc to plain object
      const cachedObj = cached.toObject ? cached.toObject() : cached;
      console.log('Cached data fields:', { 
        title: cachedObj.title, 
        titleEnglish: cachedObj.titleEnglish,
        imageUrl: cachedObj.imageUrl,
        hasImages: !!cachedObj.images,
        chapters: cachedObj.chapters,
        episodes: cachedObj.episodes
      });
      
      contentData = {
        title: cachedObj.title || cachedObj.titleEnglish || `${isManga ? 'Manga' : 'Anime'} #${malId}`,
        imageUrl: cachedObj.imageUrl || cachedObj.images?.jpg?.large_image_url || cachedObj.images?.jpg?.image_url || null,
        episodes: isManga ? (cachedObj.chapters || 0) : (cachedObj.episodes || 0)
      };
    } else {
      // No cache - use minimal placeholder AND trigger background fetch
      console.log('No cache found, using placeholder and fetching in background');
      contentData = {
        title: `${isManga ? 'Manga' : 'Anime'} #${malId}`,
        imageUrl: null,
        episodes: 0
      };
      
      // Trigger background fetch to cache the data (don't wait for it)
      const fetchPromise = isManga 
        ? aniListApi.fetchMangaById(malId)
        : aniListApi.fetchAnimeById(malId);
      
      fetchPromise.then(async (data) => {
        console.log(`Background fetch complete for ${isManga ? 'manga' : 'anime'} ${malId}`);
        // Update the watchlist item with fetched data
        const dataObj = data.toObject ? data.toObject() : data;
        await Watchlist.updateOne(
          { userId: req.user._id, malId, isManga: normalizedIsManga },
          {
            $set: {
              animeData: {
                title: dataObj.title || dataObj.titleEnglish,
                imageUrl: dataObj.imageUrl,
                episodes: normalizedIsManga ? (dataObj.chapters || 0) : (dataObj.episodes || 0)
              }
            }
          }
        );
        console.log(`Updated watchlist entry with fresh data for ${malId}`);
      }).catch(err => {
        console.error(`Background fetch failed for ${isManga ? 'manga' : 'anime'} ${malId}:`, err.message);
      });
    }
    
    console.log('Saving to watchlist:', contentData);

    const watchlistItem = await Watchlist.create({
      userId: req.user._id,
      malId,
      animeData: {
        title: contentData.title,
        imageUrl: contentData.imageUrl,
        episodes: contentData.episodes
      },
      status,
      episodesWatched,
      userRating,
      isManga
    });

    res.status(201).json({
      success: true,
      message: isManga ? 'Added to reading list' : 'Added to watchlist',
      data: {
        ...watchlistItem.toObject(),
        anime: {
          title: contentData.title,
          imageUrl: contentData.imageUrl,
          episodes: contentData.episodes,
          malId,
          isManga
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update watchlist entry
// @route   PUT /api/watchlist/:id
// @access  Private
const updateWatchlistItem = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, episodesWatched, userRating, isFavorite } = req.body;

    const watchlistItem = await Watchlist.findOne({
      _id: id,
      userId: req.user._id
    });

    if (!watchlistItem) {
      return res.status(404).json({
        success: false,
        message: 'Watchlist entry not found'
      });
    }

    if (status !== undefined) watchlistItem.status = status;
    if (episodesWatched !== undefined) watchlistItem.episodesWatched = episodesWatched;
    if (userRating !== undefined) watchlistItem.userRating = userRating;
    if (isFavorite !== undefined) watchlistItem.isFavorite = isFavorite;

    await watchlistItem.save();

    // Return cached data with malId and isManga to avoid rate limits and keep shape consistent
    const anime = {
      ...(watchlistItem.animeData || { title: 'Unknown' }),
      malId: watchlistItem.malId,
      isManga: watchlistItem.isManga || false
    };

    res.json({
      success: true,
      message: 'Watchlist updated',
      data: {
        ...watchlistItem.toObject(),
        anime
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Remove from watchlist
// @route   DELETE /api/watchlist/:id
// @access  Private
const removeFromWatchlist = async (req, res, next) => {
  try {
    const { id } = req.params;

    const watchlistItem = await Watchlist.findOne({
      _id: id,
      userId: req.user._id
    });

    if (!watchlistItem) {
      return res.status(404).json({
        success: false,
        message: 'Watchlist entry not found'
      });
    }

    await watchlistItem.deleteOne();

    res.json({
      success: true,
      message: 'Removed from watchlist'
    });
  } catch (error) {
    next(error);
  }
};

// Escape a value for CSV following RFC-4180 and neutralize formula injection
const escapeCsvCell = (value) => {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

// @desc    Export user's watchlist as JSON or CSV
// @route   GET /api/watchlist/export?format=json|csv
// @access  Private
const exportWatchlist = async (req, res, next) => {
  try {
    const format = String(req.query.format || 'json').toLowerCase();
    if (format !== 'json' && format !== 'csv') {
      return res.status(400).json({
        success: false,
        message: 'Invalid export format. Use "json" or "csv".'
      });
    }

    const items = await Watchlist.find({ userId: req.user._id })
      .sort({ updatedAt: -1 })
      .lean();

    const exportRows = items.map((item) => ({
      malId: item.malId,
      title: item.animeData?.title || '',
      type: item.isManga ? 'manga' : 'anime',
      status: item.status,
      episodesWatched: item.episodesWatched || 0,
      totalEpisodes: item.animeData?.episodes || 0,
      userRating: item.userRating ?? '',
      isFavorite: Boolean(item.isFavorite),
      imageUrl: item.animeData?.imageUrl || '',
      startedAt: item.startedAt ? new Date(item.startedAt).toISOString() : '',
      completedAt: item.completedAt ? new Date(item.completedAt).toISOString() : '',
      updatedAt: item.updatedAt ? new Date(item.updatedAt).toISOString() : ''
    }));

    const dateStamp = new Date().toISOString().slice(0, 10);

    if (format === 'csv') {
      const headers = [
        'malId',
        'title',
        'type',
        'status',
        'episodesWatched',
        'totalEpisodes',
        'userRating',
        'isFavorite',
        'imageUrl',
        'startedAt',
        'completedAt',
        'updatedAt'
      ];
      const csvLines = [
        headers.join(','),
        ...exportRows.map((row) => headers.map((h) => escapeCsvCell(row[h])).join(','))
      ];

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="watchlist-${dateStamp}.csv"`);
      return res.status(200).send(csvLines.join('\r\n'));
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="watchlist-${dateStamp}.json"`);
    return res.status(200).send(JSON.stringify({
      exportedAt: new Date().toISOString(),
      count: exportRows.length,
      entries: exportRows
    }, null, 2));
  } catch (error) {
    next(error);
  }
};

const STATUS_MAP = {
  watching: 'watching',
  reading: 'watching',
  completed: 'completed',
  'plan to watch': 'plan-to-watch',
  'plan to read': 'plan-to-watch',
  'plan-to-watch': 'plan-to-watch',
  dropped: 'dropped',
  'on-hold': 'watching',
  'on hold': 'watching'
};

const extractXmlTag = (block, tagName) => {
  const match = block.match(new RegExp(`<${tagName}>([\\s\\S]*?)<\\/${tagName}>`, 'i'));
  if (!match) return '';
  let value = match[1].trim();
  const cdata = value.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/);
  if (cdata) {
    value = cdata[1].trim();
  }
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
};

const parseMalXml = (xml) => {
  const parsed = [];
  const blockRegex = /<(anime|manga)>([\s\S]*?)<\/\1>/gi;
  let match;
  while ((match = blockRegex.exec(xml)) !== null) {
    const isManga = match[1].toLowerCase() === 'manga';
    const block = match[2];
    const idRaw = isManga
      ? (extractXmlTag(block, 'manga_mangadb_id') || extractXmlTag(block, 'series_animedb_id'))
      : extractXmlTag(block, 'series_animedb_id');
    const title = isManga
      ? (extractXmlTag(block, 'manga_title') || extractXmlTag(block, 'series_title'))
      : extractXmlTag(block, 'series_title');
    const episodesTotalRaw = isManga
      ? extractXmlTag(block, 'manga_chapters')
      : extractXmlTag(block, 'series_episodes');
    const watchedRaw = isManga
      ? extractXmlTag(block, 'my_read_chapters')
      : extractXmlTag(block, 'my_watched_episodes');
    const scoreRaw = extractXmlTag(block, 'my_score');
    const statusRaw = extractXmlTag(block, 'my_status');

    parsed.push({
      malId: parseInt(idRaw, 10),
      title,
      isManga,
      status: statusRaw,
      episodesWatched: parseInt(watchedRaw, 10) || 0,
      episodes: parseInt(episodesTotalRaw, 10) || 0,
      userRating: parseFloat(scoreRaw) || null
    });
  }
  return parsed;
};

// @desc    Import watchlist entries from MyAnimeList XML or JSON array
// @route   POST /api/watchlist/import/mal
// @access  Private
const importFromMAL = async (req, res, next) => {
  try {
    const { entries, xml } = req.body || {};

    let rawEntries = [];
    if (typeof xml === 'string' && xml.trim().length > 0) {
      rawEntries = parseMalXml(xml);
    } else if (Array.isArray(entries)) {
      rawEntries = entries;
    } else {
      return res.status(400).json({
        success: false,
        message: 'Provide either an "entries" array or a raw "xml" string.'
      });
    }

    const capped = rawEntries.slice(0, 500);
    let skipped = Math.max(0, rawEntries.length - capped.length);
    const ops = [];
    const seenKeys = new Set();

    for (const entry of capped) {
      if (!entry || typeof entry !== 'object') {
        skipped += 1;
        continue;
      }

      const malId = parseInt(entry.malId ?? entry.mal_id ?? entry.series_animedb_id ?? entry.manga_mangadb_id, 10);
      if (!Number.isInteger(malId) || malId === 0) {
        skipped += 1;
        continue;
      }

      const isManga = Boolean(
        entry.isManga === true ||
        String(entry.type || '').toLowerCase() === 'manga'
      );

      const dedupeKey = `${malId}:${isManga}`;
      if (seenKeys.has(dedupeKey)) {
        skipped += 1;
        continue;
      }
      seenKeys.add(dedupeKey);

      const rawStatus = String(entry.status || entry.my_status || 'plan-to-watch').trim().toLowerCase();
      const mappedStatus = STATUS_MAP[rawStatus] || 'plan-to-watch';

      const episodesWatched = Math.max(
        0,
        parseInt(entry.episodesWatched ?? entry.my_watched_episodes ?? entry.my_read_chapters ?? 0, 10) || 0
      );
      const totalEpisodes = Math.max(
        0,
        parseInt(entry.totalEpisodes ?? entry.episodes ?? entry.chapters ?? 0, 10) || 0
      );

      const rawRating = entry.userRating ?? entry.my_score ?? entry.score;
      let userRating = null;
      if (rawRating !== undefined && rawRating !== null && rawRating !== '') {
        const parsedRating = parseFloat(rawRating);
        if (Number.isFinite(parsedRating) && parsedRating > 0 && parsedRating <= 10) {
          userRating = parsedRating;
        }
      }

      const title = String(entry.title || entry.series_title || entry.manga_title || `${isManga ? 'Manga' : 'Anime'} #${malId}`).trim();
      const imageUrl = entry.imageUrl || null;
      const isFavorite = Boolean(entry.isFavorite);

      const setFields = {
        status: mappedStatus,
        episodesWatched,
        userRating,
        isFavorite,
        'animeData.title': title,
        'animeData.episodes': totalEpisodes
      };
      if (imageUrl) {
        setFields['animeData.imageUrl'] = imageUrl;
      }

      ops.push({
        updateOne: {
          filter: { userId: req.user._id, malId, isManga },
          update: {
            $set: setFields,
            $setOnInsert: {
              userId: req.user._id,
              malId,
              isManga
            }
          },
          upsert: true
        }
      });
    }

    if (ops.length === 0) {
      return res.json({
        success: true,
        data: { imported: 0, updated: 0, skipped }
      });
    }

    const result = await Watchlist.bulkWrite(ops, { ordered: false });
    const imported = result.upsertedCount || 0;
    const updated = result.modifiedCount || 0;

    return res.json({
      success: true,
      data: { imported, updated, skipped }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get user's watchlist stats
// @route   GET /api/watchlist/stats
// @access  Private
const getWatchlistStats = async (req, res, next) => {
  try {
    const watchlist = await Watchlist.find({ userId: req.user._id }).lean();

    const mangaCount = watchlist.filter(item => item.isManga).length;
    const animeCount = watchlist.length - mangaCount;

    const stats = {
      totalAnime: watchlist.length,
      animeCount,
      mangaCount,
      watching: watchlist.filter(item => item.status === 'watching').length,
      completed: watchlist.filter(item => item.status === 'completed').length,
      planToWatch: watchlist.filter(item => item.status === 'plan-to-watch').length,
      dropped: watchlist.filter(item => item.status === 'dropped').length,
      totalEpisodesWatched: watchlist.reduce((sum, item) => sum + (item.episodesWatched || 0), 0),
      favoriteCount: watchlist.filter(item => item.isFavorite).length
    };

    // Calculate average rating and 1–10 score distribution (only for rated entries)
    const ratedAnime = watchlist.filter(item => item.userRating !== null && item.userRating !== undefined && item.userRating > 0);
    stats.averageRating = ratedAnime.length > 0
      ? (ratedAnime.reduce((sum, item) => sum + item.userRating, 0) / ratedAnime.length).toFixed(1)
      : 0;

    const scoreBuckets = new Map();
    for (let s = 1; s <= 10; s++) {
      scoreBuckets.set(s, 0);
    }
    for (const item of ratedAnime) {
      const bucket = Math.min(10, Math.max(1, Math.round(item.userRating)));
      scoreBuckets.set(bucket, (scoreBuckets.get(bucket) || 0) + 1);
    }
    stats.scoreDistribution = Array.from(scoreBuckets.entries()).map(([score, count]) => ({
      score,
      count
    }));

    // Build top 6 genre distribution from animeData.genres (falling back to cached Anime/Manga docs)
    const missingAnimeIds = watchlist
      .filter(item => !item.isManga && (!Array.isArray(item.animeData?.genres) || item.animeData.genres.length === 0))
      .map(item => item.malId);
    const missingMangaIds = watchlist
      .filter(item => item.isManga && (!Array.isArray(item.animeData?.genres) || item.animeData.genres.length === 0))
      .map(item => item.malId);

    const animeGenresMap = new Map();
    if (missingAnimeIds.length > 0) {
      const Anime = require('../models/Anime');
      const docs = await Anime.find({ malId: { $in: missingAnimeIds } }).select('malId genres').lean();
      for (const doc of docs) {
        if (Array.isArray(doc.genres)) animeGenresMap.set(doc.malId, doc.genres);
      }
    }

    const mangaGenresMap = new Map();
    if (missingMangaIds.length > 0) {
      const Manga = require('../models/Manga');
      const docs = await Manga.find({ malId: { $in: missingMangaIds } }).select('malId genres').lean();
      for (const doc of docs) {
        if (Array.isArray(doc.genres)) mangaGenresMap.set(doc.malId, doc.genres);
      }
    }

    const genreCounts = new Map();
    for (const item of watchlist) {
      const genres = (Array.isArray(item.animeData?.genres) && item.animeData.genres.length > 0)
        ? item.animeData.genres
        : (item.isManga ? mangaGenresMap.get(item.malId) : animeGenresMap.get(item.malId)) || [];

      for (const rawGenre of genres) {
        const genre = typeof rawGenre === 'string' ? rawGenre.trim() : '';
        if (!genre) continue;
        genreCounts.set(genre, (genreCounts.get(genre) || 0) + 1);
      }
    }

    stats.genreDistribution = Array.from(genreCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 6)
      .map(([genre, count]) => ({ genre, count }));

    // Calculate total days watched (assuming 24 min per episode)
    stats.totalDaysWatched = ((stats.totalEpisodesWatched * 24) / 60 / 24).toFixed(1);

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getWatchlist,
  addToWatchlist,
  updateWatchlistItem,
  removeFromWatchlist,
  exportWatchlist,
  importFromMAL,
  getWatchlistStats
};
