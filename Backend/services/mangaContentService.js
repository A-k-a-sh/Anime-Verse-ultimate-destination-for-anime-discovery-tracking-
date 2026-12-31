const MangaChapterIndex = require('../models/MangaChapterIndex');
const MangaChapterPages = require('../models/MangaChapterPages');
const Manga = require('../models/Manga');
const aniListApi = require('../utils/aniListApi');
const { fetchFromWeebCentral, fetchWeebCentralPages } = require('./mangaProviders/weebCentralProvider');
const { fetchFromMangaKatana, fetchMangaKatanaPages } = require('./mangaProviders/mangaKatanaProvider');
const { fetchFromNHentai, fetchNHentaiPages } = require('./mangaProviders/nhentaiProvider');
const { fetchFromHentaiEra, fetchHentaiEraPages } = require('./mangaProviders/hentaiEraProvider');
const { fetchFromManhwa18Cc, fetchManhwa18CcPages } = require('./mangaProviders/manhwa18ccProvider');
const { fetchFromManhwa18Com, fetchManhwa18ComPages } = require('./mangaProviders/manhwa18comProvider');

const MANGADEX_BASE = 'https://api.mangadex.org';
const MANGAPILL_BASE = 'https://mangapill.com';
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const MANGADEX_USER_AGENT = 'AnimeVerse/1.0';
// Bump this whenever provider matching/filtering changes to auto-invalidate stale caches (local + Atlas)
const CACHE_VERSION = 7;

/**
 * Helper to fetch JSON with custom headers and timeout
 */
