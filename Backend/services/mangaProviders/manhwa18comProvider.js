const MANHWA18COM_BASE = 'https://manhwa18.com';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const DEFAULT_TIMEOUT_MS = 12000;

const TITLE_STOPWORDS = new Set([
  'the', 'a', 'an', 'of', 'in', 'on', 'at', 'to', 'for', 'and', 'or', 'my', 'no', 'wa', 'ga', 'wo', 'de', 'ni',
  'this', 'it', 'your', 'from'
]);

const NOISE_KEYWORDS = [
  'raw',
  'anthology',
  'novel',
  'light novel',
  'web novel',
  'guidebook',
  'artbook',
  'art book',
  'doujinshi'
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
    .replace(/['’`]/g, '')
    .replace(/\bmother\b/g, 'mom')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanSlugForMatch(slug) {
  return normalizeTitle(
    String(slug || '')
      .replace(/-(?:manhwa|manga|uncensored|eng|english)$/i, '')
      .replace(/-/g, ' ')
  );
}

function significantWords(str) {
  return normalizeTitle(str)
    .split(' ')
    .filter((w) => w && !TITLE_STOPWORDS.has(w));
}

function hasDisallowedNoise(targetTitles, candidateText) {
  const normCand = normalizeTitle(candidateText);
  if (!normCand) return false;
  const targets = (Array.isArray(targetTitles) ? targetTitles : [targetTitles])
    .map(normalizeTitle)
    .filter(Boolean);

  for (const noise of NOISE_KEYWORDS) {
    const regex = new RegExp(`\\b${noise.replace(/\s+/g, '\\s+')}\\b`, 'i');
    if (regex.test(normCand) && !targets.some((t) => regex.test(t))) {
      return true;
    }
  }
  return false;
}

function scoreCandidate(targetTitles, candidateTitle, slug) {
  if (/-raw(?:-\d+)?$/i.test(slug)) return 0;
  const candText = candidateTitle || cleanSlugForMatch(slug);
  if (hasDisallowedNoise(targetTitles, candText) || hasDisallowedNoise(targetTitles, slug.replace(/-/g, ' '))) {
    return 0;
  }

  const normCand = normalizeTitle(candText);
  const normSlug = cleanSlugForMatch(slug);
  let bestScore = 0;

  for (const rawTarget of targetTitles) {
    const normTarget = normalizeTitle(rawTarget);
    if (!normTarget) continue;

    if (normCand === normTarget || normSlug === normTarget) {
      return 100;
    }
    if (normCand.startsWith(normTarget + ' ') || normSlug.startsWith(normTarget + ' ')) {
      bestScore = Math.max(bestScore, 88);
      continue;
    }

    const tWords = significantWords(rawTarget);
    const cWords = new Set(significantWords(candText));
    const sWords = new Set(significantWords(normSlug));
    if (tWords.length === 0) continue;

    const matched = Math.max(
      tWords.filter((w) => cWords.has(w)).length,
      tWords.filter((w) => sWords.has(w)).length
    );
    const ratio = matched / tWords.length;

    if (tWords.length <= 2 && ratio < 1) continue;
    if (ratio >= 0.85) {
      bestScore = Math.max(bestScore, Math.round(ratio * 82));
    }
  }

  return bestScore;
}

async function fetchHtml(url, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), options.timeout || DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Referer': `${MANHWA18COM_BASE}/`,
        ...options.headers
      }
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${url}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timeoutId);
  }
}

async function isImageHostHealthy(url) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      method: 'HEAD',
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        'Referer': `${MANHWA18COM_BASE}/`
      }
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timeoutId);
  }
}

function parseChapterNumber(label, chSlug) {
  // Prefer visible label text ("Chapter 54", "Chap 1.5") because manhwa18.com appends
  // random internal IDs to URL slugs (e.g. /chap-54-7, /chapter-01-361, /chapter-0-3).
  const labelMatch = String(label || '').match(/(?:chapter|chap|ch)\.?\s*(\d+(?:\.\d+)?)/i);
  if (labelMatch) {
    return String(parseFloat(labelMatch[1]));
  }
  const slugMatch = String(chSlug || '').match(/(?:chapter|chap)-(\d+(?:\.\d+)?)/i);
  if (slugMatch) {
    return String(parseFloat(slugMatch[1]));
  }
  return null;
}

function buildProxyUrl(rawUrl) {
  return `/api/manga/proxy-image?url=${encodeURIComponent(rawUrl)}`;
}

