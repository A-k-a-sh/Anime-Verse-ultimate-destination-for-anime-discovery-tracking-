const HENTAIERA_BASE = 'https://hentaiera.com';
const HENTAIERA_REFERER = 'https://hentaiera.com/';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const EXT_MAP = {
  w: 'webp',
  j: 'jpg',
  p: 'png',
  g: 'gif'
};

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
 * Extract clean comparison forms from gallery titles such as:
 * "[Artist] Title | English Title [English]" or "Artist - Title"
 */
function extractTitleForms(rawTitle) {
  if (!rawTitle || typeof rawTitle !== 'string') return [];
  const forms = new Set();

  const add = (value) => {
    const cleaned = String(value || '').trim();
    if (cleaned) forms.add(cleaned);
  };

  add(rawTitle);

  const stripped = rawTitle
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  add(stripped);

  for (const segment of stripped.split(/\s*\|\s*|\s+\/\s+|\s+-\s+/)) {
    add(segment);
  }

  return Array.from(forms);
}

async function fetchHtml(url, timeoutMs = 12000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Referer': HENTAIERA_REFERER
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

function parseSearchCards(html) {
  const cards = [];
  const seenIds = new Set();
  const parts = String(html || '').split(/<div\s+class="inner_thumb">/i);

  for (let i = 1; i < parts.length; i++) {
    const chunk = parts[i].slice(0, 2000);
    const titleMatch = chunk.match(
      /<h2[^>]*class="[^"]*gallery_title[^"]*"[^>]*>\s*<a[^>]*href="\/gallery\/(\d+)\/?"[^>]*>([\s\S]*?)<\/a>/i
    );
    const fallbackMatch = !titleMatch
      ? chunk.match(/<a[^>]*href="\/gallery\/(\d+)\/?"[^>]*>[\s\S]*?alt="([^"]+)"/i)
      : null;

    const match = titleMatch || fallbackMatch;
    if (!match) continue;

    const galleryId = match[1];
    if (seenIds.has(galleryId)) continue;
    seenIds.add(galleryId);

    const rawTitle = match[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const title = decodeHtmlEntities(rawTitle);
    if (!title) continue;

    const isEnglish =
      /href="\/language\/english\/?"/i.test(chunk) ||
      /\bflag-us\b|\bflag-gb\b/i.test(chunk) ||
      /\[eng(?:lish)?\]|\beng(?:lish)?\b/i.test(title);

    cards.push({ id: galleryId, title, isEnglish });
  }

  return cards;
}

function parseHiddenInput(html, inputId) {
  const pattern = new RegExp(
    `<input[^>]*id="${inputId}"[^>]*value="([^"]*)"|<input[^>]*value="([^"]*)"[^>]*id="${inputId}"`,
    'i'
  );
  const match = String(html || '').match(pattern);
  return match ? (match[1] ?? match[2] ?? '').trim() : '';
}

function parseGThMap(html) {
  const match = String(html || '').match(/var\s+g_th\s*=\s*(?:\$\.parseJSON|JSON\.parse)\(\s*'([^']+)'\s*\)/i);
  if (!match) return null;

  try {
    return JSON.parse(match[1]);
  } catch (err) {
    console.warn('[HentaiEra] Failed to parse g_th JSON:', err.message);
    return null;
  }
}

/**
 * Search HentaiEra HTML for a matching gallery (preferring English & strict title match).
 * Returns a single-chapter manga index object or null if no confident match.
 */
async function fetchFromHentaiEra(titleVariants) {
  try {
    const variants = (Array.isArray(titleVariants) ? titleVariants : [titleVariants])
      .map((t) => sanitizeSearchTitle(t))
      .filter((t, i, arr) => t && t.length >= 2 && arr.indexOf(t) === i);

    if (!variants.length) return null;

    const cleanTitle = variants[0];
    const scoredMatches = [];
    const seenIds = new Set();

    for (const queryTitle of variants.slice(0, 3)) {
      const searchUrl = `${HENTAIERA_BASE}/search/?key=${encodeURIComponent(queryTitle)}`;
      let html;
      try {
        html = await fetchHtml(searchUrl, 10000);
      } catch (err) {
        console.warn(`[HentaiEra] Search failed for "${queryTitle}":`, err.message);
        continue;
      }

      const cards = parseSearchCards(html);
      for (const card of cards) {
        if (seenIds.has(card.id)) continue;

        const candidateForms = extractTitleForms(card.title);
        const hasExact = variants.some((v) =>
          candidateForms.some((form) => isExactTitleMatch(v, form))
        );
        const hasStrong =
          hasExact ||
          variants.some((v) => candidateForms.some((form) => isStrongTitleMatch(v, form)));

        if (!hasStrong) continue;

        seenIds.add(card.id);
        const score = (card.isEnglish ? 1000 : 0) + (hasExact ? 500 : 200);
        scoredMatches.push({ card, score, hasExact });
      }

      if (scoredMatches.some((m) => m.card.isEnglish && m.hasExact)) {
        break;
      }
    }

    if (!scoredMatches.length) {
      console.log(`[HentaiEra] No confident title match found for "${cleanTitle}"`);
      return null;
    }

    scoredMatches.sort((a, b) => b.score - a.score);
    const best = scoredMatches[0].card;

    return {
      provider: 'hentaiera',
      totalChapters: 1,
      chapters: [
        {
          id: String(best.id),
          chapter: '1',
          title: best.title,
          volume: null,
          date: null
        }
      ]
    };
  } catch (err) {
    console.warn('[HentaiEra] Error fetching gallery index:', err.message);
    return null;
  }
}

/**
 * Fetch all page image URLs for a given HentaiEra gallery ID.
 */
async function fetchHentaiEraPages(galleryId) {
  const cleanId = String(galleryId || '').trim();
  if (!cleanId) {
    throw new Error('Valid HentaiEra gallery ID is required');
  }

  const galleryUrl = `${HENTAIERA_BASE}/gallery/${encodeURIComponent(cleanId)}/`;
  const html = await fetchHtml(galleryUrl, 12000);

  let loadServer = parseHiddenInput(html, 'load_server');
  let loadDir = parseHiddenInput(html, 'load_dir');
  let loadId = parseHiddenInput(html, 'load_id');
  const loadPages = parseInt(parseHiddenInput(html, 'load_pages'), 10) || 0;

  if (!loadServer || !loadDir || !loadId) {
    const cdnFallback = html.match(/https?:\/\/m(\d+)\.hentaiera\.com\/([^/]+)\/([^/]+)\/(?:cover|\d+t?)\./i);
    if (cdnFallback) {
      loadServer = loadServer || cdnFallback[1];
      loadDir = loadDir || cdnFallback[2];
      loadId = loadId || cdnFallback[3];
    }
  }

  if (!loadServer || !loadDir || !loadId) {
    throw new Error(`HentaiEra gallery ${cleanId} missing CDN server metadata`);
  }

  const gTh = parseGThMap(html);
  const pageCount = gTh ? Object.keys(gTh).length : loadPages;

  if (!pageCount || pageCount <= 0) {
    throw new Error(`HentaiEra gallery ${cleanId} returned empty page list`);
  }

  const cdnBase = `https://m${loadServer}.hentaiera.com/${loadDir}/${loadId}`;
  const pages = [];

  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
    let ext = 'webp';
    let width = null;
    let height = null;

    const meta = gTh?.[String(pageNumber)];
    if (typeof meta === 'string') {
      const [typeCode, w, h] = meta.split(',');
      ext = EXT_MAP[String(typeCode || '').toLowerCase()] || 'webp';
      width = w ? parseInt(w, 10) || null : null;
      height = h ? parseInt(h, 10) || null : null;
    }

    const rawCdnUrl = `${cdnBase}/${pageNumber}.${ext}`;
    const proxyUrl = `/api/manga/proxy-image?url=${encodeURIComponent(rawCdnUrl)}&referer=${encodeURIComponent(HENTAIERA_REFERER)}`;

    pages.push({
      pageNumber,
      rawCdnUrl,
      proxyUrl,
      dimensions: { width, height }
    });
  }

  return pages;
}

module.exports = {
  fetchFromHentaiEra,
  fetchHentaiEraPages
};
