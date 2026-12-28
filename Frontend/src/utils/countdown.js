/**
 * Helpers for formatting AniList `nextAiringEpisode` countdowns.
 * `airingAt` is expected to be a Unix timestamp in seconds.
 */

export const isUpcomingAiring = (nextAiringEpisode) => {
  if (!nextAiringEpisode || !nextAiringEpisode.airingAt) return false;
  const airingAt = Number(nextAiringEpisode.airingAt);
  if (!Number.isFinite(airingAt)) return false;
  const nowSeconds = Math.floor(Date.now() / 1000);
  // Allow a brief grace window for "Airing now" display? Plan uses future check;
  // check strictly > nowSeconds for upcoming countdowns.
  return airingAt > nowSeconds;
};

export const formatCountdown = (airingAtSeconds) => {
  const airingAt = Number(airingAtSeconds);
  if (!Number.isFinite(airingAt)) return '';

  const diffSeconds = Math.floor(airingAt - Date.now() / 1000);
  if (diffSeconds <= 0) return 'Airing now';

  const days = Math.floor(diffSeconds / 86400);
  const hours = Math.floor((diffSeconds % 86400) / 3600);
  const minutes = Math.floor((diffSeconds % 3600) / 60);

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${Math.max(1, minutes)}m`;
};

export const formatCountdownDetailed = (airingAtSeconds) => {
  const airingAt = Number(airingAtSeconds);
  if (!Number.isFinite(airingAt)) return '';

  const diffSeconds = Math.floor(airingAt - Date.now() / 1000);
  if (diffSeconds <= 0) return 'Airing now';

  const days = Math.floor(diffSeconds / 86400);
  const hours = Math.floor((diffSeconds % 86400) / 3600);
  const minutes = Math.floor((diffSeconds % 3600) / 60);

  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0 || days > 0) parts.push(`${hours}h`);
  parts.push(`${minutes}m`);

  return parts.join(' ');
};
