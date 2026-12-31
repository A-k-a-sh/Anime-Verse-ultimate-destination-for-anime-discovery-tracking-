/**
 * WatchHentai Direct MP4 Stream Extractor (Adult Fallback Provider)
 * Persistent malId -> slug/playerUrl mapping + whDecodeMediaUrl decoding (480p / 720p / 1080p)
 */
const StreamProviderMapping = require('../../models/StreamProviderMapping');

const PROVIDER = 'watchhentai';
const BASE_URL = 'https://watchhentai.net';
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

const MATCH_THRESHOLD = 0.78;
const NEGATIVE_CACHE_MS = 6 * 60 * 60 * 1000; // 6 hours
const RETRY_DELAY_MS = 400;

function createExtractorError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

function normalizeTitle(str) {
  if (!str) return '';
  return str
    .toLowerCase()
    .replace(/\b(the animation|uncensored|ova|special|season|part|id)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractNumbers(str) {
  const normalized = normalizeTitle(str);
  const matches = normalized.match(/\b\d+\b/g) || [];
  if (/\bii\b/.test(normalized)) matches.push('2');
  if (/\biii\b/.test(normalized)) matches.push('3');
  if (/\biv\b/.test(normalized)) matches.push('4');
  return new Set(matches);
}

function getBigrams(str) {
  const s = str.replace(/\s+/g, '');
  const bigrams = new Set();
  for (let i = 0; i < s.length - 1; i++) {
    bigrams.add(s.slice(i, i + 2));
  }
  return bigrams;
}

function similarityScore(target, candidate) {
  const na = normalizeTitle(target);
  const nb = normalizeTitle(candidate);
  if (!na || !nb) return 0;
  if (na === nb) return 1;

  const ta = new Set(na.split(' '));
  const tb = new Set(nb.split(' '));
  let tokenMatches = 0;
  for (const t of ta) {
    if (tb.has(t)) tokenMatches++;
  }
  const tokenScore = (2 * tokenMatches) / (ta.size + tb.size);

  const ba = getBigrams(na);
  const bb = getBigrams(nb);
  let bigramMatches = 0;
  for (const g of ba) {
    if (bb.has(g)) bigramMatches++;
  }
  const diceScore = ba.size + bb.size > 0 ? (2 * bigramMatches) / (ba.size + bb.size) : 0;

  let score = Math.max(tokenScore, diceScore);

  const numsA = extractNumbers(target);
  const numsB = extractNumbers(candidate);
  if (numsA.size !== numsB.size || [...numsA].some((n) => !numsB.has(n))) {
    score -= 0.2;
  }

  return Math.max(0, Math.min(1, score));
}

function extractSlug(url) {
  const match = url.match(/\/series\/([^/]+)\/?/);
  return match ? match[1] : null;
}

function slugToTitle(slug) {
  if (!slug) return '';
  // Strip trailing -id-01 / -id-02 suffix WatchHentai appends to slugs
  return slug.replace(/-id-\d+$/i, '').replace(/-/g, ' ');
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&#038;/g, '&')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'");
}

/**
 * Decode WatchHentai obfuscated media URL:
 * base64url -> XOR (13 + i % 17) -> reverse -> base64
 */
function decodeMediaUrl(encoded) {
  let s = encoded.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const x = Buffer.from(s, 'base64').toString('binary');
  const k = 13;
  let r = '';
  for (let i = 0; i < x.length; i++) {
    r += String.fromCharCode(x.charCodeAt(i) ^ ((k + (i % 17)) & 255));
  }
  return Buffer.from(r.split('').reverse().join(''), 'base64').toString('utf8');
}

function parseSearchCandidates(html) {
  const byUrl = new Map();
  const anchorRegex = /<a[^>]+href=["'](https:\/\/watchhentai\.net\/series\/[a-z0-9-]+\/?)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = anchorRegex.exec(html)) !== null) {
    const url = match[1].endsWith('/') ? match[1] : `${match[1]}/`;
    const slug = extractSlug(url);
    if (!slug) continue;

    const innerText = decodeHtmlEntities(match[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
    const existing = byUrl.get(url) || { url, slug, title: slugToTitle(slug), year: null };

    if (innerText && innerText.length >= 2 && innerText.length <= 160) {
      if (existing.title === slugToTitle(slug) || innerText.length > existing.title.length) {
        existing.title = innerText;
      }
    }

    const snippet = html.slice(match.index, match.index + 500);
    const yearMatch = snippet.match(/\b(19\d{2}|20\d{2})\b/);
    if (yearMatch && !existing.year) {
      existing.year = parseInt(yearMatch[1], 10);
    }

    byUrl.set(url, existing);
  }
  return [...byUrl.values()];
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 8000, retries = 1) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...options, signal: controller.signal });
      clearTimeout(timeoutId);
      if ((res.status === 429 || res.status >= 500) && attempt < retries) {
        await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
        continue;
      }
      return res;
    } catch (err) {
      clearTimeout(timeoutId);
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
        continue;
      }
    }
  }
  throw createExtractorError('UPSTREAM_ERROR', `WatchHentai request failed: ${lastErr?.message || 'unknown error'}`);
}

