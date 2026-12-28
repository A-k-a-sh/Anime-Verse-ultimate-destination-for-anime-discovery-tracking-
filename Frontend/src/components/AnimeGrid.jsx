import AnimeCard from './AnimeCard';

const AnimeGrid = ({ anime, loading = false, columns = 5, type = 'anime' }) => {
  const gridClass = {
    4: 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4',
    5: 'grid-cols-2 md:grid-cols-3 lg:grid-cols-5',
    6: 'grid-cols-2 md:grid-cols-4 lg:grid-cols-6',
  }[columns] || 'grid-cols-2 md:grid-cols-3 lg:grid-cols-5';

  if (loading) {
    return (
      <div className={`grid ${gridClass} gap-4 sm:gap-5`}>
        {[...Array(10)].map((_, i) => (
          <div
            key={i}
            className="bg-white/[0.03] border border-white/[0.08] rounded-xl overflow-hidden"
          >
            <div className="skeleton aspect-[2/3] w-full" />
            <div className="p-3 space-y-2">
              <div className="skeleton h-3.5 w-4/5 rounded" />
              <div className="skeleton h-3 w-1/2 rounded" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!anime || anime.length === 0) {
    return (
      <div className="bg-[#0B0C15]/80 backdrop-blur-xl border border-white/[0.08] rounded-2xl shadow-xl text-center py-16 px-6">
        <div className="text-5xl mb-4">🔍</div>
        <h3 className="text-xl font-display font-bold text-white mb-2">
          {type === 'manga' ? 'No Manga Found' : 'No Anime Found'}
        </h3>
        <p className="text-sm text-gray-400">Try adjusting your filters or search query</p>
      </div>
    );
  }

  return (
    <div className={`grid ${gridClass} gap-4 sm:gap-5`}>
      {anime.map((item, index) => (
        <AnimeCard
          key={item.malId || item.mal_id || `item-${index}`}
          anime={item}
          type={type}
          index={index}
        />
      ))}
    </div>
  );
};

export default AnimeGrid;
