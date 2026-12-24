import { Link } from 'react-router-dom';

const RELATION_META = {
  PREQUEL: { label: 'Prequel', className: 'bg-blue-500/20 text-blue-300 border-blue-500/30' },
  SEQUEL: { label: 'Sequel', className: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  PARENT: { label: 'Parent Story', className: 'bg-purple-500/20 text-purple-300 border-purple-500/30' },
  SIDE_STORY: { label: 'Side Story', className: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  SPIN_OFF: { label: 'Spin-off', className: 'bg-pink-500/20 text-pink-300 border-pink-500/30' },
  ALTERNATIVE: { label: 'Alternative', className: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30' },
  SUMMARY: { label: 'Summary', className: 'bg-gray-500/20 text-gray-300 border-gray-500/30' },
  COMPILATION: { label: 'Compilation', className: 'bg-gray-500/20 text-gray-300 border-gray-500/30' },
};

const RelatedSeasonsSection = ({ relations = [], type = 'anime', loading = false }) => {
  if (loading) {
    return (
      <section className="bg-dark-200 rounded-lg p-6">
        <h2 className="text-2xl font-bold text-white mb-4">Seasons &amp; Related</h2>
        <div className="flex gap-4 overflow-hidden">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="w-36 shrink-0 aspect-[2/3] rounded-lg bg-dark-300 animate-pulse" />
          ))}
        </div>
      </section>
    );
  }

  if (!Array.isArray(relations) || relations.length === 0) return null;

  const basePath = type === 'manga' ? '/manga' : '/anime';

  return (
    <section className="bg-dark-200 rounded-lg p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-2xl font-bold text-white">Seasons &amp; Related</h2>
        <span className="text-xs text-gray-400 font-medium">
          {relations.length} {relations.length === 1 ? 'entry' : 'entries'}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {relations.map((item) => {
          const meta = RELATION_META[item.relationType] || {
            label: item.relationType?.replace(/_/g, ' ') || 'Related',
            className: 'bg-white/10 text-gray-300 border-white/20',
          };
          const displayTitle = item.title || item.titleEnglish || item.titleRomaji || 'Unknown Title';
          const showRomaji =
            item.titleRomaji &&
            item.titleRomaji.toLowerCase() !== displayTitle.toLowerCase();

          return (
            <Link
              key={`${item.relationType}-${item.malId}`}
              to={`${basePath}/${item.malId}`}
              className="group flex flex-col bg-dark-100/70 rounded-lg overflow-hidden border border-white/5 hover:border-primary/50 transition-all duration-200 hover:-translate-y-0.5"
            >
              <div className="relative aspect-[2/3] bg-dark-300 overflow-hidden">
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={displayTitle}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-500 text-xs">
                    No Image
                  </div>
                )}
                <span
                  className={`absolute top-2 left-2 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide border backdrop-blur-sm ${meta.className}`}
                >
                  {meta.label}
                </span>
              </div>

              <div className="p-2.5 flex-1 flex flex-col">
                <p className="text-xs font-semibold text-white line-clamp-2 group-hover:text-primary transition-colors">
                  {displayTitle}
                </p>
                {showRomaji && (
                  <p className="text-[10px] text-gray-400 italic truncate mt-0.5" title={item.titleRomaji}>
                    {item.titleRomaji}
                  </p>
                )}
                <div className="mt-auto pt-1.5 flex items-center justify-between text-[10px] text-gray-400">
                  <span>{item.format?.replace(/_/g, ' ') || type.toUpperCase()}</span>
                  <span>{item.year || ''}</span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
};

export default RelatedSeasonsSection;