async function fetchJson(url, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), options.timeout || 12000);

  try {
    const { headers: customHeaders, timeout: _timeout, ...restOptions } = options;
    const res = await fetch(url, {
      ...restOptions,
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'application/json',
        ...customHeaders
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

/**
 * Helper to fetch HTML text with custom headers and timeout
 */
async function fetchHtml(url, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), options.timeout || 12000);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        ...options.headers
      },
      ...options
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${res.statusText} for ${url}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Sanitize manga title for search queries
 */
function sanitizeSearchTitle(title) {
  if (!title) return '';
  return title
    .replace(/[^\w\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Compare two chapter strings numerically or lexicographically
 */
function parseChapterNumber(chStr) {
  if (!chStr) return 0;
  const match = String(chStr).match(/[\d.]+/);
  return match ? parseFloat(match[0]) : 0;
}

// Normalize title for strict similarity comparisons
const normalizeTitle = (str) =>
  String(str || '')
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const NOISE_KEYWORDS = [
  'anthology',
  'novel',
  'light novel',
  'web novel',
  'databook',
  'guidebook',
  'art book',
  'artbook',
  'in color',
  'chibi',
  '4 koma',
  'recipes',
  'academy',
  'party',
  'side story',
  'episode of',
  'colored',
  'fan colored',
  'doujinshi',
  'spin off',
  'spinoff',
  'sd'
];

const hasDisallowedNoise = (targetTitles, candidateText) => {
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
};

const isExactTitleMatch = (targetTitle, candidateTitle) => {
  const normTarget = normalizeTitle(targetTitle);
  const normCand = normalizeTitle(candidateTitle);
  return Boolean(normTarget && normCand && normTarget === normCand);
};

const TITLE_STOPWORDS = new Set([
  'the', 'of', 'a', 'an', 'in', 'on', 'to', 'and', 'for', 'at', 'by', 'is', 'my',
  'no', 'ga', 'wo', 'wa', 'ni', 'de', 'to'
]);

// Prevent loose collisions (e.g. "The Garden of Words" matching "The Garden of Sinners")
const isStrongTitleMatch = (targetTitle, candidateTitle) => {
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

  // Strip stopwords before computing overlap so "The Garden of X" can't match "The Garden of Y"
  const meaningfulTarget = targetWords.filter((w) => !TITLE_STOPWORDS.has(w));
  const meaningfulCand = candWords.filter((w) => !TITLE_STOPWORDS.has(w));
  if (meaningfulTarget.length > 0 && meaningfulCand.length > 0) {
    const meaningfulCandSet = new Set(meaningfulCand);
    const meaningfulOverlap = meaningfulTarget.filter((w) => meaningfulCandSet.has(w)).length;
    const meaningfulRatio = meaningfulOverlap / Math.max(meaningfulTarget.length, meaningfulCand.length);
    if (meaningfulRatio < 0.8) return false;
  }

  const candSet = new Set(candWords);
  const overlap = targetWords.filter((w) => candSet.has(w)).length;
  const ratio = overlap / Math.max(targetWords.length, candWords.length);
  return targetWords.length <= 3 ? ratio >= 0.85 : ratio >= 0.8;
};

// =========================================================================
// PROVIDER 1: MANGADEX ADAPTER
// =========================================================================

/**
 * Query MangaDex for manga metadata and chapter feed
 */
async function fetchFromMangaDex(malId, mangaTitleOrTitles, anilistId = null) {
  try {
    const titleVariants = (Array.isArray(mangaTitleOrTitles) ? mangaTitleOrTitles : [mangaTitleOrTitles])
      .map((t) => sanitizeSearchTitle(t))
      .filter((t, i, arr) => t && t.length >= 2 && arr.indexOf(t) === i);
    if (!titleVariants.length) return null;

    const cleanTitle = titleVariants[0];
    const dexHeaders = { 'User-Agent': MANGADEX_USER_AGENT };

    const getDexTitles = (m) => [
      ...Object.values(m.attributes?.title || {}),
      ...(m.attributes?.altTitles || []).flatMap((t) => Object.values(t || {}))
    ].filter(Boolean);

    const hasNoisyDexTagOrTitle = (m, titles) => {
      const tagNames = (m.attributes?.tags || [])
        .map((tag) => Object.values(tag?.attributes?.name || {}).join(' '))
        .join(' ');
      if (hasDisallowedNoise(titleVariants, tagNames)) return true;
      const primaryTitle = Object.values(m.attributes?.title || {})[0] || '';
      if (hasDisallowedNoise(titleVariants, primaryTitle)) return true;
      return titles.length > 0 && titles.every((t) => hasDisallowedNoise(titleVariants, t));
    };

    const hasConflictingId = (m) => {
      const malLink = m.attributes?.links?.mal;
      const alLink = m.attributes?.links?.al;
      if (malLink && String(malLink) !== String(malId)) return true;
      if (anilistId && alLink && String(alLink) !== String(anilistId)) return true;
      return false;
    };

    const pickBestDexMatch = (list) => {
      // 1. Exact MAL link match
      let found = list.find((m) => m.attributes?.links?.mal === String(malId));
      if (found) return found;

      // 2. Exact AniList link match
      if (anilistId) {
        found = list.find((m) => m.attributes?.links?.al === String(anilistId));
        if (found) return found;
      }

      // 3. Exact normalized title match (excluding novels/anthologies/spin-offs and conflicting IDs)
      found = list.find((m) => {
        if (hasConflictingId(m)) return false;
        const titles = getDexTitles(m);
        if (hasNoisyDexTagOrTitle(m, titles)) return false;
        return titles.some((t) => titleVariants.some((v) => isExactTitleMatch(v, t)));
      });
      if (found) return found;

      // 4. Strong title match (excluding novels/anthologies/spin-offs and conflicting IDs)
      found = list.find((m) => {
        if (hasConflictingId(m)) return false;
        const titles = getDexTitles(m);
        if (hasNoisyDexTagOrTitle(m, titles)) return false;
        return titles.some((t) => titleVariants.some((v) => isStrongTitleMatch(v, t)));
      });
      return found || null;
    };

    // 1. Search MangaDex using title variants (limit=25 for reliable ID/exact hits)
    let match = null;
    for (const queryTitle of titleVariants.slice(0, 3)) {
      const searchUrl = `${MANGADEX_BASE}/manga?title=${encodeURIComponent(queryTitle)}&limit=25&includes[]=cover_art&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica&contentRating[]=pornographic`;
      const searchRes = await fetchJson(searchUrl, { timeout: 8000, headers: dexHeaders });
      const mangaList = searchRes.data || [];
      match = pickBestDexMatch(mangaList);
      if (match) break;

      // Retry with subtitle after ":" or "–" if primary query returned nothing
      if (!mangaList.length && /[:–—-]/.test(queryTitle)) {
        const subTitle = sanitizeSearchTitle(queryTitle.split(/[:–—-]/).pop());
        if (subTitle && subTitle.length >= 3 && subTitle !== queryTitle) {
          const retryUrl = `${MANGADEX_BASE}/manga?title=${encodeURIComponent(subTitle)}&limit=25&includes[]=cover_art&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica&contentRating[]=pornographic`;
          const retryRes = await fetchJson(retryUrl, { timeout: 8000, headers: dexHeaders });
          match = pickBestDexMatch(retryRes.data || []);
          if (match) break;
        }
      }
    }

    if (!match) {
      console.log(`[MangaDex] No confident title/ID match found for "${cleanTitle}" (MAL ${malId})`);
      return null;
    }
    const mangaDexId = match.id;

    // 2. Fetch all English chapter feed pages (MangaDex max limit=500 per request)
    const PAGE_LIMIT = 500;
    const MAX_OFFSET = 3000;
    const rawChapters = [];
    let offset = 0;

    while (offset < MAX_OFFSET) {
      const feedUrl = `${MANGADEX_BASE}/manga/${mangaDexId}/feed?translatedLanguage[]=en&order[chapter]=asc&limit=${PAGE_LIMIT}&offset=${offset}&includeExternalUrl=0&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica&contentRating[]=pornographic`;
      const feedRes = await fetchJson(feedUrl, { timeout: 10000, headers: dexHeaders });
      const pageData = feedRes.data || [];
      rawChapters.push(...pageData);

      const total = typeof feedRes.total === 'number' ? feedRes.total : rawChapters.length;
      if (pageData.length < PAGE_LIMIT || offset + pageData.length >= total) {
        break;
      }
      offset += PAGE_LIMIT;
    }

    if (!rawChapters.length) {
      console.log(`[MangaDex] 0 readable EN chapters found for "${cleanTitle}" (likely licensed to MangaPlus/Viz)`);
      return null;
    }

    // 3. Map and deduplicate chapters by chapter number
    const chapterMap = new Map();

    for (let i = 0; i < rawChapters.length; i++) {
      const ch = rawChapters[i];
      const chNum = ch.attributes?.chapter ? String(ch.attributes.chapter) : String(i + 1);
      
      // If not yet added or current one has a title while previous had none, keep best
      if (!chapterMap.has(chNum) || (!chapterMap.get(chNum).title && ch.attributes?.title)) {
        chapterMap.set(chNum, {
          id: ch.id,
          chapter: chNum,
          title: ch.attributes?.title || `Chapter ${chNum}`,
          volume: ch.attributes?.volume || null,
          date: ch.attributes?.publishAt ? new Date(ch.attributes.publishAt) : null
        });
      }
    }

    const chapters = Array.from(chapterMap.values());
    chapters.sort((a, b) => parseChapterNumber(a.chapter) - parseChapterNumber(b.chapter));

    return {
      provider: 'mangadex',
      totalChapters: chapters.length,
      chapters
    };
  } catch (err) {
    console.warn(`[MangaDex] Error fetching chapters for "${mangaTitle}":`, err.message);
    return null;
  }
}

/**
 * Fetch chapter page images from MangaDex@Home CDN
 */
async function fetchMangaDexPages(chapterId) {
  const atHomeUrl = `${MANGADEX_BASE}/at-home/server/${chapterId}`;
  const atHomeData = await fetchJson(atHomeUrl, { timeout: 10000, headers: { 'User-Agent': MANGADEX_USER_AGENT } });

  const baseUrl = atHomeData.baseUrl;
  const hash = atHomeData.chapter?.hash;
  const pageFiles = atHomeData.chapter?.data || [];

  if (!pageFiles.length || !baseUrl || !hash) {
    throw new Error('MangaDex@Home returned empty page list');
  }

  return pageFiles.map((filename, index) => {
    const rawCdnUrl = `${baseUrl}/data/${hash}/${filename}`;
    const proxyUrl = `/api/manga/proxy-image?url=${encodeURIComponent(rawCdnUrl)}&referer=${encodeURIComponent('https://mangadex.org/')}`;
    return {
      pageNumber: index + 1,
      rawCdnUrl,
      proxyUrl,
      dimensions: { width: null, height: null }
    };
  });
}

// =========================================================================
// PROVIDER 2: MANGAPILL ADAPTER (Scraper Fallback for Jump / Big Hits)
// =========================================================================

/**
 * Query MangaPill for manga chapters
 */
async function fetchFromMangaPill(mangaTitleOrTitles) {
  try {
    const titleVariants = (Array.isArray(mangaTitleOrTitles) ? mangaTitleOrTitles : [mangaTitleOrTitles])
      .map((t) => sanitizeSearchTitle(t))
      .filter((t, i, arr) => t && t.length >= 2 && arr.indexOf(t) === i);
    if (!titleVariants.length) return null;

    const cleanTitle = titleVariants[0];
    let candidates = [];

    for (const queryTitle of titleVariants.slice(0, 3)) {
      const searchUrl = `${MANGAPILL_BASE}/search?q=${encodeURIComponent(queryTitle)}`;
      const searchHtml = await fetchHtml(searchUrl, { timeout: 8000 });

      const linkRegex = /<a[^>]*href="(\/manga\/\d+\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
      const seenPaths = new Set();
      const found = [];
      let linkMatch;

      while ((linkMatch = linkRegex.exec(searchHtml)) !== null) {
        const path = linkMatch[1];
        if (seenPaths.has(path)) continue;
        // Split block-level HTML tags so MangaPill's romaji + English lines stay separate
        const rawInner = linkMatch[2];
        const parts = rawInner
          .split(/<\/(?:div|span|p|h\d)>|<br\s*\/?>/i)
          .map((s) =>
            s
              .replace(/<[^>]+>/g, ' ')
              .replace(/&amp;/g, '&')
              .replace(/&#39;|&apos;/g, "'")
              .replace(/&quot;/g, '"')
              .replace(/\s+/g, ' ')
              .trim()
          )
          .filter(Boolean);
        const text = parts.join(' ');
        if (!text) continue;
        seenPaths.add(path);
        found.push({ path, text, titles: parts });
      }

      if (found.length) {
        candidates = found;
        break;
      }
    }

    if (!candidates.length) {
      console.log(`[MangaPill] No search match found for "${cleanTitle}"`);
      return null;
    }

    // Hard-reject anthology / novel / doujinshi / colored / side-story entries
    const cleanCandidates = candidates.filter(({ path, text }) => {
      const slug = path.split('/').pop().replace(/-/g, ' ');
      return !hasDisallowedNoise(titleVariants, text) && !hasDisallowedNoise(titleVariants, slug);
    });

    if (!cleanCandidates.length) {
      console.log(`[MangaPill] All candidates rejected as noise (novel/anthology/etc.) for "${cleanTitle}"`);
      return null;
    }

    const scoreCandidate = ({ path, text, titles = [] }) => {
      const candidateForms = [...titles, path.split('/').pop().replace(/-/g, ' '), text]
        .map(normalizeTitle)
        .filter(Boolean);
      let bestScore = -999;

      for (const variant of titleVariants) {
        const normTarget = normalizeTitle(variant);
        const targetWords = new Set(normTarget.split(/\s+/).filter(Boolean));

        for (const form of candidateForms) {
          let score = 0;
          if (form === normTarget) score += 200;
          else if (form.startsWith(normTarget)) score += 60;
          else if (form.includes(normTarget)) score += 40;

          const textWords = form.split(/\s+/).filter(Boolean);
          const overlap = textWords.filter((w) => targetWords.has(w)).length;
          score += overlap * 5;
          score -= Math.abs(textWords.length - targetWords.size) * 3;
          if (score > bestScore) bestScore = score;
        }
      }
      return bestScore;
    };

    cleanCandidates.sort((a, b) => scoreCandidate(b) - scoreCandidate(a));
    const best = cleanCandidates[0];
    const bestSlug = best.path.split('/').pop().replace(/-/g, ' ');
    const bestForms = [...(best.titles || []), bestSlug, best.text].filter(Boolean);
    const matched = titleVariants.some((v) =>
      bestForms.some((f) => isExactTitleMatch(v, f) || isStrongTitleMatch(v, f))
    );
    if (!matched) {
      console.log(`[MangaPill] Rejecting weak match "${best.text}" for "${cleanTitle}"`);
      return null;
    }
    const mangaPath = best.path;
    const detailUrl = `${MANGAPILL_BASE}${mangaPath}`;
    const detailHtml = await fetchHtml(detailUrl, { timeout: 10000 });

    // Parse all chapter link anchors
    // e.g. <a href="/chapters/3069-10001000/naruto-chapter-1" class="...">Chapter 1</a>
    const chapterRegex = /<a[^>]*href="(\/chapters\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    const chapters = [];
    const seenChapters = new Set();
    let match;

    while ((match = chapterRegex.exec(detailHtml)) !== null) {
      const chapterPath = match[1];
      const rawText = match[2].replace(/<[^>]+>/g, '').trim();

      // Extract chapter number
      const numMatch = rawText.match(/chapter\s+([\d.]+)/i) || chapterPath.match(/chapter-([\d.]+)/i);
      const chNum = numMatch ? numMatch[1] : String(chapters.length + 1);

      if (!seenChapters.has(chNum)) {
        seenChapters.add(chNum);
        chapters.push({
          id: chapterPath, // Store path for direct page scraping
          chapter: chNum,
          title: rawText || `Chapter ${chNum}`,
          volume: null,
          date: null
        });
      }
    }

    if (!chapters.length) {
      console.log(`[MangaPill] No chapter links found on detail page for "${cleanTitle}"`);
      return null;
    }

    // MangaPill lists chapters in descending order. Sort ascending (Chapter 1 first).
    chapters.sort((a, b) => parseChapterNumber(a.chapter) - parseChapterNumber(b.chapter));

    return {
      provider: 'mangapill',
      totalChapters: chapters.length,
      chapters
    };
  } catch (err) {
    console.warn(`[MangaPill] Error fetching chapters for "${mangaTitle}":`, err.message);
    return null;
  }
}

/**
 * Fetch chapter page images from MangaPill
 */
async function fetchMangaPillPages(chapterPath) {
  const normalizedPath = chapterPath.startsWith('/') ? chapterPath : `/${chapterPath}`;
  const chapterUrl = `${MANGAPILL_BASE}${normalizedPath}`;
  const chapterHtml = await fetchHtml(chapterUrl, { timeout: 10000 });

  // Match all image sources: data-src="..." or fallback src="..."
  const dataSrcMatches = [...chapterHtml.matchAll(/data-src="([^"]+)"/g)].map(m => m[1]);
  let imgUrls = dataSrcMatches;

  if (!imgUrls.length) {
    // Fallback: match src inside images with cdn or file in path
    imgUrls = [...chapterHtml.matchAll(/src="([^"]+)"/g)]
      .map(m => m[1])
      .filter(url => url.includes('/file/mangap/') || url.includes('cdn.'));
  }

  if (!imgUrls.length) {
    throw new Error('No page image URLs found in MangaPill chapter HTML');
  }

  return imgUrls.map((rawCdnUrl, index) => {
    const proxyUrl = `/api/manga/proxy-image?url=${encodeURIComponent(rawCdnUrl)}&referer=${encodeURIComponent('https://mangapill.com/')}`;
    return {
      pageNumber: index + 1,
      rawCdnUrl,
      proxyUrl,
      dimensions: { width: null, height: null }
    };
  });
}

// =========================================================================
// SERVICE EXPORTS (WATERFALL RESOLVER & DB CACHE)
// =========================================================================

const mangaContentService = {
  /**
   * Resolve manga title given malId
   */
  async resolveTitle(malId, passedTitle = null) {
    if (passedTitle && passedTitle.trim()) {
      return passedTitle.trim();
    }

    try {
      const numMalId = parseInt(malId, 10);
      const cachedManga = await Manga.findOne({ malId: numMalId });
      if (cachedManga) {
        return cachedManga.title || cachedManga.titleEnglish || cachedManga.titleJapanese || '';
      }

      const aniListDetails = await aniListApi.getMangaById(numMalId);
      return aniListDetails?.data?.title || aniListDetails?.data?.titleEnglish || '';
    } catch (err) {
      console.warn(`[mangaContentService] Failed to resolve title for MAL ID ${malId}:`, err.message);
      return '';
    }
  },

  /**
   * Get full chapter list using Database-First multi-source waterfall:
   * 1. Check MongoDB MangaChapterIndex (< 15ms)
   * 2. Try MangaDex API (Official / Open)
   * 3. Fallback to MangaPill Scraper (100% on Big Hits)
   * 4. Persist newly fetched index into MongoDB
   */
  async getChapters(malId, providedTitle = null, options = {}) {
    const forceRefresh = Boolean(options?.forceRefresh);
    const numMalId = parseInt(malId, 10);
    if (isNaN(numMalId)) {
      throw new Error('Invalid MAL ID');
    }

    // Check known chapter count from DB metadata (when available) to detect sparse/partial indexes
    const mangaMeta = await Manga.findOne({ malId: numMalId }, 'chapters title titleEnglish titleJapanese').lean();
    const knownChapters = mangaMeta?.chapters > 0 ? mangaMeta.chapters : null;

    // 1. Check MongoDB Cache first (skip when forceRefresh is requested)
    const cachedIndex = await MangaChapterIndex.findOne({ malId: numMalId });
    const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

    if (!forceRefresh && cachedIndex && cachedIndex.chapters && cachedIndex.chapters.length > 0) {
      const isCurrentVersion = cachedIndex.cacheVersion === CACHE_VERSION;
      const isFresh = (Date.now() - new Date(cachedIndex.lastUpdated).getTime()) < CACHE_TTL_MS;
      const isSuspiciouslySparse =
        (knownChapters && cachedIndex.totalChapters < knownChapters * 0.8) ||
        (cachedIndex.provider === 'mangadex' && cachedIndex.totalChapters < 15 && (!knownChapters || knownChapters > cachedIndex.totalChapters));

      if (isCurrentVersion && isFresh && !isSuspiciouslySparse) {
        return {
          malId: numMalId,
          provider: cachedIndex.provider,
          totalChapters: cachedIndex.totalChapters,
          chapters: cachedIndex.chapters,
          cached: true
        };
      }
    }

    // Resolve manga metadata (all title variants + AniList ID + English/Latin synonyms)
    const isLatinSynonym = (s) => {
      if (!s || typeof s !== 'string') return false;
      const trimmed = s.trim();
      if (trimmed.length < 3 || trimmed.length > 100) return false;
      // Skip non-Latin scripts (Japanese, Korean, Chinese, Cyrillic, Arabic) and accented Spanish/etc.
      return /^[\x20-\x7E]+$/.test(trimmed);
    };
    const metaTitles = [
      providedTitle,
      mangaMeta?.title,
      mangaMeta?.titleEnglish,
      mangaMeta?.titleJapanese
    ].filter((t, i, arr) => t && String(t).trim() && arr.indexOf(t) === i);
    const fullMeta = (mangaMeta?.anilistId && typeof mangaMeta?.isAdult === 'boolean' && Array.isArray(mangaMeta?.synonyms))
      ? mangaMeta
      : await Manga.findOne({ malId: numMalId }, 'anilistId isAdult title titleEnglish titleJapanese synonyms genres').lean();
    const isAdultTitle = Boolean(
      fullMeta?.isAdult ||
      (Array.isArray(fullMeta?.genres) && fullMeta.genres.some((g) => String(g).toLowerCase() === 'hentai'))
    );
    const anilistId = fullMeta?.anilistId || null;
    if (fullMeta) {
      for (const t of [fullMeta.title, fullMeta.titleEnglish, fullMeta.titleJapanese]) {
        if (t && String(t).trim() && !metaTitles.includes(t)) metaTitles.push(t);
      }
      if (Array.isArray(fullMeta.synonyms)) {
        const latinSyns = fullMeta.synonyms.filter(isLatinSynonym).slice(0, 4);
        for (const syn of latinSyns) {
          const cleanSyn = syn.trim();
          if (!metaTitles.includes(cleanSyn)) metaTitles.push(cleanSyn);
        }
      }
    }

    const mangaTitle = metaTitles[0] || await this.resolveTitle(numMalId, providedTitle);
    if (!metaTitles.length && mangaTitle) metaTitles.push(mangaTitle);
    if (!mangaTitle) {
      if (cachedIndex) {
        return {
          malId: numMalId,
          provider: cachedIndex.provider,
          totalChapters: cachedIndex.totalChapters,
          chapters: cachedIndex.chapters,
          cached: true
        };
      }
      throw new Error(`Unable to resolve title for Manga ID ${numMalId}`);
    }

    console.log(`[mangaContentService] Resolving chapters for "${mangaTitle}" (MAL: ${numMalId}, AL: ${anilistId || 'n/a'})...`);

    const isResultSparse = (res) => {
      if (!res || !res.chapters || res.chapters.length === 0) return true;
      if (knownChapters) return res.chapters.length < knownChapters * 0.8;
      return res.chapters.length < 20;
    };

    // 2. Provider 1: MangaDex (official JSON API, now with all contentRating[])
    // Only pass positive IDs as MAL IDs; negative IDs are AniList-only fallbacks.
    const dexResult = await fetchFromMangaDex(numMalId > 0 ? numMalId : null, metaTitles, anilistId || (numMalId < 0 ? Math.abs(numMalId) : null));
    let result = dexResult;

    // 2b. Adult oneshot/doujin fast-path: ONLY use nhentai v2 / HentaiEra for confirmed 1-chapter oneshots/doujinshi
    //     (prevents matching a single random chapter of an ongoing/unknown-count or multi-chapter series as "Chapter 1")
    const allowSingleGalleryAdult = isAdultTitle && knownChapters === 1;
    if (allowSingleGalleryAdult && (!result || !result.chapters || result.chapters.length === 0)) {
      console.log(`[mangaContentService] Adult oneshot fast-path: checking nhentai v2 for "${mangaTitle}"...`);
      const nhResult = await fetchFromNHentai(metaTitles);
      if (nhResult?.chapters?.length > 0) {
        result = nhResult;
      } else {
        console.log(`[mangaContentService] Adult oneshot fast-path: checking HentaiEra for "${mangaTitle}"...`);
        const heResult = await fetchFromHentaiEra(metaTitles);
        if (heResult?.chapters?.length > 0) {
          result = heResult;
        }
      }
    }

    // 2c. Multi-chapter adult manhwa/pornhwa waterfall (manhwa18.cc primary -> manhwa18.com fallback)
    if (isAdultTitle && !allowSingleGalleryAdult && isResultSparse(result)) {
      console.log(`[mangaContentService] Adult multi-chapter check: trying manhwa18.cc for "${mangaTitle}" (current best: ${result?.chapters?.length || 0} chapters)...`);
      const m18ccResult = await fetchFromManhwa18Cc(metaTitles);
      if (m18ccResult?.chapters?.length > (result?.chapters?.length || 0)) {
        result = m18ccResult;
      }
      if (isResultSparse(result)) {
        console.log(`[mangaContentService] Adult multi-chapter check: trying manhwa18.com for "${mangaTitle}" (current best: ${result?.chapters?.length || 0} chapters)...`);
        const m18comResult = await fetchFromManhwa18Com(metaTitles);
        if (m18comResult?.chapters?.length > (result?.chapters?.length || 0)) {
          result = m18comResult;
        }
      }
    }

    // 3. Provider 2: WeebCentral (fast HTML/HTMX, strong manhwa & manga coverage)
    if (isResultSparse(result) && !(isAdultTitle && (result?.provider === 'nhentai' || result?.provider === 'hentaiera'))) {
      console.log(`[mangaContentService] Checking WeebCentral for "${mangaTitle}" (current best: ${result?.chapters?.length || 0} chapters)...`);
      const wcResult = await fetchFromWeebCentral(metaTitles);
      if (wcResult?.chapters?.length > (result?.chapters?.length || 0)) {
        result = wcResult;
      }
    }

    // 4. Provider 3: MangaPill (HTML scraper fallback for Jump / classic manga)
    if (isResultSparse(result) && !(isAdultTitle && (result?.provider === 'nhentai' || result?.provider === 'hentaiera'))) {
      console.log(`[mangaContentService] Checking MangaPill for "${mangaTitle}" (current best: ${result?.chapters?.length || 0} chapters)...`);
      const pillResult = await fetchFromMangaPill(metaTitles);
      if (pillResult?.chapters?.length > (result?.chapters?.length || 0)) {
        result = pillResult;
      }
    }

    // 5. Provider 4: MangaKatana (final fallback for long-running manhwa/manga)
    if (isResultSparse(result) && !(isAdultTitle && (result?.provider === 'nhentai' || result?.provider === 'hentaiera'))) {
      console.log(`[mangaContentService] Checking MangaKatana for "${mangaTitle}" (current best: ${result?.chapters?.length || 0} chapters)...`);
      const mkResult = await fetchFromMangaKatana(metaTitles);
      if (mkResult?.chapters?.length > (result?.chapters?.length || 0)) {
        result = mkResult;
      }
    }

    if (!result || !result.chapters || result.chapters.length === 0) {
      // Only serve stale cache as an outage fallback when it matches the current CACHE_VERSION.
      // Never resurrect an outdated wrong-provider doc after a CACHE_VERSION bump.
      if (
        cachedIndex &&
        cachedIndex.cacheVersion === CACHE_VERSION &&
        cachedIndex.chapters.length > 0
      ) {
        console.warn(`[mangaContentService] External fetch failed for "${mangaTitle}", serving same-version stale cache.`);
        return {
          malId: numMalId,
          provider: cachedIndex.provider,
          totalChapters: cachedIndex.totalChapters,
          chapters: cachedIndex.chapters,
          cached: true
        };
      }

      return {
        malId: numMalId,
        provider: 'none',
        totalChapters: 0,
        chapters: [],
        cached: false
      };
    }

    if (cachedIndex && cachedIndex.cacheVersion === CACHE_VERSION && cachedIndex.chapters && cachedIndex.chapters.length > result.chapters.length) {
      console.log(`[mangaContentService] Keeping existing cache for "${mangaTitle}" (${cachedIndex.chapters.length} > ${result.chapters.length})`);
      return {
        malId: numMalId,
        provider: cachedIndex.provider,
        totalChapters: cachedIndex.totalChapters,
        chapters: cachedIndex.chapters,
        cached: true
      };
    }

    // 4. Upsert into MongoDB MangaChapterIndex
    await MangaChapterIndex.findOneAndUpdate(
      { malId: numMalId },
      {
        malId: numMalId,
        provider: result.provider,
        cacheVersion: CACHE_VERSION,
        totalChapters: result.totalChapters,
        chapters: result.chapters,
        lastUpdated: new Date()
      },
      { upsert: true, new: true }
    );

    return {
      malId: numMalId,
      provider: result.provider,
      totalChapters: result.totalChapters,
      chapters: result.chapters,
      cached: false
    };
  },

  /**
   * Get pages for a specific chapter:
   * 1. Check MongoDB MangaChapterPages (7-day TTL cache)
   * 2. Fetch pages from provider
   * 3. Cache into MongoDB MangaChapterPages
   * 4. Return pages + navigation (prev/next chapter)
   */
  async getChapterPages(malId, chapterNumber, providedTitle = null) {
    const numMalId = parseInt(malId, 10);
    const targetCh = String(chapterNumber).trim();

    if (isNaN(numMalId) || !targetCh) {
      throw new Error('Valid MAL ID and Chapter Number are required');
    }

    // 1. Check MongoDB Cache first
    const cachedPages = await MangaChapterPages.findOne({
      mangaId: numMalId,
      chapter: targetCh
    });

    // Fetch chapter index for navigation metadata
    const chapterIndexData = await this.getChapters(numMalId, providedTitle);
    const allChapters = chapterIndexData.chapters || [];

    // Find current, previous, and next chapter
    const currentIndex = allChapters.findIndex(
      ch => String(ch.chapter).trim() === targetCh || parseChapterNumber(ch.chapter) === parseChapterNumber(targetCh)
    );

    const prevChapter = currentIndex > 0 ? allChapters[currentIndex - 1].chapter : null;
    const nextChapter = (currentIndex >= 0 && currentIndex < allChapters.length - 1)
      ? allChapters[currentIndex + 1].chapter
      : null;

    const currentMeta = currentIndex >= 0 ? allChapters[currentIndex] : null;

    if (cachedPages && cachedPages.cacheVersion === CACHE_VERSION && cachedPages.pages && cachedPages.pages.length > 0) {
      return {
        mangaId: numMalId,
        chapter: targetCh,
        chapterTitle: currentMeta?.title || `Chapter ${targetCh}`,
        totalChapters: allChapters.length,
        totalPages: cachedPages.pages.length,
        provider: cachedPages.provider || chapterIndexData.provider,
        pages: cachedPages.pages,
        navigation: {
          hasPrev: Boolean(prevChapter),
          prevChapter,
          hasNext: Boolean(nextChapter),
          nextChapter
        },
        cached: true
      };
    }

    if (currentIndex === -1 && allChapters.length > 0) {
      throw new Error(`Chapter ${targetCh} not found in available chapter index`);
    }

    const provider = chapterIndexData.provider;
    const targetChapterItem = allChapters[currentIndex];
    let pages = [];

    console.log(`[mangaContentService] Fetching pages for MAL ${numMalId} Ch ${targetCh} via ${provider}...`);

    if (provider === 'mangadex') {
      pages = await fetchMangaDexPages(targetChapterItem.id);
    } else if (provider === 'weebcentral') {
      pages = await fetchWeebCentralPages(targetChapterItem.id);
    } else if (provider === 'mangapill') {
      pages = await fetchMangaPillPages(targetChapterItem.id);
    } else if (provider === 'mangakatana') {
      pages = await fetchMangaKatanaPages(targetChapterItem.id);
    } else if (provider === 'nhentai') {
      pages = await fetchNHentaiPages(targetChapterItem.id);
    } else if (provider === 'hentaiera') {
      pages = await fetchHentaiEraPages(targetChapterItem.id);
    } else if (provider === 'manhwa18cc') {
      pages = await fetchManhwa18CcPages(targetChapterItem.id);
    } else if (provider === 'manhwa18com') {
      pages = await fetchManhwa18ComPages(targetChapterItem.id);
    } else {
      throw new Error(`Unsupported manga content provider: ${provider}`);
    }

    // 3. Cache into MongoDB MangaChapterPages (auto-expires in 7 days via TTL index)
    await MangaChapterPages.findOneAndUpdate(
      { mangaId: numMalId, chapter: targetCh },
      {
        mangaId: numMalId,
        chapter: targetCh,
        totalPages: pages.length,
        provider,
        cacheVersion: CACHE_VERSION,
        pages,
        createdAt: new Date()
      },
      { upsert: true, new: true }
    );

    return {
      mangaId: numMalId,
      chapter: targetCh,
      chapterTitle: currentMeta?.title || `Chapter ${targetCh}`,
      totalChapters: allChapters.length,
      totalPages: pages.length,
      provider,
      pages,
      navigation: {
        hasPrev: Boolean(prevChapter),
        prevChapter,
        hasNext: Boolean(nextChapter),
        nextChapter
      },
      cached: false
    };
  },

  /**
   * Clear cached chapter index and all cached chapter pages for a given manga MAL ID.
   */
  async clearChapterCaches(malId) {
    const numMalId = parseInt(malId, 10);
    if (isNaN(numMalId)) {
      throw new Error('Invalid MAL ID');
    }
    const [indexResult, pagesResult] = await Promise.all([
      MangaChapterIndex.deleteOne({ malId: numMalId }),
      MangaChapterPages.deleteMany({ mangaId: numMalId })
    ]);
    return {
      deletedIndex: indexResult.deletedCount || 0,
      deletedPages: pagesResult.deletedCount || 0
    };
  }
};

module.exports = mangaContentService;