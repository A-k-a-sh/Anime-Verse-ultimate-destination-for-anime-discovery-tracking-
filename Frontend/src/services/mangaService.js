import api from './api';

// In-memory cache & in-flight request deduplication map (mirrors animeService)
const cache = new Map();
const inFlightRequests = new Map();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes TTL
const MAX_CACHE_ENTRIES = 100;

const getCached = (key) => {
  const item = cache.get(key);
  if (!item) return null;
  if (Date.now() - item.timestamp > CACHE_TTL) {
    cache.delete(key);
    return null;
  }
  return item.data;
};

const setCached = (key, data) => {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { data, timestamp: Date.now() });
};

const cachedFetch = async (key, fetcher) => {
  const cached = getCached(key);
  if (cached !== null) return cached;

  if (inFlightRequests.has(key)) {
    return inFlightRequests.get(key);
  }

  const promise = (async () => {
    try {
      const result = await fetcher();
      if (result && result.success !== false) {
        setCached(key, result);
      }
      return result;
    } finally {
      inFlightRequests.delete(key);
    }
  })();

  inFlightRequests.set(key, promise);
  return promise;
};

export const mangaService = {
  clearCache: () => {
    cache.clear();
    inFlightRequests.clear();
  },

  // Search manga
  search: async (query, params = {}) => {
    const cacheKey = `search:${JSON.stringify({ q: query, ...params })}`;
    return cachedFetch(cacheKey, async () => {
      const response = await api.get('/manga/search', {
        params: { q: query, ...params }
      });
      return response.data;
    });
  },

  searchManga: async (params = {}) => {
    const cacheKey = `searchManga:${JSON.stringify(params)}`;
    return cachedFetch(cacheKey, async () => {
      try {
        const response = await api.get('/manga/search', { params });
        return response.data;
      } catch (error) {
        console.error('searchManga error:', error);
        return { success: false, data: [], error: error.message };
      }
    });
  },

  // Get manga by ID
  getById: async (id) => {
    const cacheKey = `manga:${id}`;
    return cachedFetch(cacheKey, async () => {
      const response = await api.get(`/manga/${id}`);
      return response.data;
    });
  },

  // Force refresh manga metadata (and extras) from AniList (Admin only)
  refreshById: async (id, includeExtras = true) => {
    const response = await api.post(`/manga/${id}/refresh`, null, {
      params: includeExtras ? {} : { extras: 'false' }
    });
    cache.delete(`manga:${id}`);
    cache.delete(`extras:${id}`);
    return response.data;
  },

  // Clear chapter caches & re-resolve chapters from live providers (Admin only)
  refreshChapters: async (id, title = null) => {
    const response = await api.post(`/manga/${id}/refresh-chapters`, title ? { title } : {});
    for (const key of Array.from(cache.keys())) {
      if (key.startsWith(`chapters:${id}:`) || key.startsWith(`chapterPages:${id}:`)) {
        cache.delete(key);
      }
    }
    return response.data;
  },

  // Get manga pictures
  getPictures: async (id) => {
    const cacheKey = `pictures:${id}`;
    return cachedFetch(cacheKey, async () => {
      const response = await api.get(`/manga/${id}/pictures`);
      return response.data;
    });
  },

  // Get manga characters
  getCharacters: async (id) => {
    const cacheKey = `characters:${id}`;
    return cachedFetch(cacheKey, async () => {
      const response = await api.get(`/manga/${id}/characters`);
      return response.data;
    });
  },

  // Get manga recommendations
  getRecommendations: async (id) => {
    const cacheKey = `recommendations:${id}`;
    return cachedFetch(cacheKey, async () => {
      const response = await api.get(`/manga/${id}/recommendations`);
      return response.data;
    });
  },

  // Get manga relations (same-type prequels, sequels, side stories, spin-offs)
  getRelations: async (id) => {
    const cacheKey = `relations:${id}`;
    return cachedFetch(cacheKey, async () => {
      const response = await api.get(`/manga/${id}/relations`);
      return response.data;
    });
  },

  // Get batched manga extras (characters, pictures, recommendations, relations)
  getExtras: async (id) => {
    const cacheKey = `extras:${id}`;
    return cachedFetch(cacheKey, async () => {
      const response = await api.get(`/manga/${id}/extras`);
      return response.data;
    });
  },

  // Get top manga
  getTop: async (params = {}) => {
    const cacheKey = `top:${JSON.stringify(params)}`;
    return cachedFetch(cacheKey, async () => {
      const response = await api.get('/manga/top', { params });
      return response.data;
    });
  },

  // Get trending manga from AniList
  getTrending: async (params = {}) => {
    const cacheKey = `trending:${JSON.stringify(params)}`;
    return cachedFetch(cacheKey, async () => {
      const response = await api.get('/manga/trending', { params });
      return response.data;
    });
  },

  // Get random manga (kept uncached for freshness)
  getRandom: async () => {
    const response = await api.get('/manga/random');
    return response.data;
  },

  // Get manga chapters list
  getChapters: async (id, title = null) => {
    const cacheKey = `chapters:${id}:${title || ''}`;
    return cachedFetch(cacheKey, async () => {
      const params = title ? { title } : {};
      const response = await api.get(`/manga/${id}/chapters`, { params });
      return response.data;
    });
  },

  // Get chapter pages and navigation
  getChapterPages: async (id, chapterNumber, title = null) => {
    const cacheKey = `chapterPages:${id}:${chapterNumber}:${title || ''}`;
    return cachedFetch(cacheKey, async () => {
      const params = title ? { title } : {};
      const response = await api.get(`/manga/${id}/chapter/${chapterNumber}`, { params });

      // Normalize proxyUrl to point directly to backend host in both dev and production
      if (response?.data?.data?.pages && Array.isArray(response.data.data.pages)) {
        const rawApiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
        const backendBase = rawApiUrl.replace(/\/api\/?$/, '');
        const provider = response.data.data.provider;

        response.data.data.pages = response.data.data.pages.map((p) => {
          let fullProxyUrl = p.proxyUrl;
          if (fullProxyUrl && fullProxyUrl.startsWith('/')) {
            fullProxyUrl = `${backendBase}${fullProxyUrl}`;
          }
          return {
            ...p,
            provider: p.provider || provider,
            proxyUrl: fullProxyUrl
          };
        });
      }

      return response.data;
    });
  },
};
