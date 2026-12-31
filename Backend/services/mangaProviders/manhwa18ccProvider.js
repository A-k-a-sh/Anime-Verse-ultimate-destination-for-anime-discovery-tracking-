const MANHWA18CC_BASE = 'https://manhwa18.cc';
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
      .replace(/-\d{1,3}$/i, '') // e.g. secret-class-01 -> secret class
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

    const matchedCand = tWords.filter((w) => cWords.has(w)).length;
    const matchedSlug = tWords.filter((w) => sWords.has(w)).length;
    const matched = Math.max(matchedCand, matchedSlug);
    const ratio = matched / tWords.length;

    // Require strong overlap; reject loose partial matches on short titles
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
        'Referer': `${MANHWA18CC_BASE}/`,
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

function parseChapterNumberFromSlug(chSlug) {
  const m = String(chSlug || '').match(/chapter-(\d+(?:-\d+)?)/i);
  if (!m) return null;
  return m[1].replace('-', '.');
}

function buildProxyUrl(rawUrl) {
  return `/api/manga/proxy-image?url=${encodeURIComponent(rawUrl)}`;
}

async function searchBestSeries(titleVariants) {
  const candidates = new Map();
  const searchQueries = [];
  for (const raw of titleVariants.slice(0, 6)) {
    const q = String(raw || '').trim();
    if (!q || searchQueries.includes(q)) continue;
    searchQueries.push(q);
    // Also add a concise keyword fallback (last 3 significant words) for long English synonyms
    // e.g. "Keep This A Secret From Mom!" -> "Secret From Mom"
    const sig = q.replace(/[^\w\s]/g, ' ').split(/\s+/).filter((w) => w && !/^(?:the|a|an|this|it|your|keep)$/i.test(w));
    if (sig.length >= 3) {
      const concise = sig.slice(-3).join(' ');
      if (concise.toLowerCase() !== q.toLowerCase() && !searchQueries.includes(concise)) {
        searchQueries.push(concise);
      }
    }
  }

  for (const q of searchQueries.slice(0, 8)) {

    try {
      const searchUrl = `${MANHWA18CC_BASE}/search?q=${encodeURIComponent(q)}`;
      const html = await fetchHtml(searchUrl);

      // Capture <a href="/webtoon/<slug>" title="...">...</a>
      const anchorRegex = /<a[^>]*href="\/webtoon\/([^"\/?#]+)"[^>]*>([\s\S]*?)<\/a>/gi;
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
      console.warn(`[manhwa18cc] Search failed for "${q}":`, err.message);
    }
  }

  return Array.from(candidates.values()).sort((a, b) => b.score - a.score)[0] || null;
}

async function fetchFromManhwa18Cc(titles) {
  const titleVariants = (Array.isArray(titles) ? titles : [titles])
    .map((t) => String(t || '').trim())
    .filter((t, i, arr) => t && arr.indexOf(t) === i);

  if (titleVariants.length === 0) return null;

  const best = await searchBestSeries(titleVariants);
  if (!best) return null;

  try {
    const seriesHtml = await fetchHtml(`${MANHWA18CC_BASE}/webtoon/${best.slug}`);
    const escapedSlug = best.slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const chapterRegex = new RegExp(
      `<a[^>]*href="(\\/webtoon\\/${escapedSlug}\\/(chapter-[^"\\/?#]+))"[^>]*>([\\s\\S]*?)<\\/a>`,
      'gi'
    );

    const byChapter = new Map();
    let match;
    while ((match = chapterRegex.exec(seriesHtml)) !== null) {
      const chPath = match[1];
      const chSlug = match[2];
      const chNum = parseChapterNumberFromSlug(chSlug);
      if (!chNum) continue;

      if (!byChapter.has(chNum)) {
        const label = stripTags(match[3]);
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

    console.log(`[manhwa18cc] Matched "${best.title}" (${best.slug}) with ${chapters.length} chapters.`);
    return {
      provider: 'manhwa18cc',
      totalChapters: chapters.length,
      chapters
    };
  } catch (err) {
    console.warn(`[manhwa18cc] Chapter fetch failed for "${best.slug}":`, err.message);
    return null;
  }
}

async function fetchManhwa18CcPages(chapterPath) {
  if (!chapterPath) throw new Error('Missing manhwa18.cc chapter path');
  const url = chapterPath.startsWith('http')
    ? chapterPath
    : `${MANHWA18CC_BASE}${chapterPath.startsWith('/') ? '' : '/'}${chapterPath}`;

  const html = await fetchHtml(url);

  // Narrow to reader container when present to avoid pulling header/related thumbnails
  const readerMatch = html.match(/<div[^>]*class="[^"]*read-content[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<(?:div|section|script)/i);
  const scope = readerMatch ? readerMatch[1] : html;

  const imgRegex = /(?:data-src|data-lazy-src|src)\s*=\s*["'](https?:\/\/[^"']+\.(?:jpg|jpeg|png|webp)(?:\?[^"']*)?)["']/gi;
  const seen = new Set();
  const rawUrls = [];
  let match;

  while ((match = imgRegex.exec(scope)) !== null) {
    const imgUrl = decodeHtmlEntities(match[1]).trim();
    if (!imgUrl || seen.has(imgUrl)) continue;
    if (/images\/manhwa18|\/manga\/[^/]+\.(?:jpg|jpeg|png|webp)|cover|thumb|logo|avatar|banner|icon/i.test(imgUrl)) {
      continue;
    }
    seen.add(imgUrl);
    rawUrls.push(imgUrl);
  }

  return rawUrls.map((rawCdnUrl, index) => ({
    pageNumber: index + 1,
    rawCdnUrl,
    proxyUrl: buildProxyUrl(rawCdnUrl),
    dimensions: { width: null, height: null }
  }));
}

module.exports = {
  fetchFromManhwa18Cc,
  fetchManhwa18CcPages
};
