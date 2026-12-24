const MangaChapterIndex = require('../models/MangaChapterIndex');
const MangaChapterPages = require('../models/MangaChapterPages');
const Manga = require('../models/Manga');
const aniListApi = require('../utils/aniListApi');

const MANGADEX_BASE = 'https://api.mangadex.org';
const MANGAPILL_BASE = 'https://mangapill.com';
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const MANGADEX_USER_AGENT = 'AnimeVerse/1.0';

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

// Prevent loose single-word collisions (e.g. "NARUTO: SHADOW RISING" matching "Naruto")
const isStrongTitleMatch = (targetTitle, candidateTitle) => {
  const normTarget = normalizeTitle(targetTitle);
  const normCand = normalizeTitle(candidateTitle);
  if (!normTarget || !normCand) return false;
  if (normTarget === normCand) return true;

  const targetWords = normTarget.split(' ').filter(Boolean);
  const candWords = normCand.split(' ').filter(Boolean);
  if (targetWords.length === 1) {
    return normCand === normTarget;
  }

  const candSet = new Set(candWords);
  const overlap = targetWords.filter((w) => candSet.has(w)).length;
  const ratio = overlap / Math.max(targetWords.length, candWords.length);
  return ratio >= 0.7;
};

// =========================================================================
// PROVIDER 1: MANGADEX ADAPTER
// =========================================================================

/**
 * Query MangaDex for manga metadata and chapter feed
 */