async function loadMapping(malId) {
  try {
    return await StreamProviderMapping.findOne({ malId, provider: PROVIDER }).lean();
  } catch (err) {
    console.warn(`[WatchHentai] Mapping load warning for MAL ${malId}: ${err.message}`);
    return null;
  }
}

async function saveMapping(malId, update) {
  try {
    await StreamProviderMapping.findOneAndUpdate(
      { malId, provider: PROVIDER },
      { $set: { ...update, malId, provider: PROVIDER } },
      { upsert: true, new: true }
    );
  } catch (err) {
    console.warn(`[WatchHentai] Mapping save warning for MAL ${malId}: ${err.message}`);
  }
}

async function fetchSearchCandidates(query) {
  const searchUrl = `${BASE_URL}/?s=${encodeURIComponent(query)}`;
  const res = await fetchWithTimeout(searchUrl, {
    headers: {
      'User-Agent': USER_AGENT,
      'Referer': `${BASE_URL}/`
    }
  });
  if (!res.ok) return [];
  return parseSearchCandidates(await res.text());
}

function buildShortFallbackQuery(normalizedQuery) {
  const words = normalizedQuery.split(' ').filter(Boolean);
  if (words.length <= 1) return null;
  const fallback = words[0].length >= 4 ? words[0] : words.slice(0, 2).join(' ');
  return fallback !== normalizedQuery ? fallback : null;
}