async function searchBestSeries(titleVariants) {
  const candidates = new Map();

  for (const rawTitle of titleVariants.slice(0, 6)) {
    const q = String(rawTitle || '').trim();
    if (!q) continue;

    try {
      const searchUrl = `${MANHWA18COM_BASE}/tim-kiem?q=${encodeURIComponent(q)}`;
      const html = await fetchHtml(searchUrl);

      const anchorRegex = /<a[^>]*href="(?:https?:\/\/manhwa18\.com)?\/manga\/([^"\/?#]+)"[^>]*>([\s\S]*?)<\/a>/gi;
      let match;
      while ((match = anchorRegex.exec(html)) !== null) {
        const slug = match[1];
        if (!slug || /-raw(?:-\d+)?$/i.test(slug)) continue;

        const innerText = stripTags(match[2]);
        const titleAttrMatch = match[0].match(/title="([^"]+)"/i);
        const titleAttr = titleAttrMatch ? decodeHtmlEntities(titleAttrMatch[1]).trim() : '';
        const candidateTitle = innerText || titleAttr || cleanSlugForMatch(slug);
        const score = scoreCandidate(titleVariants, candidateTitle, slug);

        if (score >= 70) {
          const prev = candidates.get(slug);
          if (!prev || score > prev.score) {
            candidates.set(slug, { slug, title: candidateTitle, score });
          }
        }
      }

      const bestSoFar = Array.from(candidates.values()).sort((a, b) => b.score - a.score)[0];
      if (bestSoFar && bestSoFar.score === 100) {
        return bestSoFar;
      }
    } catch (err) {
      console.warn(`[manhwa18com] Search failed for "${q}":`, err.message);
    }
  }

  return Array.from(candidates.values()).sort((a, b) => b.score - a.score)[0] || null;
}

async function fetchFromManhwa18Com(titles) {
  const titleVariants = (Array.isArray(titles) ? titles : [titles])
    .map((t) => String(t || '').trim())
    .filter((t, i, arr) => t && arr.indexOf(t) === i);

  if (titleVariants.length === 0) return null;

  const best = await searchBestSeries(titleVariants);
  if (!best) return null;

  try {
    const seriesHtml = await fetchHtml(`${MANHWA18COM_BASE}/manga/${best.slug}`);
    const escapedSlug = best.slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const chapterRegex = new RegExp(
      `<a[^>]*href="(?:https?:\\/\\/manhwa18\\.com)?(\\/manga\\/${escapedSlug}\\/((?:chapter|chap)-[^"\\/?#]+))"[^>]*>([\\s\\S]*?)<\\/a>`,
      'gi'
    );

    const byChapter = new Map();
    let match;
    while ((match = chapterRegex.exec(seriesHtml)) !== null) {
      const chPath = match[1];
      const chSlug = match[2];
      const label = stripTags(match[3]);
      const chNum = parseChapterNumber(label, chSlug);
      if (!chNum) continue;

      if (!byChapter.has(chNum)) {
        byChapter.set(chNum, {
          id: chPath,
          chapter: chNum,
          title: label && label.toLowerCase() !== `chapter ${chNum}` ? label : '',
          volume: null,
          date: null
        });
      }
    }

    const chapters = Array.from(byChapter.values()).sort(
      (a, b) => parseFloat(a.chapter) - parseFloat(b.chapter)
    );

    if (chapters.length === 0) return null;

    console.log(`[manhwa18com] Matched "${best.title}" (${best.slug}) with ${chapters.length} chapters.`);
    return {
      provider: 'manhwa18com',
      totalChapters: chapters.length,
      chapters
    };
  } catch (err) {
    console.warn(`[manhwa18com] Chapter fetch failed for "${best.slug}":`, err.message);
    return null;
  }
}

async function fetchManhwa18ComPages(chapterPath) {
  if (!chapterPath) throw new Error('Missing manhwa18.com chapter path');
  const url = chapterPath.startsWith('http')
    ? chapterPath
    : `${MANHWA18COM_BASE}${chapterPath.startsWith('/') ? '' : '/'}${chapterPath}`;

  const html = await fetchHtml(url);

  const imgRegex = /(?:data-src|data-lazy-src|src)\s*=\s*["'](https?:\/\/[^"']+\.(?:jpg|jpeg|png|webp)(?:\?[^"']*)?)["']/gi;
  const seen = new Set();
  const rawUrls = [];
  let match;

  while ((match = imgRegex.exec(html)) !== null) {
    const imgUrl = decodeHtmlEntities(match[1]).trim();
    if (!imgUrl || seen.has(imgUrl)) continue;
    if (/storage\/images\/raw|no-cover|favicon|cover|thumb|logo|avatar|banner|icon/i.test(imgUrl)) {
      continue;
    }
    seen.add(imgUrl);
    rawUrls.push(imgUrl);
  }

  // Known issue: older chapters hosted on cdn.manhwa18.com sometimes return HTTP 526 (bad origin SSL).
  // Verify the first image once before caching so we don't persist broken chapters.
  if (rawUrls.length > 0 && /^https?:\/\/cdn\.manhwa18\.com\//i.test(rawUrls[0])) {
    const healthy = await isImageHostHealthy(rawUrls[0]);
    if (!healthy) {
      console.warn(`[manhwa18com] Skipping unhealthy cdn.manhwa18.com pages for ${chapterPath}`);
      return [];
    }
  }

  return rawUrls.map((rawCdnUrl, index) => ({
    pageNumber: index + 1,
    rawCdnUrl,
    proxyUrl: buildProxyUrl(rawCdnUrl),
    dimensions: { width: null, height: null }
  }));
}

module.exports = {
  fetchFromManhwa18Com,
  fetchManhwa18ComPages
};
