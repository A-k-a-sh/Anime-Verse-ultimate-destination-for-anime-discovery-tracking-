/**
 * Stream Manager & Fallback Engine
 * Orchestrates Cache -> ZokoExtractor (Tier 1) -> AnimeEmbedExtractor (Tier 2) -> HentaiMama (Adult/Tier 3)
 */
const AnimeStreamCache = require('../../models/AnimeStreamCache');
const Anime = require('../../models/Anime');
const { extractZokoStream } = require('./zokoExtractor');
const { extractAnimeEmbedStream } = require('./animeEmbedExtractor');
const { extractHentaiMamaStream } = require('./hentaiMamaExtractor');
const { extractWatchHentaiStream } = require('./watchHentaiExtractor');
const { fetchSkipTimes } = require('./aniSkipService');

const EXPIRY_BUFFER_MS = 5 * 60 * 1000; // Re-extract if signed URL expires within 5 minutes

function isStreamExpired(streamData) {
  if (!streamData || !streamData.expiresAt) return false;
  return Number(streamData.expiresAt) - Date.now() < EXPIRY_BUFFER_MS;
}

function isAdultDoc(animeDoc) {
  if (!animeDoc) return false;
  if (animeDoc.isAdult === true) return true;
  if (typeof animeDoc.rating === 'string' && /rx|hentai/i.test(animeDoc.rating)) return true;
  if (Array.isArray(animeDoc.genres)) {
    return animeDoc.genres.some((g) => /hentai|erotica/i.test(typeof g === 'string' ? g : g?.name || ''));
  }
  return false;
}

async function enrichSkipTimes(malId, episode, streamData) {
  if (streamData.intro && streamData.outro) {
    return streamData;
  }

  const aniSkip = await fetchSkipTimes(malId, episode);
  return {
    ...streamData,
    intro: streamData.intro || aniSkip.intro || null,
    outro: streamData.outro || aniSkip.outro || null
  };
}

