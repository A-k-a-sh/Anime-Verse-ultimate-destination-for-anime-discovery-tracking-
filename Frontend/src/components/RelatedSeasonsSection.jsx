import { Link } from 'react-router-dom';

const RELATION_META = {
  PREQUEL: { label: 'Prequel', className: 'bg-blue-600/90 text-white border-blue-400/40' },
  SEQUEL: { label: 'Sequel', className: 'bg-emerald-600/90 text-white border-emerald-400/40' },
  PARENT: { label: 'Parent Story', className: 'bg-purple-600/90 text-white border-purple-400/40' },
  SIDE_STORY: { label: 'Side Story', className: 'bg-amber-600/90 text-white border-amber-400/40' },
  SPIN_OFF: { label: 'Spin-off', className: 'bg-pink-600/90 text-white border-pink-400/40' },
  ALTERNATIVE: { label: 'Alternative', className: 'bg-cyan-600/90 text-white border-cyan-400/40' },
  SUMMARY: { label: 'Summary', className: 'bg-black/80 text-white border-white/15' },
  COMPILATION: { label: 'Compilation', className: 'bg-black/80 text-white border-white/15' },
};

const RelatedSeasonsSection = ({ relations = [], type = 'anime', loading = false }) => {
  const isManga = type === 'manga';

  if (loading) {
    return (
      <section className="bg-[#141728]/60 backdrop-blur-xl border border-white/[0.11] rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] p-6">
        <h2 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-white mb-4">
          Seasons &amp; Related
        </h2>
        <div className="flex gap-4 overflow-hidden">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="w-36 shrink-0 aspect-[2/3] rounded-xl skeleton border border-white/5" />
          ))}
        </div>
      </section>
    );
  }

  if (!Array.isArray(relations) || relations.length === 0) return null;

  const basePath = isManga ? '/manga' : '/anime';

  return (
    <section className="bg-[#141728]/60 backdrop-blur-xl border border-white/[0.11] rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] p-6">
      <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/[0.10]">
        <h2 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-white">
          Seasons &amp; Related
        </h2>
        <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.10] text-gray-300 font-semibold">
          {relations.length} {relations.length === 1 ? 'entry' : 'entries'}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {relations.map((item) => {
          const meta = RELATION_META[item.relationType] || {
            label: item.relationType?.replace(/_/g, ' ') || 'Related',
            className: 'bg-black/80 text-white border-white/15',
          };
          const displayTitle = item.title || item.titleEnglish || item.titleRomaji || 'Unknown Title';
          const showRomaji =
            item.titleRomaji &&
            item.titleRomaji.toLowerCase() !== displayTitle.toLowerCase();

          return (
            <Link
              key={`${item.relationType}-${item.malId}`}
              to={`${basePath}/${item.malId}`}
              className={`group flex flex-col bg-[#121524]/60 rounded-xl overflow-hidden border border-white/[0.10] transition-all duration-200 hover:-translate-y-1 hover:shadow-xl ${
                isManga
                  ? 'hover:border-purple-500/50 hover:shadow-purple-500/10'
                  : 'hover:border-primary/50 hover:shadow-primary/10'
              }`}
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
                  className={`absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide border shadow-lg backdrop-blur-sm ${meta.className}`}
                >
                  {meta.label}
                </span>
              </div>

              <div className="p-2.5 flex-1 flex flex-col">
                <p className={`text-xs font-semibold text-white line-clamp-2 transition-colors ${
                  isManga ? 'group-hover:text-purple-400' : 'group-hover:text-primary'
                }`}>
                  {displayTitle}
                </p>
                {showRomaji && (
                  <p className="text-[10px] text-gray-400 italic truncate mt-0.5" title={item.titleRomaji}>
                    {item.titleRomaji}
                  </p>
                )}
                <div className="mt-auto pt-1.5 flex items-center justify-between text-[11px] text-gray-400">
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