async function fetchFromMangaDex(malId, mangaTitle) {
  try {
    const cleanTitle = sanitizeSearchTitle(mangaTitle);
    if (!cleanTitle) return null;

    // 1. Search for Manga by title (use non-browser UA; MangaDex blocks spoofed Chrome UAs with 403)
    const dexHeaders = { 'User-Agent': MANGADEX_USER_AGENT };
    const searchUrl = `${MANGADEX_BASE}/manga?title=${encodeURIComponent(cleanTitle)}&limit=10&includes[]=cover_art`;
    const searchRes = await fetchJson(searchUrl, { timeout: 8000, headers: dexHeaders });
    let mangaList = searchRes.data || [];

    // Retry with subtitle after ":" or "–" if full title returned no matches
    if (!mangaList.length && /[:–—-]/.test(mangaTitle)) {
      const subTitle = sanitizeSearchTitle(mangaTitle.split(/[:–—-]/).pop());
      if (subTitle && subTitle.length >= 3 && subTitle !== cleanTitle) {
        const retryUrl = `${MANGADEX_BASE}/manga?title=${encodeURIComponent(subTitle)}&limit=10&includes[]=cover_art`;
        const retryRes = await fetchJson(retryUrl, { timeout: 8000, headers: dexHeaders });
        mangaList = retryRes.data || [];
      }
    }
    if (!mangaList.length) return null;

    // Match by MAL link first; otherwise require a strong title match
    let match = mangaList.find(m => m.attributes?.links?.mal === String(malId));
    if (!match) {
      match = mangaList.find((m) => {
        const titles = [
          ...Object.values(m.attributes?.title || {}),
          ...(m.attributes?.altTitles || []).flatMap((t) => Object.values(t || {}))
        ];
        return titles.some((t) => isStrongTitleMatch(cleanTitle, t));
      });
    }
    if (!match) {
      console.log(`[MangaDex] No confident title match found for "${cleanTitle}" (MAL ${malId})`);
      return null;
    }
    const mangaDexId = match.id;

    // 2. Fetch all English chapter feed pages (MangaDex max limit=500 per request)
    const PAGE_LIMIT = 500;
    const MAX_OFFSET = 3000;
    const rawChapters = [];
    let offset = 0;

    while (offset < MAX_OFFSET) {
      const feedUrl = `${MANGADEX_BASE}/manga/${mangaDexId}/feed?translatedLanguage[]=en&order[chapter]=asc&limit=${PAGE_LIMIT}&offset=${offset}&includeExternalUrl=0`;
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
async function fetchFromMangaPill(mangaTitle) {
  try {
    const cleanTitle = sanitizeSearchTitle(mangaTitle);
    if (!cleanTitle) return null;

    const searchUrl = `${MANGAPILL_BASE}/search?q=${encodeURIComponent(cleanTitle)}`;
    const searchHtml = await fetchHtml(searchUrl, { timeout: 8000 });

    // Collect unique manga card links and pick best title match
    const linkRegex = /<a[^>]*href="(\/manga\/\d+\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    const candidates = [];
    const seenPaths = new Set();
    let linkMatch;

    while ((linkMatch = linkRegex.exec(searchHtml)) !== null) {
      const path = linkMatch[1];
      if (seenPaths.has(path)) continue;
      const text = linkMatch[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (!text) continue;
      seenPaths.add(path);
      candidates.push({ path, text });
    }

    if (!candidates.length) {
      console.log(`[MangaPill] No search match found for "${cleanTitle}"`);
      return null;
    }

    const normTarget = cleanTitle.toLowerCase();
    const targetWords = new Set(normTarget.split(/\s+/).filter(Boolean));
    const noiseWords = ['colored', 'novel', 'databook', 'recipes', 'academy', 'party', 'side story', 'episode of', 'sd'];

    const scoreCandidate = ({ path, text }) => {
      const normText = text.toLowerCase().replace(/[^\w\s-]/g, ' ').replace(/\s+/g, ' ').trim();
      const normSlug = path.split('/').pop().replace(/-/g, ' ').toLowerCase();
      let score = 0;

      if (normText === normTarget || normSlug === normTarget) score += 100;
      else if (normText.startsWith(normTarget) || normSlug.startsWith(normTarget)) score += 60;
      else if (normText.includes(normTarget) || normSlug.includes(normTarget)) score += 40;

      const textWords = normText.split(/\s+/).filter(Boolean);
      const overlap = textWords.filter(w => targetWords.has(w)).length;
      score += overlap * 5;
      score -= Math.abs(textWords.length - targetWords.size) * 2;

      for (const noise of noiseWords) {
        if ((normText.includes(noise) || normSlug.includes(noise)) && !normTarget.includes(noise)) {
          score -= 25;
        }
      }
      return score;
    };

    candidates.sort((a, b) => scoreCandidate(b) - scoreCandidate(a));
    const best = candidates[0];
    const bestSlug = best.path.split('/').pop().replace(/-/g, ' ');
    if (!isStrongTitleMatch(cleanTitle, best.text) && !isStrongTitleMatch(cleanTitle, bestSlug)) {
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
  async getChapters(malId, providedTitle = null) {
    const numMalId = parseInt(malId, 10);
    if (isNaN(numMalId)) {
      throw new Error('Invalid MAL ID');
    }

    // Check known chapter count from DB metadata (when available) to detect sparse/partial indexes
    const mangaMeta = await Manga.findOne({ malId: numMalId }, 'chapters title titleEnglish titleJapanese').lean();
    const knownChapters = mangaMeta?.chapters > 0 ? mangaMeta.chapters : null;

    // 1. Check MongoDB Cache first
    const cachedIndex = await MangaChapterIndex.findOne({ malId: numMalId });
    const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

    if (cachedIndex && cachedIndex.chapters && cachedIndex.chapters.length > 0) {
      const isFresh = (Date.now() - new Date(cachedIndex.lastUpdated).getTime()) < CACHE_TTL_MS;
      const isSuspiciouslySparse =
        (knownChapters && cachedIndex.totalChapters < knownChapters * 0.8) ||
        (cachedIndex.provider === 'mangadex' && cachedIndex.totalChapters < 15 && (!knownChapters || knownChapters > cachedIndex.totalChapters));

      if (isFresh && !isSuspiciouslySparse) {
        return {
          malId: numMalId,
          provider: cachedIndex.provider,
          totalChapters: cachedIndex.totalChapters,
          chapters: cachedIndex.chapters,
          cached: true
        };
      }
    }

    // Resolve manga title
    const mangaTitle = await this.resolveTitle(numMalId, providedTitle);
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

    console.log(`[mangaContentService] Resolving chapters for "${mangaTitle}" (MAL: ${numMalId})...`);

    // 2. Try Provider 1: MangaDex
    const dexResult = await fetchFromMangaDex(numMalId, mangaTitle);
    let result = dexResult;

    // 3. Also query Provider 2: MangaPill if MangaDex is missing or looks sparse/partial
    //    (e.g. licensed Jump titles like One Piece only expose 1 promo chapter on MangaDex)
    const dexLooksSparse =
      !dexResult ||
      !dexResult.chapters ||
      dexResult.chapters.length < 20 ||
      (knownChapters && dexResult.chapters.length < knownChapters * 0.8);

    if (dexLooksSparse) {
      console.log(`[mangaContentService] Checking MangaPill for "${mangaTitle}" (MangaDex returned ${dexResult?.chapters?.length || 0} chapters)...`);
      const pillResult = await fetchFromMangaPill(mangaTitle);
      if (pillResult?.chapters?.length > (dexResult?.chapters?.length || 0)) {
        result = pillResult;
      }
    }

    if (!result || !result.chapters || result.chapters.length === 0) {
      // If external fetch fails but stale cache exists, return stale cache
      if (cachedIndex && cachedIndex.chapters.length > 0) {
        console.warn(`[mangaContentService] External fetch failed for "${mangaTitle}", serving stale cache.`);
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

    if (cachedIndex && cachedIndex.chapters && cachedIndex.chapters.length > result.chapters.length) {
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

    if (cachedPages && cachedPages.pages && cachedPages.pages.length > 0) {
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
    } else if (provider === 'mangapill') {
      pages = await fetchMangaPillPages(targetChapterItem.id);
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
  }
};

module.exports = mangaContentService;