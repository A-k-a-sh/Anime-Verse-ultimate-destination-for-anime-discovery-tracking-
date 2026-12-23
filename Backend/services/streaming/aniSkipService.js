/**
 * AniSkip API Client
 * Fetches community-verified OP (intro) and ED (outro) timestamps by MAL ID and episode number.
 * Fails gracefully (returns null intervals) so stream playback is never blocked.
 */
async function fetchSkipTimes(malId, episode) {
  const numMalId = parseInt(malId, 10);
  const numEp = parseInt(episode, 10);
  if (!numMalId || !numEp) {
    return { intro: null, outro: null };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4000);

  try {
    const url = `https://api.aniskip.com/v2/skip-times/${numMalId}/${numEp}?types[]=op&types[]=ed&episodeLength=0`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'AnimeVerse/1.0'
      }
    });
    clearTimeout(timeoutId);

    if (!res.ok) {
      return { intro: null, outro: null };
    }

    const data = await res.json();
    if (!data?.found || !Array.isArray(data.results)) {
      return { intro: null, outro: null };
    }

    let intro = null;
    let outro = null;

    for (const item of data.results) {
      const start = Number(item?.interval?.startTime);
      const end = Number(item?.interval?.endTime);
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;

      if (item.skipType === 'op' && !intro) {
        intro = { start: Math.floor(start), end: Math.floor(end) };
      } else if (item.skipType === 'ed' && !outro) {
        outro = { start: Math.floor(start), end: Math.floor(end) };
      }
    }

    return { intro, outro };
  } catch {
    clearTimeout(timeoutId);
    return { intro: null, outro: null };
  }
}

module.exports = {
  fetchSkipTimes
};
