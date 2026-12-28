const NHENTAI_API_BASE = 'https://nhentai.net/api/v2';
const NHENTAI_REFERER = 'https://nhentai.net/';
const NHENTAI_USER_AGENT = 'AnimeVerse/1.0';
const ENGLISH_TAG_ID = 12227;
const DEFAULT_IMAGE_SERVERS = [
  'https://i1.nhentai.net',
  'https://i2.nhentai.net',
  'https://i3.nhentai.net',
  'https://i4.nhentai.net'
];
const CDN_CACHE_TTL_MS = 60 * 60 * 1000;

let cachedImageServers = null;
let cachedCdnTimestamp = 0;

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
 * Extract clean comparison forms from doujinshi titles such as:
 * "[Artist (Circle)] Main Title | English Title [English] [Decensored]"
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

  for (const segment of stripped.split(/\s*\|\s*|\s+\/\s+/)) {
    add(segment);
  }

  return Array.from(forms);
}

async function fetchJson(url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': NHENTAI_USER_AGENT,
        'Accept': 'application/json'
      }
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${res.statusText} for ${url}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timeoutId);
  }
}

async function getCdnImageBase() {
  if (
    cachedImageServers &&
    cachedImageServers.length > 0 &&
    Date.now() - cachedCdnTimestamp < CDN_CACHE_TTL_MS
  ) {
    return cachedImageServers[0];
  }

  try {
    const cdnConfig = await fetchJson(`${NHENTAI_API_BASE}/cdn`, 8000);
    const servers = Array.isArray(cdnConfig?.image_servers)
      ? cdnConfig.image_servers.filter((s) => typeof s === 'string' && s.startsWith('https://'))
      : [];

    if (servers.length > 0) {
      cachedImageServers = servers.map((s) => s.replace(/\/+$/, ''));
      cachedCdnTimestamp = Date.now();
      return cachedImageServers[0];
    }
  } catch (err) {
    console.warn('[nhentai] Failed to fetch CDN config, using default:', err.message);
  }

  return DEFAULT_IMAGE_SERVERS[0];
}

function isEnglishGallery(item) {
  if (Array.isArray(item?.tag_ids) && item.tag_ids.includes(ENGLISH_TAG_ID)) {
    return true;
  }
  if (Array.isArray(item?.tags)) {
    return item.tags.some(
      (tag) =>
        tag?.id === ENGLISH_TAG_ID ||
        (tag?.type === 'language' && String(tag?.name || tag?.slug || '').toLowerCase() === 'english')
    );
  }
  const titleStr = String(item?.english_title || item?.title?.english || '');
  return /\[eng(?:lish)?\]|\beng(?:lish)?\b/i.test(titleStr);
}

function getGalleryTitle(item) {
  return (
    item?.title?.pretty ||
    item?.title?.english ||
    item?.english_title ||
    item?.title?.japanese ||
    item?.japanese_title ||
    `Gallery ${item?.id}`
  );
}

/**
 * Search nhentai v2 API for a matching gallery (preferring English translations).
 * Returns a single-chapter manga index object or null if no confident match.
 */
