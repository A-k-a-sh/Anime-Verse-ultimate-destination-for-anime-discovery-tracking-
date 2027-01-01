import { Link } from 'react-router-dom';

const RELATION_LABEL = {
  PREQUEL: 'Prequel',
  SEQUEL: 'Sequel',
  PARENT: 'Parent story',
  SIDE_STORY: 'Side story',
  SPIN_OFF: 'Spin-off',
  ALTERNATIVE: 'Alternative',
  SUMMARY: 'Summary',
  COMPILATION: 'Compilation',
};

const RelatedSeasonsSection = ({ relations = [], type = 'anime', loading = false }) => {
  const isManga = type === 'manga';

  if (loading) {
    return (
      <section className="pt-10 border-t border-white/[0.07]">
        <h2 className="text-xl font-display font-medium text-[#f4f4f5] mb-5">
          Seasons &amp; related
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="aspect-[2/3] rounded-xl bg-white/[0.04] animate-pulse" />
          ))}
        </div>
      </section>
    );
  }

  if (!Array.isArray(relations) || relations.length === 0) return null;

  const basePath = isManga ? '/manga' : '/anime';

  return (
    <section className="pt-10 border-t border-white/[0.07]">
      <div className="flex items-baseline justify-between mb-5">
        <h2 className="text-xl font-display font-medium text-[#f4f4f5]">
          Seasons &amp; related
        </h2>
        <span className="text-xs font-mono text-[#8c8c96] tabular-nums">
          {relations.length} {relations.length === 1 ? 'entry' : 'entries'}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-5">
        {relations.map((item) => {
          const label =
            RELATION_LABEL[item.relationType] ||
            item.relationType?.replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase()) ||
            'Related';
          const displayTitle = item.title || item.titleEnglish || item.titleRomaji || 'Unknown Title';

          return (
            <Link
              key={`${item.relationType}-${item.malId}`}
              to={`${basePath}/${item.malId}`}
              className="group flex flex-col"
            >
              <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#16161a]">
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={displayTitle}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#8c8c96] text-xs">
                    No image
                  </div>
                )}
                <span
                  className={`absolute top-2 left-2 px-2 py-0.5 rounded-md text-[11px] font-medium backdrop-blur-md ${
                    item.relationType === 'SEQUEL' || item.relationType === 'PREQUEL'
                      ? 'bg-[#0d0d0f]/85 text-[#f4f4f5]'
                      : 'bg-[#0d0d0f]/70 text-[#d4d4d9]'
                  }`}
                >
                  {label}
                </span>
              </div>

              <p
                className={`mt-2.5 text-sm font-medium text-[#f4f4f5] line-clamp-2 leading-snug transition-colors ${
                  isManga ? 'group-hover:text-purple-300' : 'group-hover:text-[#ff6b6b]'
                }`}
              >
                {displayTitle}
              </p>
              <div className="mt-1 flex items-center gap-2 text-xs text-[#8c8c96] tabular-nums">
                <span>{item.format?.replace(/_/g, ' ') || type}</span>
                {item.year && (
                  <>
                    <span className="text-white/20">·</span>
                    <span>{item.year}</span>
                  </>
                )}
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
};

export default RelatedSeasonsSection;