async function searchSeries(malId, titles, meta = {}) {
  const uniqueTitles = [...new Set(titles.filter(Boolean))];
  let best = null;
  let bestScore = 0;

  const scoreCandidates = (title, candidates) => {
    for (const candidate of candidates) {
      const titleScore = similarityScore(title, candidate.title);
      const slugScore = similarityScore(title, slugToTitle(candidate.slug));
      let score = Math.max(titleScore, slugScore);

      if (meta.year && candidate.year && Number(meta.year) === Number(candidate.year)) {
        score = Math.min(1, score + 0.05);
      }

      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
  };

  for (const title of uniqueTitles) {
    const query = normalizeTitle(title);
    if (!query) continue;

    const candidates = await fetchSearchCandidates(query);
    scoreCandidates(title, candidates);

    if (bestScore < MATCH_THRESHOLD) {
      const shortQuery = buildShortFallbackQuery(query);
      if (shortQuery) {
        const shortCandidates = await fetchSearchCandidates(shortQuery);
        scoreCandidates(title, shortCandidates);
      }
    }

    if (bestScore >= 0.95) break;
  }

  if (!best || bestScore < MATCH_THRESHOLD) {
    await saveMapping(malId, {
      status: 'not_found',
      slug: null,
      seriesUrl: null,
      confidence: Number(bestScore.toFixed(2)),
      negativeExpiresAt: new Date(Date.now() + NEGATIVE_CACHE_MS)
    });
    const code = best ? 'MATCH_LOW_CONFIDENCE' : 'NOT_FOUND';
    throw createExtractorError(code, `WatchHentai match not found for MAL ${malId} (best score: ${bestScore.toFixed(2)})`);
  }

  await saveMapping(malId, {
    status: 'matched',
    slug: best.slug,
    seriesUrl: best.url,
    confidence: Number(bestScore.toFixed(2)),
    negativeExpiresAt: null
  });

  return best.url;
}

async function resolvePlayerUrl(malId, seriesUrl, numEpisode) {
  const seriesRes = await fetchWithTimeout(seriesUrl, {
    headers: {
      'User-Agent': USER_AGENT,
      'Referer': `${BASE_URL}/`
    }
  });
  if (!seriesRes.ok) {
    throw createExtractorError('UPSTREAM_ERROR', `WatchHentai series HTTP ${seriesRes.status}`);
  }
  const seriesHtml = await seriesRes.text();
  const epLinks = [...new Set(seriesHtml.match(/https:\/\/watchhentai\.net\/videos\/[a-z0-9-]+\/?/gi) || [])];

  if (epLinks.length === 0) {
    throw createExtractorError('NOT_FOUND', 'No episode links found on WatchHentai series page');
  }

  const epRegex = new RegExp(`(?:episode-|ep-)${numEpisode}(?:-id-\\d+)?/?$`, 'i');
  const episodeUrl = epLinks.find((u) => epRegex.test(u));
  if (!episodeUrl) {
    throw createExtractorError('NOT_FOUND', `Episode ${numEpisode} not found on WatchHentai (${epLinks.length} available)`);
  }

  const epRes = await fetchWithTimeout(episodeUrl, {
    headers: {
      'User-Agent': USER_AGENT,
      'Referer': seriesUrl
    }
  });
  if (!epRes.ok) {
    throw createExtractorError('UPSTREAM_ERROR', `WatchHentai episode HTTP ${epRes.status}`);
  }
  const epHtml = await epRes.text();

  const altMatch = epHtml.match(/data-alternate-player-url=["']([^"']+)["']/i);
  const primaryMatch = epHtml.match(/data-primary-player-url=["']([^"']+)["']/i);
  const playerUrl = altMatch?.[1] || primaryMatch?.[1];
  if (!playerUrl) {
    throw createExtractorError('EMBED_MISSING', 'Player URL not found on WatchHentai episode page');
  }

  // Persist episode player URL for instant future lookups
  await StreamProviderMapping.updateOne(
    { malId, provider: PROVIDER },
    { $set: { [`episodes.${numEpisode}`]: playerUrl } }
  ).catch(() => {});

  return { playerUrl, refererUrl: episodeUrl };
}

function parseQualityValue(label) {
  const num = parseInt(String(label || '').replace(/[^\d]/g, ''), 10);
  return Number.isFinite(num) ? num : 0;
}

async function fetchStreamFromPlayerUrl(playerUrl, refererUrl) {
  const playerRes = await fetchWithTimeout(playerUrl, {
    headers: {
      'User-Agent': USER_AGENT,
      'Referer': refererUrl
    }
  });
  if (!playerRes.ok) {
    throw createExtractorError('UPSTREAM_ERROR', `WatchHentai player HTTP ${playerRes.status}`);
  }
  const html = await playerRes.text();

  const sourcesMatch = html.match(/var\s+whVjsSources\s*=\s*(\[[\s\S]*?\]);/);
  if (!sourcesMatch) {
    throw createExtractorError('EMBED_MISSING', 'whVjsSources not found in WatchHentai player HTML');
  }

  const rawSources = JSON.parse(sourcesMatch[1]);
  const decodedSources = rawSources
    .map((s) => {
      try {
        const url = decodeMediaUrl(s.file);
        if (!url || !url.startsWith('http')) return null;
        return { label: s.label || 'HD', url, selected: !!s.selected };
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .sort((a, b) => parseQualityValue(b.label) - parseQualityValue(a.label));

  if (decodedSources.length === 0) {
    throw createExtractorError('EMBED_MISSING', 'No decodable MP4 sources in WatchHentai payload');
  }

  const defaultSource = decodedSources.find((s) => s.selected) || decodedSources[0];

  return {
    success: true,
    provider: PROVIDER,
    streamUrl: defaultSource.url,
    format: 'mp4',
    sources: decodedSources.map(({ label, url }) => ({ label, url })),
    qualities: decodedSources.map((s) => s.label),
    subtitles: [],
    intro: null,
    outro: null
  };
}

async function extractWatchHentaiStream(malId, episode, titles = [], meta = {}) {
  const numMalId = parseInt(malId, 10);
  const numEpisode = parseInt(episode, 10);

  if (!titles || titles.length === 0) {
    throw createExtractorError('NOT_FOUND', 'Title required for WatchHentai extraction');
  }

  const mapping = await loadMapping(numMalId);
  if (
    mapping?.status === 'not_found' &&
    mapping.negativeExpiresAt &&
    new Date(mapping.negativeExpiresAt).getTime() > Date.now()
  ) {
    throw createExtractorError('NEGATIVE_CACHE', `WatchHentai negative cache hit for MAL ${numMalId}`);
  }

  // Fast-path: use cached player URL directly
  const cachedPlayerUrl = mapping?.episodes?.[String(numEpisode)];
  if (mapping?.status === 'matched' && cachedPlayerUrl && mapping.seriesUrl) {
    try {
      return await fetchStreamFromPlayerUrl(cachedPlayerUrl, mapping.seriesUrl);
    } catch (staleErr) {
      console.warn(`[WatchHentai] Cached playerUrl failed (${staleErr.message}); re-resolving...`);
      await StreamProviderMapping.updateOne(
        { malId: numMalId, provider: PROVIDER },
        { $unset: { [`episodes.${numEpisode}`]: '' } }
      ).catch(() => {});
    }
  }

  let seriesUrl = mapping?.status === 'matched' && mapping.seriesUrl ? mapping.seriesUrl : null;
  if (!seriesUrl) {
    seriesUrl = await searchSeries(numMalId, titles, meta);
  }

  const { playerUrl, refererUrl } = await resolvePlayerUrl(numMalId, seriesUrl, numEpisode);
  return fetchStreamFromPlayerUrl(playerUrl, refererUrl);
}

module.exports = {
  extractWatchHentaiStream,
  decodeMediaUrl,
  similarityScore
};
