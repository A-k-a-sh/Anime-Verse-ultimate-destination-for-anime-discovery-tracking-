import { Link } from 'react-router-dom';
import { StarIcon } from '@heroicons/react/24/solid';

const InfoRow = ({ label, value, mono = false }) => {
  if (!value) return null;
  return (
    <div className="py-2.5 flex items-baseline justify-between gap-4 border-b border-white/[0.06] last:border-b-0">
      <dt className="text-xs text-[#8c8c96] shrink-0">{label}</dt>
      <dd
        className={`text-[13px] text-[#f4f4f5] font-medium text-right ${
          mono ? 'font-mono tabular-nums' : ''
        }`}
      >
        {value}
      </dd>
    </div>
  );
};

const InfoSidebar = ({ anime }) => {
  if (!anime) return null;

  const getName = (item) => {
    if (!item) return '';
    if (typeof item === 'string') return item;
    return item.name || '';
  };

  const formatDate = (dateString) => {
    if (!dateString) return null;
    const date = new Date(dateString);
    return isNaN(date.getTime())
      ? dateString
      : date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  const isAiring = ['currently airing', 'airing'].includes(anime.status?.toLowerCase());
  const validStudios = (anime.studios || []).map(getName).filter(Boolean);
  const validProducers = (anime.producers || []).map(getName).filter(Boolean);
  const validLicensors = (anime.licensors || [])
    .map(getName)
    .filter((name) => name && name !== 'None found');

  // AniList returns member count under `popularity`, whereas MAL returns rank.
  // Treat values > 10,000 (or matching scoredBy scale) as member count, never prefix with "#".
  const popValue = Number(anime.popularity);
  const isPopMemberCount = Number.isFinite(popValue) && popValue > 10000;
  const popLabel = isPopMemberCount ? 'Members' : 'Popularity';
  const popDisplay = isPopMemberCount ? popValue.toLocaleString() : `#${popValue}`;

  // Avoid showing media format (e.g. "TV", "Movie", "OVA") under content Rating
  const FORMAT_TOKENS = new Set(['tv', 'tv_short', 'tv short', 'movie', 'ova', 'ona', 'special', 'music']);
  const normalizedRating = String(anime.rating || '').trim().toLowerCase();
  const normalizedType = String(anime.type || '').trim().toLowerCase();
  const showRating =
    Boolean(normalizedRating) &&
    normalizedRating !== normalizedType &&
    !FORMAT_TOKENS.has(normalizedRating);

  return (
    <div className="space-y-6">
      {/* Score & Standing — open typographic figures, no nested boxes */}
      <div className="pb-5 border-b border-white/[0.07]">
        <p className="text-xs text-[#8c8c96] mb-1.5">Score</p>
        <div className="flex items-baseline justify-between gap-3">
          <div className="inline-flex items-center gap-2 tabular-nums">
            <StarIcon className="w-5 h-5 text-[#ff6b6b]" />
            <span className="text-3xl leading-none font-display font-medium text-[#f4f4f5]">
              {anime.score ? anime.score.toFixed(2) : '—'}
            </span>
          </div>
          {(anime.scored_by || anime.scoredBy) && (
            <span className="text-xs text-[#8c8c96] tabular-nums">
              {(anime.scored_by || anime.scoredBy).toLocaleString()} users
            </span>
          )}
        </div>

        {(anime.rank || anime.popularity) && (
          <div className="flex items-baseline gap-8 mt-4 pt-3 border-t border-white/[0.06]">
            {anime.rank && (
              <div>
                <p className="text-[11px] text-[#8c8c96]">Ranked</p>
                <p className="text-sm font-mono font-medium text-[#f4f4f5] tabular-nums mt-0.5">
                  #{anime.rank}
                </p>
              </div>
            )}
            {anime.popularity && (
              <div>
                <p className="text-[11px] text-[#8c8c96]">{popLabel}</p>
                <p className="text-sm font-mono font-medium text-[#f4f4f5] tabular-nums mt-0.5">
                  {popDisplay}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Metadata Ledger */}
      <div>
        <h3 className="text-sm font-medium text-[#f4f4f5] mb-1.5">Information</h3>
        <dl>
          <InfoRow label="Type" value={anime.type} />
          <InfoRow label="Episodes" value={anime.episodes || '?'} mono />

          {anime.status && (
            <div className="py-2.5 flex items-center justify-between gap-4 border-b border-white/[0.06]">
              <dt className="text-xs text-[#8c8c96] shrink-0">Status</dt>
              <dd className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#f4f4f5]">
                {isAiring && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4cc38a]" aria-hidden="true" />
                )}
                <span>{anime.status}</span>
              </dd>
            </div>
          )}

          <InfoRow
            label="Aired"
            value={
              anime.aired?.from
                ? `${formatDate(anime.aired.from)}${anime.aired.to ? ` – ${formatDate(anime.aired.to)}` : ''}`
                : null
            }
          />

          {anime.broadcast?.string && <InfoRow label="Broadcast" value={anime.broadcast.string} />}

          <InfoRow
            label="Season"
            value={
              anime.season && anime.year
                ? `${anime.season.charAt(0).toUpperCase() + anime.season.slice(1)} ${anime.year}`
                : null
            }
          />

          <InfoRow label="Duration" value={anime.duration} />
          <InfoRow label="Source" value={anime.source} />
          <InfoRow label="Studios" value={validStudios.length > 0 ? validStudios.join(', ') : null} />
          <InfoRow
            label="Producers"
            value={
              validProducers.length > 0
                ? `${validProducers.slice(0, 3).join(', ')}${validProducers.length > 3 ? ` +${validProducers.length - 3}` : ''}`
                : null
            }
          />
          <InfoRow
            label="Licensors"
            value={validLicensors.length > 0 ? validLicensors.join(', ') : null}
          />
          {showRating && <InfoRow label="Rating" value={anime.rating} />}
        </dl>
      </div>

      {/* Genres */}
      {anime.genres && anime.genres.length > 0 && (
        <div className="pt-4 border-t border-white/[0.07]">
          <h4 className="text-xs text-[#8c8c96] mb-2">Genres</h4>
          <div className="flex flex-wrap gap-x-2 gap-y-1.5">
            {anime.genres.map((genre, index) => {
              const name = getName(genre);
              const genreId = typeof genre === 'object' && genre.mal_id ? genre.mal_id : name;
              if (!name) return null;
              return (
                <Link
                  key={`${name}-${index}`}
                  to={`/browse?genre=${encodeURIComponent(genreId)}`}
                  className="text-[13px] text-[#f4f4f5] hover:text-[#ff6b6b] transition-colors after:content-['·'] after:ml-2 after:text-white/20 last:after:content-none"
                >
                  {name}
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* Themes */}
      {anime.themes && anime.themes.length > 0 && (
        <div>
          <h4 className="text-xs text-[#8c8c96] mb-1.5">Themes</h4>
          <p className="text-[13px] text-[#b4b4bc] leading-relaxed">
            {anime.themes.map(getName).filter(Boolean).join(' · ')}
          </p>
        </div>
      )}

      {/* Demographics */}
      {anime.demographics && anime.demographics.length > 0 && (
        <div>
          <h4 className="text-xs text-[#8c8c96] mb-1.5">Demographic</h4>
          <p className="text-[13px] text-[#b4b4bc]">
            {anime.demographics.map(getName).filter(Boolean).join(' · ')}
          </p>
        </div>
      )}
    </div>
  );
};

export default InfoSidebar;
