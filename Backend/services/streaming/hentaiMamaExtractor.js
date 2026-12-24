/**
 * HentaiMama Direct HLS Stream Extractor
 * Resolves series slug via fuzzy title matching -> DooPlay AJAX -> master.m3u8
 */

const BASE_URL = 'https://hentaimama.io';
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

// Lightweight in-memory slug cache (malId -> seriesUrl) to avoid repeated searches
const slugCache = new Map();

function normalizeTitle(str) {
  if (!str) return '';
  return str
    .toLowerCase()
    .replace(/\b(the animation|uncensored|ova|special)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getBigrams(str) {
  const s = str.replace(/\s+/g, '');
  const bigrams = new Set();
  for (let i = 0; i < s.length - 1; i++) {
    bigrams.add(s.slice(i, i + 2));
  }
  return bigrams;
}

function similarityScore(a, b) {
  const na = normalizeTitle(a);
  const nb = normalizeTitle(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;

  // Token overlap bonus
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

  return Math.max(tokenScore, diceScore);
}

function slugToTitle(url) {
  const match = url.match(/\/tvshows\/([^/]+)\/?/);
  if (!match) return '';
  return match[1].replace(/-/g, ' ');
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&#038;/g, '&')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'");
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 10000) {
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

async function findSeriesUrl(malId, titles) {
  const cacheKey = String(malId);
  if (slugCache.has(cacheKey)) {
    return slugCache.get(cacheKey);
  }

  const uniqueTitles = [...new Set(titles.filter(Boolean))];
  let bestUrl = null;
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

    const links = [...new Set(html.match(/https:\/\/hentaimama\.io\/tvshows\/[a-z0-9-]+\/?/gi) || [])];
    for (const link of links) {
      const candidateTitle = slugToTitle(link);
      const score = similarityScore(title, candidateTitle);
      if (score > bestScore) {
        bestScore = score;
        bestUrl = link;
      }
    }

    if (bestScore >= 0.95) break;
  }

  if (!bestUrl || bestScore < 0.65) {
    throw new Error(`HentaiMama series match not found (best score: ${bestScore.toFixed(2)})`);
  }

  slugCache.set(cacheKey, bestUrl);
  return bestUrl;
}

async function extractHentaiMamaStream(malId, episode, titles = []) {
  if (!titles || titles.length === 0) {
    throw new Error('Title required for HentaiMama extraction');
  }

  const numEpisode = parseInt(episode, 10);

  // 1. Resolve series page URL
  const seriesUrl = await findSeriesUrl(malId, titles);

  // 2. Fetch series page & locate requested episode link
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

  // 3. Fetch episode page & extract DooPlay data-post ID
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

  // 4. Call DooPlay AJAX endpoint to retrieve player iframe list
  const ajaxRes = await fetchWithTimeout(`${BASE_URL}/wp-admin/admin-ajax.php`, {
    method: 'POST',
    headers: {
      'User-Agent': USER_AGENT,
      'Referer': episodeUrl,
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

  // Prefer native HLS embed (`?dt_embed=hls&`)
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

  // 5. Fetch HLS embed page & extract master.m3u8 URL
  const embedRes = await fetchWithTimeout(hlsEmbedUrl, {
    headers: {
      'User-Agent': USER_AGENT,
      'Referer': episodeUrl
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

  return {
    success: true,
    provider: 'hentaimama',
    streamUrl,
    format: 'hls',
    qualities: ['1080p', '720p', '480p', 'Auto'],
    subtitles: [],
    intro: null,
    outro: null
  };
}

module.exports = {
  extractHentaiMamaStream,
  similarityScore
};
