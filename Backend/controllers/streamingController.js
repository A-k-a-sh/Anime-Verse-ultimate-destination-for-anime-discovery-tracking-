/**
 * Anime Streaming Controller & Zero-Storage Proxy
 * Handles stream extraction orchestration and proxied HLS playback
 */
const { Readable } = require('stream');
const streamManager = require('../services/streaming/streamManager');

// Concurrency Limiter for upstream proxy connections
class ConcurrencyLimiter {
  constructor(concurrency = 30) {
    this.concurrency = concurrency;
    this.running = 0;
    this.queue = [];
  }

  run(task, isCancelledCheck = null) {
    return new Promise((resolve, reject) => {
      this.queue.push({ task, resolve, reject, isCancelledCheck });
      this.next();
    });
  }

  next() {
    if (this.running >= this.concurrency || this.queue.length === 0) {
      return;
    }

    const { task, resolve, reject, isCancelledCheck } = this.queue.shift();

    if (isCancelledCheck && isCancelledCheck()) {
      reject(new Error('Client aborted before stream slot allocated'));
      this.next();
      return;
    }

    this.running++;

    task()
      .then(resolve)
      .catch(reject)
      .finally(() => {
        this.running--;
        this.next();
      });
  }
}

const streamLimiter = new ConcurrencyLimiter(30);

// Allowed upstream hostnames for SSRF protection
const ALLOWED_STREAM_HOSTS = [
  'hls.dramahot.top',
  'dramahot.top',
  'drama1.cfd',
  'animeembed.com',
  'nexabloom.top',
  'hentaidoge.org',
  'hentaimama.io',
  'userfiles.net',
  'watchhentai.net'
];

const DEFAULT_UPSTREAM_ORIGIN = 'https://zokoanime.video';

const UPSTREAM_HOST_HEADERS = {
  'animeembed.com': 'https://animeembed.com',
  'hentaidoge.org': 'https://hentaimama.io',
  'hentaimama.io': 'https://hentaimama.io',
  'userfiles.net': 'https://watchhentai.net',
  'watchhentai.net': 'https://watchhentai.net'
};

function getUpstreamOrigin(hostname) {
  if (!hostname) return DEFAULT_UPSTREAM_ORIGIN;
  for (const [domain, origin] of Object.entries(UPSTREAM_HOST_HEADERS)) {
    if (hostname === domain || hostname.endsWith(`.${domain}`)) {
      return origin;
    }
  }
  return DEFAULT_UPSTREAM_ORIGIN;
}

function isHostAllowed(hostname) {
  if (!hostname) return false;
  return ALLOWED_STREAM_HOSTS.some(allowed => 
    hostname === allowed || hostname.endsWith(`.${allowed}`)
  );
}

/**
 * @desc    Resolve native streaming source for anime episode
 * @route   GET /api/anime/:id/stream/:episode
 * @access  Public
 */
const getAnimeStreamSource = async (req, res) => {
  try {
    const { id, episode } = req.params;
    const { track = 'sub', anilistId } = req.query;

    if (!id || !episode) {
      return res.status(400).json({
        success: false,
        message: 'Anime ID and episode number are required'
      });
    }

    const streamData = await streamManager.getStreamSource(id, episode, track, anilistId);

    // Warn if upstream rotated to a CDN host not yet in ALLOWED_STREAM_HOSTS
    try {
      const streamHost = new URL(streamData.streamUrl).hostname;
      if (!isHostAllowed(streamHost)) {
        console.warn(`[StreamingController] Unwhitelisted CDN host from ${streamData.provider}: ${streamHost}`);
      }
    } catch {
      // Ignore malformed URL here; proxy handles validation
    }

    // Format URLs through local zero-storage proxy with dynamic cache-buster
    const now = Date.now();
    const proxiedStreamUrl = `/api/anime/proxy-stream?url=${encodeURIComponent(streamData.streamUrl)}&_nocache=${now}`;
    const proxiedSources = Array.isArray(streamData.sources)
      ? streamData.sources
          .filter((s) => s && s.url)
          .map((s) => ({
            label: s.label || 'HD',
            url: `/api/anime/proxy-stream?url=${encodeURIComponent(s.url)}&_nocache=${now}`
          }))
      : [];
    const proxiedSubtitles = (streamData.subtitles || []).map(sub => ({
      ...sub,
      url: sub.url ? `/api/anime/proxy-stream?url=${encodeURIComponent(sub.url)}` : ''
    })).filter(s => s.url);

    res.json({
      success: true,
      provider: streamData.provider,
      cached: streamData.cached,
      streamUrl: proxiedStreamUrl,
      rawStreamUrl: streamData.streamUrl,
      format: streamData.format || 'hls',
      qualities: streamData.qualities || ['1080p', '720p', '360p', 'Auto'],
      ...(proxiedSources.length > 0 ? { sources: proxiedSources } : {}),
      subtitles: proxiedSubtitles,
      intro: streamData.intro,
      outro: streamData.outro
    });
  } catch (error) {
    console.error('[StreamingController] Stream resolution error:', error.message);
    res.status(500).json({
      success: false,
      message: process.env.NODE_ENV === 'production'
        ? 'Failed to resolve native stream'
        : (error.message || 'Failed to resolve native stream')
    });
  }
};

