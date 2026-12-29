const MANGAKATANA_BASE = 'https://mangakatana.com';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const DEFAULT_TIMEOUT_MS = 12000;

const NOISE_KEYWORDS = [
  'anthology',
  'novel',
  'light novel',
  'web novel',
  'guidebook',
  'artbook',
  'art book',
  'colored',
  'doujinshi',
  'side story',
  'spin off',
  'spinoff',
  'in color'
];

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function stripTags(html) {
  return decodeHtmlEntities(String(html || '').replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeTitle(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeSearchTitle(title) {
  if (!title) return '';
  return String(title)
    .replace(/[^\w\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasDisallowedNoise(targetTitles, candidateText) {
  const normCand = normalizeTitle(candidateText);
  if (!normCand) return false;

  const targets = (Array.isArray(targetTitles) ? targetTitles : [targetTitles])
    .map(normalizeTitle)
    .filter(Boolean);

  for (const noise of NOISE_KEYWORDS) {
    const escaped = noise.replace(/\s+/g, '\\s+');
    const noiseRegex = new RegExp(`\\b${escaped}\\b`, 'i');
    if (noiseRegex.test(normCand) && !targets.some((t) => noiseRegex.test(t))) {
      return true;
    }
  }
  return false;
}

function isExactTitleMatch(targetTitle, candidateTitle) {
  const normTarget = normalizeTitle(targetTitle);
  const normCand = normalizeTitle(candidateTitle);
  return Boolean(normTarget && normCand && normTarget === normCand);
}

function isStrongTitleMatch(targetTitle, candidateTitle) {
  const normTarget = normalizeTitle(targetTitle);
  const normCand = normalizeTitle(candidateTitle);
  if (!normTarget || !normCand) return false;
  if (normTarget === normCand) return true;
  if (hasDisallowedNoise(normTarget, normCand)) return false;

  const targetWords = normTarget.split(' ').filter(Boolean);
  const candWords = normCand.split(' ').filter(Boolean);
  if (targetWords.length <= 2) {
    return normCand === normTarget;
  }

  const candSet = new Set(candWords);
  const overlap = targetWords.filter((w) => candSet.has(w)).length;
  const ratio = overlap / Math.max(targetWords.length, candWords.length);
  return targetWords.length <= 3 ? ratio >= 0.85 : ratio >= 0.75;
}

function parseChapterNumber(chStr) {
  if (!chStr) return 0;
  const match = String(chStr).match(/[\d.]+/);
  return match ? parseFloat(match[0]) : 0;
}

async function fetchHtmlWithMeta(url, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': USER_AGENT,
        'Referer': `${MANGAKATANA_BASE}/`,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${res.statusText} for ${url}`);
    }

    const html = await res.text();
    return { html, finalUrl: res.url || url };
  } finally {
    clearTimeout(timeoutId);
  }
}

function isMangaDetailUrl(url) {
  return /^https:\/\/mangakatana\.com\/manga\/[^/?#]+\/?$/i.test(String(url || ''));
}

function extractDetailPageTitle(html) {
  const h1Match = String(html || '').match(/<h1[^>]*class="[^"]*heading[^"]*"[^>]*>([\s\S]*?)<\/h1>/i);
  if (h1Match) {
    const title = stripTags(h1Match[1]);
    if (title) return title;
  }
  const anyH1 = String(html || '').match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  if (anyH1) {
    const title = stripTags(anyH1[1]);
    if (title) return title;
  }
  const titleTag = String(html || '').match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleTag) {
    return stripTags(titleTag[1]).replace(/\s*[-|].*$/, '').trim();
  }
  return '';
}

function parseSearchCandidates(html) {
  const candidates = [];
  const seenUrls = new Set();
  const anchorRegex = /<a\b[^>]*href="(https:\/\/mangakatana\.com\/manga\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;

  let match;
  while ((match = anchorRegex.exec(html)) !== null) {
    const rawUrl = match[1].trim();
    const cleanUrl = rawUrl.replace(/\/$/, '');

    // Skip chapter links (e.g. /manga/slug.123/c1)
    if (/\/c[\d.]+(?:\/|$)/i.test(cleanUrl)) continue;
    if (!isMangaDetailUrl(cleanUrl)) continue;
    if (seenUrls.has(cleanUrl)) continue;

    const title = stripTags(match[2]);
    if (!title || title.length < 2) continue;

    seenUrls.add(cleanUrl);
    candidates.push({ url: cleanUrl, title });
  }

  return candidates;
}

function pickBestCandidate(targetVariants, candidates) {
  const cleanCandidates = candidates.filter(
    (cand) => !hasDisallowedNoise(targetVariants, cand.title)
  );
  if (!cleanCandidates.length) return null;

  // 1. Prefer exact normalized match
  for (const variant of targetVariants) {
    const exact = cleanCandidates.find((cand) => isExactTitleMatch(variant, cand.title));
    if (exact) return exact;
  }

  // 2. Fallback to strong match
  for (const variant of targetVariants) {
    const strong = cleanCandidates.find((cand) => isStrongTitleMatch(variant, cand.title));
    if (strong) return strong;
  }

  return null;
}

function parseChaptersFromDetailHtml(html, mangaUrl = '') {
  const chaptersByNumber = new Map();
  let expectedPathPrefix = '';
  if (mangaUrl) {
    try {
      expectedPathPrefix = new URL(mangaUrl).pathname.replace(/\/+$/, '') + '/';
    } catch {
      expectedPathPrefix = '';
    }
  }
  const linkRegex =
    /<a\b[^>]*href="((?:https:\/\/mangakatana\.com)?\/manga\/[^"]+\/c([\d.]+))"[^>]*>([\s\S]*?)<\/a>/gi;

  let match;
  while ((match = linkRegex.exec(html)) !== null) {
    const rawHref = match[1].trim();
    const chNumStr = match[2];
    const chNum = parseChapterNumber(chNumStr);
    if (!Number.isFinite(chNum) && chNum !== 0) continue;

    const fullChapterUrl = rawHref.startsWith('http')
      ? rawHref
      : `${MANGAKATANA_BASE}${rawHref.startsWith('/') ? '' : '/'}${rawHref}`;

    // Skip sidebar "Latest/Hot Updates" links belonging to other series
    if (expectedPathPrefix) {
      try {
        const chapterPath = new URL(fullChapterUrl).pathname;
        if (!chapterPath.startsWith(expectedPathPrefix)) continue;
      } catch {
        continue;
      }
    }

    const rawTitle = stripTags(match[3]);
    const key = String(chNum);

    if (!chaptersByNumber.has(key)) {
      chaptersByNumber.set(key, {
        id: fullChapterUrl,
        chapter: chNumStr,
        title: rawTitle || `Chapter ${chNumStr}`,
        volume: null,
        date: null
      });
    }
  }

  return Array.from(chaptersByNumber.values()).sort(
    (a, b) => parseChapterNumber(a.chapter) - parseChapterNumber(b.chapter)
  );
}

function extractImageUrlsFromChapterHtml(html) {
  const content = String(html || '').replace(/\\\//g, '/');

  // 1. Prefer MangaKatana token URLs (handles `var thzq=[...]`, `var ytaw=[...]`, etc.)
  const tokenRegex = /https:\/\/[^\s"'\\]*mangakatana\.com\/token\/[^\s"'\\]+/gi;
  const tokenMatches = content.match(tokenRegex) || [];
  if (tokenMatches.length > 0) {
    return Array.from(new Set(tokenMatches));
  }

  // 2. Fallback: generic JS array containing image URLs (e.g. var thzq=[...]; var ytaw=[...];)
  const arrayRegex = /var\s+[a-zA-Z_$][\w$]*\s*=\s*\[([\s\S]*?)\]\s*;/g;
  let arrayMatch;
  while ((arrayMatch = arrayRegex.exec(content)) !== null) {
    const body = arrayMatch[1];
    const imgUrlRegex = /["'](https?:\/\/[^"']+\.(?:jpg|jpeg|png|webp|avif)(?:\?[^"']*)?)["']/gi;
    const urls = [];
    let urlMatch;
    while ((urlMatch = imgUrlRegex.exec(body)) !== null) {
      urls.push(urlMatch[1]);
    }
    if (urls.length > 0) {
      return Array.from(new Set(urls));
    }
  }

  return [];
}

/**
 * Search MangaKatana and return chapter index for the best matching manga.
 * @param {string|string[]} titleVariants
 * @returns {Promise<{ provider: 'mangakatana', totalChapters: number, chapters: Array }|null>}
 */
async function fetchFromMangaKatana(titleVariants) {
  try {
    const uniqueVariants = (Array.isArray(titleVariants) ? titleVariants : [titleVariants])
      .map((t) => sanitizeSearchTitle(t))
      .filter((t, i, arr) => t && t.length >= 2 && arr.indexOf(t) === i)
      .slice(0, 3);

    if (!uniqueVariants.length) return null;

    for (const query of uniqueVariants) {
      const searchUrl = `${MANGAKATANA_BASE}/?search=${encodeURIComponent(query)}&search_by=book_name`;
      const { html, finalUrl } = await fetchHtmlWithMeta(searchUrl);

      let detailHtml = null;
      let detailUrl = finalUrl;

      // Single exact hit: MangaKatana redirects directly to /manga/{slug}.{id}
      if (isMangaDetailUrl(finalUrl)) {
        const pageTitle = extractDetailPageTitle(html);
        if (
          !pageTitle ||
          (!hasDisallowedNoise(uniqueVariants, pageTitle) &&
            uniqueVariants.some(
              (v) => isExactTitleMatch(v, pageTitle) || isStrongTitleMatch(v, pageTitle)
            ))
        ) {
          detailHtml = html;
        } else {
          continue;
        }
      } else {
        const candidates = parseSearchCandidates(html);
        const best = pickBestCandidate(uniqueVariants, candidates);
        if (!best) continue;

        detailUrl = best.url;
        const detailRes = await fetchHtmlWithMeta(best.url);
        detailHtml = detailRes.html;
      }

      const chapters = parseChaptersFromDetailHtml(detailHtml, detailUrl);
      if (chapters.length > 0) {
        return {
          provider: 'mangakatana',
          totalChapters: chapters.length,
          chapters
        };
      }
    }

    return null;
  } catch (err) {
    console.warn(`[MangaKatana] fetch failed: ${err.message}`);
    return null;
  }
}

/**
 * Extract page image URLs from a MangaKatana chapter page.
 * @param {string} chapterUrl
 * @returns {Promise<Array<{ pageNumber: number, rawCdnUrl: string, proxyUrl: string, dimensions: { width: null, height: null } }>>}
 */
async function fetchMangaKatanaPages(chapterUrl) {
  try {
    if (!chapterUrl) return [];
    const { html } = await fetchHtmlWithMeta(chapterUrl);
    const urls = extractImageUrlsFromChapterHtml(html);

    const encodedReferer = encodeURIComponent(`${MANGAKATANA_BASE}/`);
    return urls.map((rawCdnUrl, i) => ({
      pageNumber: i + 1,
      rawCdnUrl,
      proxyUrl: `/api/manga/proxy-image?url=${encodeURIComponent(rawCdnUrl)}&referer=${encodedReferer}`,
      dimensions: { width: null, height: null }
    }));
  } catch (err) {
    console.warn(`[MangaKatana] page fetch failed for ${chapterUrl}: ${err.message}`);
    return [];
  }
}

module.exports = {
  fetchFromMangaKatana,
  fetchMangaKatanaPages
};
