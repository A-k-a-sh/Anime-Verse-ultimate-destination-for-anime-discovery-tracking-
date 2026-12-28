const WEEBCENTRAL_BASE = 'https://weebcentral.com';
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

const IGNORED_BADGE_LABELS = new Set([
  'official',
  'manga',
  'manhwa',
  'manhua',
  'oel',
  'hot',
  'new'
]);

const IGNORED_IMAGE_PATTERNS = /\/static\/|logo|icon|avatar|badge|brand|broken_image|favicon/i;

/**
 * Fetch HTML text with AbortController timeout and desktop Chrome User-Agent.
 */
async function fetchHtml(url, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), options.timeout || DEFAULT_TIMEOUT_MS);

  try {
    const { headers: customHeaders, timeout: _timeout, ...restOptions } = options;
    const res = await fetch(url, {
      ...restOptions,
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        ...customHeaders
      }
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${res.statusText} for ${url}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timeoutId);
  }
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function sanitizeSearchTitle(title) {
  if (!title) return '';
  return String(title)
    .replace(/[^\w\s-]/g, ' ')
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

function parseChapterNumber(chStr) {
  if (!chStr) return 0;
  const match = String(chStr).match(/\d+(?:\.\d+)?/);
  return match ? parseFloat(match[0]) : 0;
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

/**
 * Extract individual clean title strings from an anchor's inner HTML
 * without flattening separate blocks (cover badges, romaji/alt titles) into one blob.
 */
function extractAnchorTitleParts(innerHtml) {
  const withoutSvg = String(innerHtml || '')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');

  const rawParts = withoutSvg.split(/<\/(?:div|span|p|h\d|li)>|<br\s*\/?>/i);
  const seen = new Set();
  const parts = [];

  for (const raw of rawParts) {
    const cleaned = decodeHtmlEntities(raw.replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) continue;
    const lower = cleaned.toLowerCase();
    if (IGNORED_BADGE_LABELS.has(lower)) continue;
    if (seen.has(lower)) continue;
    seen.add(lower);
    parts.push(cleaned);
  }

  return parts;
}

/**
 * Parse WeebCentral search HTML into deduplicated series candidates.
 */
function parseSearchCandidates(html) {
  const linkRegex =
    /<a[^>]*href="https:\/\/weebcentral\.com\/series\/([A-Za-z0-9]+)\/([^"?#]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  const bySeriesId = new Map();
  let match;

  while ((match = linkRegex.exec(html)) !== null) {
    const seriesId = match[1];
    const slug = decodeURIComponent(match[2] || '').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
    const innerParts = extractAnchorTitleParts(match[3]);

    if (!bySeriesId.has(seriesId)) {
      bySeriesId.set(seriesId, {
        seriesId,
        slug,
        titles: [],
        seenTitles: new Set()
      });
    }

    const entry = bySeriesId.get(seriesId);
    for (const part of innerParts) {
      const key = part.toLowerCase();
      if (!entry.seenTitles.has(key)) {
        entry.seenTitles.add(key);
        entry.titles.push(part);
      }
    }
  }

  return Array.from(bySeriesId.values()).map(({ seriesId, slug, titles }) => {
    const allTitles = [...titles];
    if (slug && !allTitles.some((t) => t.toLowerCase() === slug.toLowerCase())) {
      allTitles.push(slug);
    }
    return { seriesId, slug, titles: allTitles };
  });
}

/**
 * Select the best matching series candidate:
 * hard-reject noise, prefer exact normalized match, then strong match.
 */
function selectBestCandidate(candidates, titleVariants) {
  const cleanCandidates = candidates.filter((cand) => {
    const forms = [...cand.titles, cand.slug].filter(Boolean);
    return forms.length > 0 && !forms.some((form) => hasDisallowedNoise(titleVariants, form));
  });

  if (!cleanCandidates.length) return null;

  // 1. Exact normalized match
  const exactMatches = cleanCandidates.filter((cand) =>
    cand.titles.some((t) => titleVariants.some((v) => isExactTitleMatch(v, t)))
  );
  if (exactMatches.length) {
    return exactMatches[0];
  }

  // 2. Strong match (highest overlap ratio)
  let best = null;
  let bestScore = -1;

  for (const cand of cleanCandidates) {
    const matched = cand.titles.some((t) => titleVariants.some((v) => isStrongTitleMatch(v, t)));
    if (!matched) continue;

    let score = 0;
    for (const variant of titleVariants) {
      const normTarget = normalizeTitle(variant);
      const targetWords = new Set(normTarget.split(' ').filter(Boolean));
      for (const title of cand.titles) {
        const normCand = normalizeTitle(title);
        if (!normCand) continue;
        const candWords = normCand.split(' ').filter(Boolean);
        const overlap = candWords.filter((w) => targetWords.has(w)).length;
        let candidateScore = overlap * 10 - Math.abs(candWords.length - targetWords.size) * 3;
        if (normCand.startsWith(normTarget)) candidateScore += 25;
        if (candidateScore > score) score = candidateScore;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return best;
}

/**
 * Extract normalized chapter number string from chapter label text.
 * Prefers patterns like "Chapter 123", "Episode 123", or decimals like "12.5".
 */
function extractChapterNumberStr(label, fallbackIndex) {
  const text = String(label || '').trim();
  const explicitMatch = text.match(/(?:chapter|episode|ch\.?|ep\.?)\s*#?\s*(\d+(?:\.\d+)?)/i);
  if (explicitMatch) return explicitMatch[1];

  const decimalMatch = text.match(/\b(\d+\.\d+)\b/);
  if (decimalMatch) return decimalMatch[1];

  const numMatch = text.match(/\b(\d+)\b/);
  if (numMatch) return numMatch[1];

  return String(fallbackIndex);
}

/**
 * Parse chapter links from WeebCentral's /full-chapter-list HTML fragment.
 */
function parseChapterList(html) {
  const chapterLinkRegex =
    /<a[^>]*href="(?:https:\/\/weebcentral\.com)?\/chapters\/([A-Za-z0-9]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  const chapterMap = new Map();
  let match;
  let fallbackIndex = 1;

  while ((match = chapterLinkRegex.exec(html)) !== null) {
    const chapterId = match[1];
    const innerHtml = match[2];

    // Remove timestamps, hidden Alpine labels, SVGs, and images before reading chapter label
    const stripped = innerHtml
      .replace(/<time[\s\S]*?<\/time>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<img[^>]*>/gi, ' ');

    const labelParts = extractAnchorTitleParts(stripped).filter(
      (part) => !/^last read$/i.test(part)
    );
    const title = labelParts[0] || '';
    const chNumStr = extractChapterNumberStr(title, fallbackIndex++);

    if (!chapterMap.has(chNumStr)) {
      chapterMap.set(chNumStr, {
        id: chapterId,
        chapter: chNumStr,
        title: title || `Chapter ${chNumStr}`,
        volume: null,
        date: null
      });
    }
  }

  const chapters = Array.from(chapterMap.values());
  chapters.sort((a, b) => parseChapterNumber(a.chapter) - parseChapterNumber(b.chapter));
  return chapters;
}

/**
 * Search WeebCentral for a manga matching titleVariants and fetch its full chapter list.
 */
async function fetchFromWeebCentral(titleVariants) {
  try {
    const variants = (Array.isArray(titleVariants) ? titleVariants : [titleVariants])
      .map((t) => sanitizeSearchTitle(t))
      .filter((t, i, arr) => t && t.length >= 2 && arr.indexOf(t) === i)
      .slice(0, 3);

    if (!variants.length) return null;

    let bestCandidate = null;
    for (const queryTitle of variants) {
      const searchUrl = `${WEEBCENTRAL_BASE}/search/data?text=${encodeURIComponent(
        queryTitle
      )}&sort=Best+Match&order=Descending&official=Any&display_mode=Full+Display`;

      const searchHtml = await fetchHtml(searchUrl, { timeout: DEFAULT_TIMEOUT_MS });
      const candidates = parseSearchCandidates(searchHtml);
      if (!candidates.length) continue;

      bestCandidate = selectBestCandidate(candidates, variants);
      if (bestCandidate) break;
    }

    if (!bestCandidate) {
      console.log(`[WeebCentral] No confident match found for "${variants[0]}"`);
      return null;
    }

    const chapterListUrl = `${WEEBCENTRAL_BASE}/series/${bestCandidate.seriesId}/full-chapter-list`;
    const chapterListHtml = await fetchHtml(chapterListUrl, {
      timeout: DEFAULT_TIMEOUT_MS,
      headers: {
        'HX-Request': 'true',
        'Referer': `${WEEBCENTRAL_BASE}/series/${bestCandidate.seriesId}`
      }
    });

    const chapters = parseChapterList(chapterListHtml);
    if (!chapters.length) {
      console.log(`[WeebCentral] 0 chapters parsed for series ${bestCandidate.seriesId}`);
      return null;
    }

    return {
      provider: 'weebcentral',
      totalChapters: chapters.length,
      chapters
    };
  } catch (err) {
    console.warn(`[WeebCentral] Error fetching chapters:`, err.message);
    return null;
  }
}

/**
 * Fetch chapter page image URLs from WeebCentral and wrap them in the backend proxy URL.
 */
async function fetchWeebCentralPages(chapterId) {
  if (!chapterId) {
    throw new Error('WeebCentral chapterId is required');
  }

  const imagesUrl = `${WEEBCENTRAL_BASE}/chapters/${encodeURIComponent(
    chapterId
  )}/images?is_prev=False&current_page=1&reading_style=long_strip`;

  const html = await fetchHtml(imagesUrl, {
    timeout: DEFAULT_TIMEOUT_MS,
    headers: {
      'HX-Request': 'true',
      'Referer': `${WEEBCENTRAL_BASE}/chapters/${encodeURIComponent(chapterId)}`
    }
  });

  const imgRegex = /<img[^>]*\bsrc="(https:\/\/[^"]+)"[^>]*>/gi;
  const seen = new Set();
  const rawUrls = [];
  let match;

  while ((match = imgRegex.exec(html)) !== null) {
    const src = decodeHtmlEntities(match[1]).trim();
    if (!src || seen.has(src)) continue;
    if (IGNORED_IMAGE_PATTERNS.test(src)) continue;
    seen.add(src);
    rawUrls.push(src);
  }

  if (!rawUrls.length) {
    throw new Error(`WeebCentral returned no page images for chapter ${chapterId}`);
  }

  const encodedReferer = encodeURIComponent(`${WEEBCENTRAL_BASE}/`);
  return rawUrls.map((rawCdnUrl, i) => ({
    pageNumber: i + 1,
    rawCdnUrl,
    proxyUrl: `/api/manga/proxy-image?url=${encodeURIComponent(rawCdnUrl)}&referer=${encodedReferer}`,
    dimensions: { width: null, height: null }
  }));
}

module.exports = {
  fetchFromWeebCentral,
  fetchWeebCentralPages
};
