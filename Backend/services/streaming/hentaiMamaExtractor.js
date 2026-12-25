/**
 * HentaiMama Direct HLS Stream Extractor
 * Persistent malId -> slug/postId mapping + tighter fuzzy matching + signed URL expiry parsing
 */
const StreamProviderMapping = require('../../models/StreamProviderMapping');

const PROVIDER = 'hentaimama';
const BASE_URL = 'https://hentaimama.io';
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

const MATCH_THRESHOLD = 0.78;
const NEGATIVE_CACHE_MS = 6 * 60 * 60 * 1000; // 6 hours

function normalizeTitle(str) {
  if (!str) return '';
  return str
    .toLowerCase()
    .replace(/\b(the animation|uncensored|ova|special|season|part)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractNumbers(str) {
  const normalized = normalizeTitle(str);
  const matches = normalized.match(/\b\d+\b/g) || [];
  // Normalize trailing roman numerals 2..5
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

  // Token overlap score
  const ta = new Set(na.split(' '));
  const tb = new Set(nb.split(' '));
  let tokenMatches = 0;
  for (const t of ta) {
    if (tb.has(t)) tokenMatches++;
  }
  const tokenScore = (2 * tokenMatches) / (ta.size + tb.size);

  // Dice bigram score
  const ba = getBigrams(na);
  const bb = getBigrams(nb);
  let bigramMatches = 0;
  for (const g of ba) {
    if (bb.has(g)) bigramMatches++;
  }
  const diceScore = ba.size + bb.size > 0 ? (2 * bigramMatches) / (ba.size + bb.size) : 0;

  let score = Math.max(tokenScore, diceScore);

  // Penalize sequel/number mismatches (e.g., "Title" vs "Title 2")
  const numsA = extractNumbers(target);
  const numsB = extractNumbers(candidate);
  if (numsA.size !== numsB.size || [...numsA].some((n) => !numsB.has(n))) {
    score -= 0.2;
  }

  return Math.max(0, Math.min(1, score));
}

function extractSlug(url) {
  const match = url.match(/\/tvshows\/([^/]+)\/?/);
  return match ? match[1] : null;
}

function slugToTitle(slug) {
  return slug ? slug.replace(/-/g, ' ') : '';
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&#038;/g, '&')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'");
}

/**
 * Parse unix expiry timestamp from signed hentaidoge.org URL:
 * e.g. https://hentaidoge.org/s/1798053402/<sig>/output/.../master.m3u8
 */
function parseSignedExpiry(streamUrl) {
  if (!streamUrl) return null;
  const match = streamUrl.match(/\/s\/(\d{9,11})\//);
  if (!match) return null;
  const unixSeconds = parseInt(match[1], 10);
  if (!Number.isFinite(unixSeconds)) return null;
  return unixSeconds * 1000;
}

/**
 * Parse search result HTML into unique candidate series entries with slug, URL, card title, and optional year.
 */
function parseSearchCandidates(html) {
  const byUrl = new Map();

  // Match anchor tags pointing to /tvshows/<slug>/
  const anchorRegex = /<a[^>]+href=["'](https:\/\/hentaimama\.io\/tvshows\/[a-z0-9-]+\/?)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = anchorRegex.exec(html)) !== null) {
    const url = match[1].endsWith('/') ? match[1] : `${match[1]}/`;
    const slug = extractSlug(url);
    if (!slug) continue;

    const innerText = decodeHtmlEntities(match[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
    const existing = byUrl.get(url) || { url, slug, title: slugToTitle(slug), year: null };

    // Prefer a clean non-empty anchor text title over the raw slug
    if (innerText && innerText.length >= 2 && innerText.length <= 160) {
      if (existing.title === slugToTitle(slug) || innerText.length > existing.title.length) {
        existing.title = innerText;
      }
    }

    // Grab nearby year if present in the enclosing card snippet
    const snippet = html.slice(match.index, match.index + 500);
    const yearMatch = snippet.match(/\b(19\d{2}|20\d{2})\b/);
    if (yearMatch && !existing.year) {
      existing.year = parseInt(yearMatch[1], 10);
    }

    byUrl.set(url, existing);
  }

  return [...byUrl.values()];
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(timeoutId);
    return res;
  } catch (err) {
    clearTimeout(timeoutId);
    throw err;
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
    console.warn(`[HentaiMama] Mapping save warning for MAL ${malId}: ${err.message}`);
  }
}

async function loadMapping(malId) {
  try {
    return await StreamProviderMapping.findOne({ malId, provider: PROVIDER }).lean();
  } catch (err) {
    console.warn(`[HentaiMama] Mapping load warning for MAL ${malId}: ${err.message}`);
    return null;
  }
}

async function searchSeries(malId, titles, meta = {}) {
  const uniqueTitles = [...new Set(titles.filter(Boolean))];
  let best = null;
  let bestScore = 0;

  for (const title of uniqueTitles) {
    const query = normalizeTitle(title);
    if (!query) continue;

    const searchUrl = `${BASE_URL}/?s=${encodeURIComponent(query)}`;
    const res = await fetchWithTimeout(searchUrl, {
      headers: {
        'User-Agent': USER_AGENT,
        'Referer': `${BASE_URL}/`
      }
    });

    if (!res.ok) continue;
    const html = await res.text();
    const candidates = parseSearchCandidates(html);

    for (const candidate of candidates) {
      const titleScore = similarityScore(title, candidate.title);
      const slugScore = similarityScore(title, slugToTitle(candidate.slug));
      let score = Math.max(titleScore, slugScore);

      // Gentle tie-breaker bonus when release year matches
      if (meta.year && candidate.year && Number(meta.year) === Number(candidate.year)) {
        score = Math.min(1, score + 0.05);
      }

      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }

    if (bestScore >= 0.95) break;
  }

  if (!best || bestScore < MATCH_THRESHOLD) {
    // Cache negative result so missing titles don't spam search on every request
    await saveMapping(malId, {
      status: 'not_found',
      slug: null,
      seriesUrl: null,
      confidence: Number(bestScore.toFixed(2)),
      negativeExpiresAt: new Date(Date.now() + NEGATIVE_CACHE_MS)
    });
    throw new Error(`HentaiMama match not found for MAL ${malId} (best score: ${bestScore.toFixed(2)})`);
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

async function resolvePostId(malId, seriesUrl, numEpisode) {
  const seriesRes = await fetchWithTimeout(seriesUrl, {
    headers: {
      'User-Agent': USER_AGENT,
      'Referer': `${BASE_URL}/`
    }
  });
  if (!seriesRes.ok) {
    throw new Error(`HentaiMama series HTTP ${seriesRes.status}`);
  }
  const seriesHtml = await seriesRes.text();
  const epLinks = [...new Set(seriesHtml.match(/https:\/\/hentaimama\.io\/episodes\/[a-z0-9-]+\/?/gi) || [])];

  if (epLinks.length === 0) {
    throw new Error('No episode links found on HentaiMama series page');
  }

  const epRegex = new RegExp(`(?:episode-|ep-|[-/])${numEpisode}/?$`, 'i');
  const episodeUrl = epLinks.find((u) => epRegex.test(u));
  if (!episodeUrl) {
    throw new Error(`Episode ${numEpisode} not found on HentaiMama (${epLinks.length} available)`);
  }

  const epRes = await fetchWithTimeout(episodeUrl, {
    headers: {
      'User-Agent': USER_AGENT,
      'Referer': seriesUrl
    }
  });
  if (!epRes.ok) {
    throw new Error(`HentaiMama episode HTTP ${epRes.status}`);
  }
  const epHtml = await epRes.text();
  const postMatch = epHtml.match(/data-post=["'](\d+)["']/i);
  if (!postMatch) {
    throw new Error('data-post ID not found on HentaiMama episode page');
  }

  const postId = postMatch[1];

  // Persist episode postId for instant future lookups
  await StreamProviderMapping.updateOne(
    { malId, provider: PROVIDER },
    { $set: { [`episodes.${numEpisode}`]: postId } }
  ).catch(() => {});

  return { postId, refererUrl: episodeUrl };
}

async function fetchStreamFromPostId(postId, refererUrl) {
  const ajaxRes = await fetchWithTimeout(`${BASE_URL}/wp-admin/admin-ajax.php`, {
    method: 'POST',
    headers: {
      'User-Agent': USER_AGENT,
      'Referer': refererUrl,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: `action=get_player_contents&a=${encodeURIComponent(postId)}`
  });
  if (!ajaxRes.ok) {
    throw new Error(`HentaiMama AJAX HTTP ${ajaxRes.status}`);
  }

  const iframes = await ajaxRes.json();
  if (!Array.isArray(iframes) || iframes.length === 0) {
    throw new Error('No player iframes returned by HentaiMama');
  }

  let hlsEmbedUrl = null;
  for (const frameHtml of iframes) {
    const srcMatch = frameHtml.match(/src=["']([^"']+)["']/i);
    if (!srcMatch) continue;
    const src = decodeHtmlEntities(srcMatch[1].replace(/\\\//g, '/'));
    if (src.includes('dt_embed=hls&') || src.includes('dt_embed=hls-mp4')) {
      if (src.includes('dt_embed=hls&')) {
        hlsEmbedUrl = src;
        break;
      }
      if (!hlsEmbedUrl) hlsEmbedUrl = src;
    }
  }

  if (!hlsEmbedUrl) {
    throw new Error('No HLS embed found in HentaiMama player list');
  }

  const embedRes = await fetchWithTimeout(hlsEmbedUrl, {
    headers: {
      'User-Agent': USER_AGENT,
      'Referer': refererUrl
    }
  });
  if (!embedRes.ok) {
    throw new Error(`HentaiMama HLS embed HTTP ${embedRes.status}`);
  }
  const embedHtml = await embedRes.text();
  const m3u8Match = embedHtml.match(/["']file["']\s*:\s*["'](https?:\\?\/\\?\/[^"']+\.m3u8[^"']*)["']/i);
  if (!m3u8Match) {
    throw new Error('master.m3u8 not found in HentaiMama embed HTML');
  }

  const streamUrl = m3u8Match[1].replace(/\\\//g, '/');
  const expiresAt = parseSignedExpiry(streamUrl);

  return {
    success: true,
    provider: PROVIDER,
    streamUrl,
    format: 'hls',
    qualities: ['1080p', '720p', '480p', 'Auto'],
    subtitles: [],
    intro: null,
    outro: null,
    expiresAt
  };
}

async function extractHentaiMamaStream(malId, episode, titles = [], meta = {}) {
  const numMalId = parseInt(malId, 10);
  const numEpisode = parseInt(episode, 10);

  if (!titles || titles.length === 0) {
    throw new Error('Title required for HentaiMama extraction');
  }

  // 1. Check persistent MongoDB mapping
  const mapping = await loadMapping(numMalId);
  if (
    mapping?.status === 'not_found' &&
    mapping.negativeExpiresAt &&
    new Date(mapping.negativeExpiresAt).getTime() > Date.now()
  ) {
    throw new Error(`HentaiMama negative cache hit for MAL ${numMalId}`);
  }

  // Fast-path: use cached DooPlay postId directly (1 HTTP call + embed fetch)
  const cachedPostId = mapping?.episodes?.[String(numEpisode)];
  if (mapping?.status === 'matched' && cachedPostId && mapping.seriesUrl) {
    try {
      return await fetchStreamFromPostId(cachedPostId, mapping.seriesUrl);
    } catch (staleErr) {
      console.warn(`[HentaiMama] Cached postId ${cachedPostId} failed (${staleErr.message}); re-resolving...`);
      await StreamProviderMapping.updateOne(
        { malId: numMalId, provider: PROVIDER },
        { $unset: { [`episodes.${numEpisode}`]: '' } }
      ).catch(() => {});
    }
  }

  // 2. Use cached seriesUrl if matched, otherwise search & persist mapping
  let seriesUrl = mapping?.status === 'matched' && mapping.seriesUrl ? mapping.seriesUrl : null;
  if (!seriesUrl) {
    seriesUrl = await searchSeries(numMalId, titles, meta);
  }

  // 3. Resolve episode postId & extract HLS stream
  const { postId, refererUrl } = await resolvePostId(numMalId, seriesUrl, numEpisode);
  return fetchStreamFromPostId(postId, refererUrl);
}

module.exports = {
  extractHentaiMamaStream,
  similarityScore,
  parseSignedExpiry
};