async function getStreamSource(malId, episode, track = 'sub', explicitAnilistId = null) {
  const numMalId = parseInt(malId, 10);
  const numEpisode = parseInt(episode, 10);

  // 1. Check MongoDB TTL Cache
  try {
    const cached = await AnimeStreamCache.findOne({
      malId: numMalId,
      episode: numEpisode,
      track
    }).lean();

    if (cached && cached.data && cached.data.streamUrl && !isStreamExpired(cached.data)) {
      let result = cached.data;
      // Backfill AniSkip timestamps once for older cache entries lacking intro/outro
      if (!result.skipChecked && (!result.intro || !result.outro)) {
        result = await enrichSkipTimes(numMalId, numEpisode, result);
        result.skipChecked = true;
        AnimeStreamCache.updateOne(
          { malId: numMalId, episode: numEpisode, track },
          { $set: { data: result } }
        ).catch(() => {});
      }

      return {
        ...result,
        cached: true,
        provider: cached.provider
      };
    }
  } catch (cacheErr) {
    console.warn(`[StreamManager] Cache lookup warning: ${cacheErr.message}`);
  }

  // Look up anime metadata once for routing & fallback providers
  let animeDoc = null;
  try {
    animeDoc = await Anime.findOne(
      { malId: numMalId },
      'anilistId title titleRomaji titleEnglish rating genres isAdult year episodes'
    ).lean();
  } catch (docErr) {
    console.warn(`[StreamManager] Anime lookup warning: ${docErr.message}`);
  }

  const adultTitle = isAdultDoc(animeDoc);
  // Prefer Romaji first because adult providers overwhelmingly index by Romaji
  const candidateTitles = [
    ...new Set([animeDoc?.titleRomaji, animeDoc?.title, animeDoc?.titleEnglish].filter(Boolean))
  ];
  const matchMeta = { year: animeDoc?.year || null, episodes: animeDoc?.episodes || null };

  // Fast path for adult/hentai titles: HentaiMama (HLS) -> WatchHentai (MP4)
  if (adultTitle && candidateTitles.length > 0) {
    try {
      console.log(`[StreamManager] Attempting HentaiMama (adult fast-path) for MAL ${numMalId} Ep ${numEpisode}...`);
      const hmResult = await extractHentaiMamaStream(numMalId, numEpisode, candidateTitles, matchMeta);
      if (hmResult && hmResult.streamUrl) {
        const enriched = { ...hmResult, skipChecked: true };
        AnimeStreamCache.findOneAndUpdate(
          { malId: numMalId, episode: numEpisode, track },
          {
            malId: numMalId,
            episode: numEpisode,
            track,
            provider: 'hentaimama',
            data: enriched
          },
          { upsert: true, new: true }
        ).catch(err => console.warn(`[StreamManager] Failed to cache HentaiMama stream: ${err.message}`));

        return {
          ...enriched,
          cached: false
        };
      }
    } catch (hmErr) {
      console.warn(`[StreamManager] HentaiMama fast-path failed for MAL ${numMalId} Ep ${numEpisode}: ${hmErr.message}`);
    }

    try {
      console.log(`[StreamManager] Attempting WatchHentai (adult backup) for MAL ${numMalId} Ep ${numEpisode}...`);
      const whResult = await extractWatchHentaiStream(numMalId, numEpisode, candidateTitles, matchMeta);
      if (whResult && whResult.streamUrl) {
        const enriched = { ...whResult, skipChecked: true };
        AnimeStreamCache.findOneAndUpdate(
          { malId: numMalId, episode: numEpisode, track },
          {
            malId: numMalId,
            episode: numEpisode,
            track,
            provider: 'watchhentai',
            data: enriched
          },
          { upsert: true, new: true }
        ).catch(err => console.warn(`[StreamManager] Failed to cache WatchHentai stream: ${err.message}`));

        return {
          ...enriched,
          cached: false
        };
      }
    } catch (whErr) {
      console.warn(`[StreamManager] WatchHentai backup failed for MAL ${numMalId} Ep ${numEpisode}: ${whErr.message}`);
    }
  }

  // 2. Tier 1: ZokoAnime Extractor
  try {
    const zokoResult = await extractZokoStream(numMalId, numEpisode, track);
    if (zokoResult && zokoResult.streamUrl) {
      const enriched = {
        ...(await enrichSkipTimes(numMalId, numEpisode, zokoResult)),
        skipChecked: true
      };

      // Async cache save (non-blocking)
      AnimeStreamCache.findOneAndUpdate(
        { malId: numMalId, episode: numEpisode, track },
        {
          malId: numMalId,
          episode: numEpisode,
          track,
          provider: 'zoko',
          data: enriched
        },
        { upsert: true, new: true }
      ).catch(err => console.warn(`[StreamManager] Failed to cache stream: ${err.message}`));

      return {
        ...enriched,
        cached: false
      };
    }
  } catch (zokoErr) {
    console.warn(`[StreamManager] Tier 1 (Zoko) failed for MAL ${numMalId} Ep ${numEpisode}: ${zokoErr.message}`);
  }

  // 3. Tier 2: AnimeEmbed Extractor (temporarily disabled — origin timing out behind Cloudflare)
  // Set ENABLE_ANIMEEMBED=true in env to re-enable once animeembed.com recovers.
  if (process.env.ENABLE_ANIMEEMBED === 'true') {
    try {
      const aniId = explicitAnilistId || animeDoc?.anilistId;

      if (aniId) {
        console.log(`[StreamManager] Attempting Tier 2 (AnimeEmbed) with AniList ID ${aniId}...`);
        const animeEmbedResult = await extractAnimeEmbedStream(aniId, numEpisode, track);
        if (animeEmbedResult && animeEmbedResult.streamUrl) {
          const enriched = {
            ...(await enrichSkipTimes(numMalId, numEpisode, animeEmbedResult)),
            skipChecked: true
          };

          AnimeStreamCache.findOneAndUpdate(
            { malId: numMalId, episode: numEpisode, track },
            {
              malId: numMalId,
              episode: numEpisode,
              track,
              provider: 'animeembed',
              data: enriched
            },
            { upsert: true, new: true }
          ).catch(err => console.warn(`[StreamManager] Failed to cache AnimeEmbed stream: ${err.message}`));

          return {
            ...enriched,
            cached: false
          };
        }
      } else {
        console.warn(`[StreamManager] No AniList ID found for MAL ${numMalId}; skipping Tier 2`);
      }
    } catch (embedErr) {
      console.warn(`[StreamManager] Tier 2 (AnimeEmbed) failed: ${embedErr.message}`);
    }
  }

  // 4. Tier 3: HentaiMama fallback (if not already tried via adult fast-path)
  if (!adultTitle && candidateTitles.length > 0) {
    try {
      const hmResult = await extractHentaiMamaStream(numMalId, numEpisode, candidateTitles, matchMeta);
      if (hmResult && hmResult.streamUrl) {
        const enriched = { ...hmResult, skipChecked: true };
        AnimeStreamCache.findOneAndUpdate(
          { malId: numMalId, episode: numEpisode, track },
          {
            malId: numMalId,
            episode: numEpisode,
            track,
            provider: 'hentaimama',
            data: enriched
          },
          { upsert: true, new: true }
        ).catch(err => console.warn(`[StreamManager] Failed to cache HentaiMama stream: ${err.message}`));

        return {
          ...enriched,
          cached: false
        };
      }
    } catch (hmErr) {
      console.warn(`[StreamManager] Tier 3 (HentaiMama) failed: ${hmErr.message}`);
    }

    try {
      const whResult = await extractWatchHentaiStream(numMalId, numEpisode, candidateTitles, matchMeta);
      if (whResult && whResult.streamUrl) {
        const enriched = { ...whResult, skipChecked: true };
        AnimeStreamCache.findOneAndUpdate(
          { malId: numMalId, episode: numEpisode, track },
          {
            malId: numMalId,
            episode: numEpisode,
            track,
            provider: 'watchhentai',
            data: enriched
          },
          { upsert: true, new: true }
        ).catch(err => console.warn(`[StreamManager] Failed to cache WatchHentai stream: ${err.message}`));

        return {
          ...enriched,
          cached: false
        };
      }
    } catch (whErr) {
      console.warn(`[StreamManager] Tier 4 (WatchHentai) failed: ${whErr.message}`);
    }
  }

  throw new Error(`Failed to extract native stream for MAL ID ${numMalId} Ep ${numEpisode}`);
}

module.exports = {
  getStreamSource
};
