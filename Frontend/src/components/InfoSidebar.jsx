import { Link } from 'react-router-dom';

const InfoSidebar = ({ anime }) => {
  if (!anime) return null;

  const getName = (item) => {
    if (!item) return '';
    if (typeof item === 'string') return item;
    return item.name || '';
  };

  const InfoRow = ({ label, value }) => {
    if (!value) return null;
    return (
      <div className="py-2.5 border-b border-white/[0.10]">
        <dt className="text-[11px] font-medium uppercase tracking-wider text-gray-400 mb-0.5">{label}</dt>
        <dd className="text-sm text-white font-medium">{value}</dd>
      </div>
    );
  };

  const formatDate = (dateString) => {
    if (!dateString) return null;
    const date = new Date(dateString);
    return isNaN(date.getTime()) ? dateString : date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case 'currently airing':
      case 'airing':
        return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
      case 'finished airing':
      case 'completed':
        return 'bg-blue-500/15 text-blue-300 border-blue-500/30';
      case 'not yet aired':
      case 'upcoming':
        return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
      default:
        return 'bg-white/5 text-gray-300 border-white/10';
    }
  };

  const validStudios = (anime.studios || []).map(getName).filter(Boolean);
  const validProducers = (anime.producers || []).map(getName).filter(Boolean);
  const validLicensors = (anime.licensors || []).map(getName).filter(name => name && name !== 'None found');

  return (
    <div className="bg-[#141728]/60 backdrop-blur-xl border border-white/[0.11] shadow-[0_8px_32px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] rounded-2xl p-6 sticky top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto scrollbar-thin">
      <h3 className="text-lg font-display font-bold tracking-tight text-white mb-4 pb-3 border-b border-white/[0.10]">
        Information
      </h3>

      <dl className="space-y-0.5">
        <InfoRow label="Type" value={anime.type} />
        <InfoRow label="Episodes" value={anime.episodes || '?'} />

        {anime.status && (
          <div className="py-2.5 border-b border-white/[0.10]">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-gray-400 mb-1">Status</dt>
            <dd>
              <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getStatusColor(anime.status)}`}>
                {anime.status}
              </span>
            </dd>
          </div>
        )}

        <InfoRow
          label="Aired"
          value={
            anime.aired?.from
              ? `${formatDate(anime.aired.from)}${anime.aired.to ? ` to ${formatDate(anime.aired.to)}` : ' to ?'}`
              : null
          }
        />

        {anime.broadcast?.string && (
          <InfoRow label="Broadcast" value={anime.broadcast.string} />
        )}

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

        {validStudios.length > 0 && (
          <div className="py-2.5 border-b border-white/[0.10]">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-gray-400 mb-0.5">Studios</dt>
            <dd className="text-sm text-white font-medium">
              {validStudios.join(', ')}
            </dd>
          </div>
        )}

        {validProducers.length > 0 && (
          <div className="py-2.5 border-b border-white/[0.10]">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-gray-400 mb-0.5">Producers</dt>
            <dd className="text-sm text-white font-medium">
              {validProducers.slice(0, 3).join(', ')}
              {validProducers.length > 3 && ` +${validProducers.length - 3} more`}
            </dd>
          </div>
        )}

        {validLicensors.length > 0 && (
          <div className="py-2.5 border-b border-white/[0.10]">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-gray-400 mb-0.5">Licensors</dt>
            <dd className="text-sm text-white font-medium">
              {validLicensors.join(', ')}
            </dd>
          </div>
        )}

        <InfoRow label="Rating" value={anime.rating} />
      </dl>

      {/* Genres */}
      {anime.genres && anime.genres.length > 0 && (
        <div className="mt-4 pt-4 border-t border-white/[0.10]">
          <h4 className="text-[11px] font-medium uppercase tracking-wider text-gray-400 mb-2">Genres</h4>
          <div className="flex flex-wrap gap-1.5">
            {anime.genres.map((genre, index) => {
              const name = getName(genre);
              const genreId = typeof genre === 'object' && genre.mal_id ? genre.mal_id : name;
              if (!name) return null;
              return (
                <Link
                  key={`${name}-${index}`}
                  to={`/browse?genre=${encodeURIComponent(genreId)}`}
                  className="px-2.5 py-1 bg-primary/15 hover:bg-primary/25 text-primary text-xs font-medium rounded-full border border-primary/30 transition-colors"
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
        <div className="mt-4">
          <h4 className="text-[11px] font-medium uppercase tracking-wider text-gray-400 mb-2">Themes</h4>
          <div className="flex flex-wrap gap-1.5">
            {anime.themes.map((theme, index) => {
              const name = getName(theme);
              if (!name) return null;
              return (
                <span
                  key={`${name}-${index}`}
                  className="px-2.5 py-1 bg-secondary/15 text-secondary text-xs font-medium rounded-full border border-secondary/30"
                >
                  {name}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Demographics */}
      {anime.demographics && anime.demographics.length > 0 && (
        <div className="mt-4">
          <h4 className="text-[11px] font-medium uppercase tracking-wider text-gray-400 mb-2">Demographic</h4>
          <div className="flex flex-wrap gap-1.5">
            {anime.demographics.map((demo, index) => {
              const name = getName(demo);
              if (!name) return null;
              return (
                <span
                  key={`${name}-${index}`}
                  className="px-2.5 py-1 bg-purple-500/15 text-purple-300 text-xs font-medium rounded-full border border-purple-500/30"
                >
                  {name}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Score Stats */}
      <div className="mt-6 pt-4 border-t border-white/[0.10]">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-medium uppercase tracking-wider text-gray-400">Score</span>
          <span className="text-2xl font-display font-black text-yellow-400">
            ⭐ {anime.score ? anime.score.toFixed(2) : 'N/A'}
          </span>
        </div>
        {(anime.scored_by || anime.scoredBy) && (
          <p className="text-[11px] text-gray-400">{(anime.scored_by || anime.scoredBy).toLocaleString()} users</p>
        )}
        <div className="flex items-center gap-3 mt-3">
          {anime.rank && (
            <span className="px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/[0.10] text-xs font-semibold text-gray-200">
              Ranked #{anime.rank}
            </span>
          )}
          {anime.popularity && (
            <span className="px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/[0.10] text-xs font-semibold text-gray-200">
              Pop #{anime.popularity}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export default InfoSidebar;