async function fetchFromNHentai(titleVariants) {
  try {
    const variants = (Array.isArray(titleVariants) ? titleVariants : [titleVariants])
      .map((t) => sanitizeSearchTitle(t))
      .filter((t, i, arr) => t && t.length >= 2 && arr.indexOf(t) === i);

    if (!variants.length) return null;

    const cleanTitle = variants[0];
    const scoredMatches = [];
    const seenIds = new Set();

    for (const queryTitle of variants.slice(0, 3)) {
      const searchUrl = `${NHENTAI_API_BASE}/search?query=${encodeURIComponent(queryTitle)}&page=1`;
      let searchRes;
      try {
        searchRes = await fetchJson(searchUrl, 10000);
      } catch (err) {
        console.warn(`[nhentai] Search failed for "${queryTitle}":`, err.message);
        continue;
      }

      const results = Array.isArray(searchRes?.result) ? searchRes.result : [];
      for (const item of results) {
        if (!item?.id || seenIds.has(item.id)) continue;
        if (item.blacklisted) continue;

        const candidateForms = [
          ...extractTitleForms(item.english_title),
          ...extractTitleForms(item.japanese_title)
        ];

        const hasExact = variants.some((v) =>
          candidateForms.some((form) => isExactTitleMatch(v, form))
        );
        const hasStrong =
          hasExact ||
          variants.some((v) => candidateForms.some((form) => isStrongTitleMatch(v, form)));

        if (!hasStrong) continue;

        seenIds.add(item.id);
        const isEnglish = isEnglishGallery(item);
        const score =
          (isEnglish ? 1000 : 0) +
          (hasExact ? 500 : 200) +
          Math.min(Number(item.num_favorites) || 0, 200) * 0.1;

        scoredMatches.push({ item, score, isEnglish, hasExact });
      }

      if (scoredMatches.some((m) => m.isEnglish && m.hasExact)) {
        break;
      }
    }

    if (!scoredMatches.length) {
      console.log(`[nhentai] No confident title match found for "${cleanTitle}"`);
      return null;
    }

    scoredMatches.sort((a, b) => b.score - a.score);
    const best = scoredMatches[0].item;
    const galleryId = String(best.id);

    let galleryTitle = getGalleryTitle(best);
    let uploadDate = null;

    try {
      const detail = await fetchJson(`${NHENTAI_API_BASE}/galleries/${galleryId}`, 10000);
      if (detail) {
        galleryTitle = getGalleryTitle(detail);
        if (typeof detail.upload_date === 'number' && detail.upload_date > 0) {
          uploadDate = new Date(detail.upload_date * 1000);
        }
      }
    } catch (err) {
      console.warn(`[nhentai] Detail lookup failed for gallery ${galleryId}, using search metadata:`, err.message);
    }

    return {
      provider: 'nhentai',
      totalChapters: 1,
      chapters: [
        {
          id: galleryId,
          chapter: '1',
          title: galleryTitle,
          volume: null,
          date: uploadDate
        }
      ]
    };
  } catch (err) {
    console.warn('[nhentai] Error fetching gallery index:', err.message);
    return null;
  }
}

/**
 * Fetch all page image URLs for a given nhentai gallery ID via v2 API.
 */
async function fetchNHentaiPages(galleryId) {
  const cleanId = String(galleryId || '').trim();
  if (!cleanId) {
    throw new Error('Valid nhentai gallery ID is required');
  }

  const [detail, cdnBase] = await Promise.all([
    fetchJson(`${NHENTAI_API_BASE}/galleries/${encodeURIComponent(cleanId)}`, 12000),
    getCdnImageBase()
  ]);

  const rawPages = Array.isArray(detail?.pages) ? detail.pages : [];
  if (!rawPages.length) {
    throw new Error(`nhentai gallery ${cleanId} returned empty page list`);
  }

  const mediaId = detail?.media_id ? String(detail.media_id) : '';
  const extMap = { j: 'jpg', p: 'png', g: 'gif', w: 'webp' };

  return rawPages.map((page, index) => {
    const pageNumber = Number(page?.number) || index + 1;
    let rawCdnUrl;

    if (typeof page?.path === 'string' && page.path.trim()) {
      const normalizedPath = page.path.replace(/^\/+/, '');
      rawCdnUrl = `${cdnBase}/${normalizedPath}`;
    } else if (mediaId) {
      const ext = extMap[String(page?.t || '').toLowerCase()] || 'webp';
      rawCdnUrl = `${cdnBase}/galleries/${mediaId}/${pageNumber}.${ext}`;
    } else {
      throw new Error(`nhentai gallery ${cleanId} page ${pageNumber} missing path and media_id`);
    }

    const proxyUrl = `/api/manga/proxy-image?url=${encodeURIComponent(rawCdnUrl)}&referer=${encodeURIComponent(NHENTAI_REFERER)}`;

    return {
      pageNumber,
      rawCdnUrl,
      proxyUrl,
      dimensions: {
        width: typeof page?.width === 'number' ? page.width : null,
        height: typeof page?.height === 'number' ? page.height : null
      }
    };
  });
}

module.exports = {
  fetchFromNHentai,
  fetchNHentaiPages
};
