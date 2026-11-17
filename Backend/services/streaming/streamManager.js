/**
 * Stream Manager & Fallback Engine
 * Orchestrates Cache -> ZokoExtractor (Tier 1) -> AnimeEmbedExtractor (Tier 2)
 */
const AnimeStreamCache = require('../../models/AnimeStreamCache');
const Anime = require('../../models/Anime');
const { extractZokoStream } = require('./zokoExtractor');
const { extractAnimeEmbedStream } = require('./animeEmbedExtractor');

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
      return {
        ...cached.data,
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
      // Async cache save (non-blocking)
      AnimeStreamCache.findOneAndUpdate(
        { malId: numMalId, episode: numEpisode, track },
        {
          malId: numMalId,
          episode: numEpisode,
          track,
          provider: 'zoko',
          data: zokoResult
        },
        { upsert: true, new: true }
      ).catch(err => console.warn(`[StreamManager] Failed to cache stream: ${err.message}`));

      return {
        ...zokoResult,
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
        AnimeStreamCache.findOneAndUpdate(
          { malId: numMalId, episode: numEpisode, track },
          {
            malId: numMalId,
            episode: numEpisode,
            track,
            provider: 'animeembed',
            data: animeEmbedResult
          },
          { upsert: true, new: true }
        ).catch(err => console.warn(`[StreamManager] Failed to cache AnimeEmbed stream: ${err.message}`));

        return {
          ...animeEmbedResult,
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
