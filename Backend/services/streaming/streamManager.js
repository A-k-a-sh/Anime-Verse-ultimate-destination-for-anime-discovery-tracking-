/**
 * Stream Manager & Fallback Engine
 * Orchestrates Cache -> ZokoExtractor (Tier 1) -> AnimeEmbedExtractor (Tier 2)
 */
const AnimeStreamCache = require('../../models/AnimeStreamCache');
const Anime = require('../../models/Anime');
const { extractZokoStream } = require('./zokoExtractor');
const { extractAnimeEmbedStream } = require('./animeEmbedExtractor');
const { fetchSkipTimes } = require('./aniSkipService');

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

    if (cached && cached.data && cached.data.streamUrl) {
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

  // 3. Tier 2: AnimeEmbed Extractor (AniList ID needed)
  try {
    let aniId = explicitAnilistId;
    if (!aniId) {
      const animeDoc = await Anime.findOne({ malId: numMalId }, 'anilistId').lean();
      aniId = animeDoc?.anilistId;
    }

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

  throw new Error(`Failed to extract native stream for MAL ID ${numMalId} Ep ${numEpisode}`);
}

module.exports = {
  getStreamSource
};