/**
 * @desc    Zero-storage streaming proxy for M3U8 playlists, TS video segments, and WebVTT subs
 * @route   GET /api/anime/proxy-stream
 * @access  Public
 */
const proxyStream = async (req, res) => {
  try {
    const targetUrl = req.query.url;

    if (!targetUrl) {
      return res.status(400).send('Missing url parameter');
    }

    // SSRF Validation
    let parsedUrl;
    try {
      parsedUrl = new URL(targetUrl);
      if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
        return res.status(400).send('Invalid URL protocol');
      }
    } catch {
      return res.status(400).send('Invalid URL format');
    }

    if (!isHostAllowed(parsedUrl.hostname)) {
      return res.status(403).send(`Host ${parsedUrl.hostname} is not allowed for stream proxy`);
    }

    // Determine upstream origin & referer from host map
    const upstreamOrigin = getUpstreamOrigin(parsedUrl.hostname);
    const upstreamReferer = `${upstreamOrigin}/`;

    const upstreamHeaders = {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
      'Origin': upstreamOrigin,
      'Referer': upstreamReferer,
      'Accept': '*/*'
    };

    if (req.headers.range) {
      upstreamHeaders['Range'] = req.headers.range;
    }

    const isPlaylist = parsedUrl.pathname.endsWith('.m3u8') || targetUrl.includes('.m3u8');
    const isSubtitle = parsedUrl.pathname.endsWith('.vtt') || targetUrl.includes('.vtt');

    // Run via streamLimiter without new Promise(async ...) anti-pattern and with a single close handler
    await streamLimiter.run(
      () =>
        new Promise((resolveTask, rejectTask) => {
          let taskDone = false;
          let activeStream = null;
          const controller = new AbortController();

          const finish = (err) => {
            if (!taskDone) {
              taskDone = true;
              req.off('close', handleClientClose);
              res.off('finish', handleFinish);
              res.off('error', finish);
              if (err) rejectTask(err);
              else resolveTask();
            }
          };

          const handleFinish = () => finish();
          const handleClientClose = () => {
            controller.abort();
            if (activeStream && !activeStream.destroyed) {
              activeStream.destroy();
            }
            finish();
          };

          req.once('close', handleClientClose);
          res.once('finish', handleFinish);
          res.once('error', finish);

          (async () => {
            try {
              const timeoutMs = isPlaylist ? 10000 : 25000;
              const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

              const upstreamRes = await fetch(targetUrl, {
                headers: upstreamHeaders,
                signal: controller.signal
              });
              clearTimeout(timeoutId);

              if (!upstreamRes.ok && upstreamRes.status !== 206) {
              if (!res.headersSent) {
                res.status(upstreamRes.status).send(`Upstream error: ${upstreamRes.status}`);
              }
              return finish();
            }

            // CASE 1: M3U8 Playlist (Master or Sub-playlist) -> Rewrite URLs
            if (isPlaylist) {
              const m3u8Text = await upstreamRes.text();
              const baseUrl = targetUrl.substring(0, targetUrl.lastIndexOf('/') + 1);
              const now = Date.now();

              const rewritten = m3u8Text
                .split('\n')
                .map(line => {
                  const trimmed = line.trim();
                  if (!trimmed) return line;

                  // Handle any HLS tag containing URI="..." e.g. #EXT-X-MEDIA (audio/subtitles), #EXT-X-KEY, #EXT-X-MAP
                  if (trimmed.startsWith('#')) {
                    if (trimmed.includes('URI="')) {
                      return line.replace(/URI="([^"]+)"/g, (match, uri) => {
                        const abs = uri.startsWith('http') ? uri : `${baseUrl}${uri}`;
                        return `URI="/api/anime/proxy-stream?url=${encodeURIComponent(abs)}&_nocache=${now}"`;
                      });
                    }
                    return line;
                  }

                  // Sub-playlist reference (.m3u8)
                  if (trimmed.includes('.m3u8')) {
                    const abs = trimmed.startsWith('http') ? trimmed : `${baseUrl}${trimmed}`;
                    return `/api/anime/proxy-stream?url=${encodeURIComponent(abs)}&_nocache=${now}`;
                  }

                  // Video or audio chunk segment (.ts, .ts.jpg, .aac, .m4s, etc.)
                  if (
                    trimmed.includes('.ts') ||
                    trimmed.includes('.jpg') ||
                    trimmed.includes('/seg_') ||
                    trimmed.includes('.aac') ||
                    trimmed.includes('.m4s') ||
                    trimmed.includes('.mp4')
                  ) {
                    const abs = trimmed.startsWith('http') ? trimmed : `${baseUrl}${trimmed}`;
                    return `/api/anime/proxy-stream?url=${encodeURIComponent(abs)}&_nocache=${now}`;
                  }

                  return line;
                })
                .join('\n');

              res.writeHead(200, {
                'Content-Type': 'application/vnd.apple.mpegurl',
                'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
                'Pragma': 'no-cache',
                'Expires': '0',
                'Access-Control-Allow-Origin': '*'
              });
              res.end(rewritten);
              return finish();
            }

            // CASE 2: Subtitle (.vtt)
            if (isSubtitle) {
              const subText = await upstreamRes.text();
              res.writeHead(200, {
                'Content-Type': 'text/vtt; charset=utf-8',
                'Cache-Control': 'public, max-age=86400',
                'Access-Control-Allow-Origin': '*'
              });
              res.end(subText);
              return finish();
            }

            // CASE 3: Video Chunks (.ts, .ts.jpg) or Direct MP4 -> Zero-Storage Stream Pipe
            const isMp4 = parsedUrl.pathname.endsWith('.mp4') || targetUrl.includes('.mp4');
            const responseHeaders = {
              'Content-Type': upstreamRes.headers.get('content-type') || (isMp4 ? 'video/mp4' : 'video/mp2t'),
              'Cache-Control': 'public, max-age=604800, immutable',
              'Access-Control-Allow-Origin': '*'
            };

            if (upstreamRes.headers.get('accept-ranges')) {
              responseHeaders['Accept-Ranges'] = upstreamRes.headers.get('accept-ranges');
            } else if (isMp4) {
              responseHeaders['Accept-Ranges'] = 'bytes';
            }
            if (upstreamRes.headers.get('content-range')) {
              responseHeaders['Content-Range'] = upstreamRes.headers.get('content-range');
            }
            if (upstreamRes.headers.get('content-length')) {
              responseHeaders['Content-Length'] = upstreamRes.headers.get('content-length');
            }

            res.writeHead(upstreamRes.status, responseHeaders);

              if (upstreamRes.body) {
                activeStream = Readable.fromWeb(upstreamRes.body);
                activeStream.on('error', () => {
                  // Client aborted or closed stream - gracefully handle
                  finish();
                });
                activeStream.pipe(res);
              } else {
                res.end();
                finish();
              }
            } catch (streamErr) {
              console.error('[StreamingController] Proxy streaming error:', streamErr.message);
              if (!res.headersSent) {
                res.status(502).send('Upstream streaming error');
              }
              finish();
            }
          })();
        }),
      () => req.destroyed || req.closed
    );
  } catch (error) {
    console.error('[StreamingController] Proxy error:', error.message);
    if (!res.headersSent) {
      res.status(500).send('Streaming proxy internal error');
    }
  }
};

module.exports = {
  getAnimeStreamSource,
  proxyStream
};
