/**
 * ZokoAnime Direct Stream Extractor
 * Decodes window.__P using XOR deobfuscation with key 'otaku-embed-v1'
 */
const OBF_KEY = 'otaku-embed-v1';

function xor(str) {
  let out = '';
  for (let i = 0; i < str.length; i++) {
    out += String.fromCharCode(str.charCodeAt(i) ^ OBF_KEY.charCodeAt(i % OBF_KEY.length));
  }
  return out;
}

function deobfuscate(blob) {
  // Safe base64 decode + XOR + decodeURIComponent
  const raw = Buffer.from(blob, 'base64').toString('binary');
  const xored = xor(raw);
  // Unescape binary string to UTF-8
  const utf8Str = decodeURIComponent(escape(xored));
  return JSON.parse(utf8Str);
}

async function extractZokoStream(malId, episode, track = 'sub') {
  const url = `https://zokoanime.video/stream/mal/${malId}/${episode}/${track}?color=8B5CF6&autoplay=1&asi=1&autonext=1`;
  const headers = {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    'Referer': 'https://animeverse.com'
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    clearTimeout(timeoutId);

    if (!res.ok) {
      throw new Error(`Zoko HTTP ${res.status}: ${res.statusText}`);
    }

    const html = await res.text();
    const match = html.match(/window\.__P\s*=\s*["']([^"']+)["']/);
    if (!match) {
      throw new Error('window.__P not found in ZokoAnime HTML');
    }

    const decoded = deobfuscate(match[1]);
    const rawStreamUrl = decoded.src || decoded.file || decoded.source || decoded.url || decoded.sources?.[0]?.file || decoded.sources?.[0]?.url || decoded.sources?.[0]?.src;

    if (!rawStreamUrl) {
      throw new Error('No valid stream file found in Zoko payload');
    }

    // Format subtitle tracks
    const rawTracks = decoded.subtitles || decoded.tracks || [];
    const subtitles = rawTracks
      .map(t => ({
        url: t.src || t.file || t.url,
        lang: t.lang || t.label || t.language || 'English',
        label: t.label || t.language || 'English',
        default: !!t.default
      }))
      .filter(t => t.url);

    // Normalize optional skip timestamps from Zoko payload
    const skip = decoded.skip || {};
    const intro = decoded.intro || skip.intro || skip.op || null;
    const outro = decoded.outro || skip.outro || skip.ed || null;

    return {
      success: true,
      provider: 'zoko',
      streamUrl: rawStreamUrl,
      format: 'hls',
      qualities: ['1080p', '720p', '360p', 'Auto'],
      subtitles,
      intro,
      outro
    };
  } catch (err) {
    clearTimeout(timeoutId);
    throw err;
  }
}

module.exports = {
  extractZokoStream,
  deobfuscate
};
