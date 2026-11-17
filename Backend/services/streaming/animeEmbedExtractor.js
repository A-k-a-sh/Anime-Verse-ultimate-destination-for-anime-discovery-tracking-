/**
 * AnimeEmbed Direct Stream Extractor
 * Extracts session from embed page and retrieves decrypted master HLS source
 */
async function extractAnimeEmbedStream(anilistId, episode, track = 'sub') {
  const embedUrl = `https://animeembed.com/embed/ani/${anilistId}/${episode}?track=${track}&accent=8B5CF6`;
  const headers = {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Referer': 'https://animeverse.com'
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    // 1. Fetch embed page to extract session token
    const embedRes = await fetch(embedUrl, { headers, signal: controller.signal });
    if (!embedRes.ok) {
      throw new Error(`AnimeEmbed embed HTTP ${embedRes.status}: ${embedRes.statusText}`);
    }

    const html = await embedRes.text();
    const configMatch = html.match(/<script type="application\/json" id="config">([\s\S]*?)<\/script>/);
    if (!configMatch) {
      throw new Error('Config script tag with session not found in AnimeEmbed HTML');
    }

    const config = JSON.parse(configMatch[1]);
    if (!config.session) {
      throw new Error('No session token present in AnimeEmbed config');
    }

    // 2. Fetch /internal/source with session token
    const sourceUrl = `https://animeembed.com/internal/source?session=${encodeURIComponent(config.session)}&server=1`;
    const sourceRes = await fetch(sourceUrl, {
      headers: {
        'User-Agent': headers['User-Agent'],
        'Referer': embedUrl,
        'Accept': 'application/json'
      },
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    if (!sourceRes.ok) {
      throw new Error(`AnimeEmbed /internal/source HTTP ${sourceRes.status}: ${sourceRes.statusText}`);
    }

    const sourceData = await sourceRes.json();
    if (!sourceData.source) {
      throw new Error('No source stream URL in AnimeEmbed response');
    }

    // Resolve relative source URL if necessary
    const rawStreamUrl = sourceData.source.startsWith('http')
      ? sourceData.source
      : `https://animeembed.com${sourceData.source}`;

    // Normalize subtitle tracks
    const rawTracks = sourceData.tracks || [];
    const subtitles = rawTracks
      .filter(t => t.kind === 'captions' || t.kind === 'subtitles' || (t.file && t.file.includes('.vtt')))
      .map(t => ({
        url: t.file ? (t.file.startsWith('http') ? t.file : `https://animeembed.com${t.file}`) : '',
        lang: t.label || t.language || 'English',
        label: t.label || t.language || 'English',
        default: !!t.default
      }))
      .filter(t => t.url);

    return {
      success: true,
      provider: 'animeembed',
      streamUrl: rawStreamUrl,
      format: 'hls',
      qualities: ['1080p', '720p', '360p', 'Auto'],
      subtitles,
      intro: sourceData.intro || null,
      outro: sourceData.outro || null
    };
  } catch (err) {
    clearTimeout(timeoutId);
    throw err;
  }
}

module.exports = {
  extractAnimeEmbedStream
};
