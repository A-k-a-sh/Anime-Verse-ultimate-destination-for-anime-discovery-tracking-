import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';

const CARD_CLASS =
  'bg-[#141728]/60 backdrop-blur-xl border border-white/[0.12] rounded-2xl p-5 sm:p-6 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] flex flex-col';

const STATUS_COLORS = {
  watching: '#ff6b6b',
  completed: '#34d399',
  planToWatch: '#4ecdc4',
  dropped: '#94a3b8',
};

const GENRE_COLORS = [
  '#ff6b6b',
  '#4ecdc4',
  '#a855f7',
  '#fbbf24',
  '#34d399',
  '#60a5fa',
];

const GlassTooltip = ({ active, payload, label, labelPrefix = '', valueSuffix = '' }) => {
  if (!active || !payload || payload.length === 0) return null;

  const entry = payload[0];
  const displayLabel = label !== undefined ? `${labelPrefix}${label}` : entry.name;

  return (
    <div className="bg-[#141728]/95 backdrop-blur-xl border border-white/15 rounded-xl px-3.5 py-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.5)]">
      <p className="text-xs font-semibold text-gray-300 mb-0.5">{displayLabel}</p>
      <p className="text-sm font-display font-bold text-white flex items-center gap-2">
        <span
          className="inline-block w-2 h-2 rounded-full"
          style={{ backgroundColor: entry.payload?.color || entry.color || '#ff6b6b' }}
        />
        <span>
          {entry.value}
          {valueSuffix}
        </span>
      </p>
    </div>
  );
};

const EmptyState = ({ icon, message }) => (
  <div className="flex-1 min-h-[220px] flex flex-col items-center justify-center text-center px-4">
    <span className="text-3xl mb-2 opacity-60">{icon}</span>
    <p className="text-xs font-medium text-gray-400">{message}</p>
  </div>
);

const StatsCharts = ({ stats }) => {
  const statusData = [
    { name: 'Watching', value: Number(stats?.watching) || 0, color: STATUS_COLORS.watching },
    { name: 'Completed', value: Number(stats?.completed) || 0, color: STATUS_COLORS.completed },
    { name: 'Plan to Watch', value: Number(stats?.planToWatch) || 0, color: STATUS_COLORS.planToWatch },
    { name: 'Dropped', value: Number(stats?.dropped) || 0, color: STATUS_COLORS.dropped },
  ].filter((d) => d.value > 0);

  const totalTracked = statusData.reduce((sum, item) => sum + item.value, 0);

  const genreData = Array.isArray(stats?.genreDistribution)
    ? stats.genreDistribution
        .filter((g) => g && g.genre && Number(g.count) > 0)
        .slice(0, 6)
        .map((g, idx) => ({
          genre: g.genre.length > 14 ? `${g.genre.slice(0, 12)}…` : g.genre,
          fullGenre: g.genre,
          count: Number(g.count),
          color: GENRE_COLORS[idx % GENRE_COLORS.length],
        }))
    : [];

  const scoreMap = new Map();
  if (Array.isArray(stats?.scoreDistribution)) {
    stats.scoreDistribution.forEach((s) => {
      const scoreNum = Number(s?.score);
      if (scoreNum >= 1 && scoreNum <= 10) {
        scoreMap.set(scoreNum, Number(s.count) || 0);
      }
    });
  }

  const scoreData = Array.from({ length: 10 }, (_, idx) => {
    const score = idx + 1;
    return {
      score: String(score),
      count: scoreMap.get(score) || 0,
    };
  });

  const hasScores = scoreData.some((d) => d.count > 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-12">
      {/* 1. Status Breakdown Donut */}
      <div className={CARD_CLASS}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-display font-bold text-white tracking-tight">
            Status Breakdown
          </h3>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
            {totalTracked} total
          </span>
        </div>

        {statusData.length > 0 ? (
          <div className="flex-1 flex flex-col justify-between">
            <div className="relative h-[200px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={82}
                    paddingAngle={3}
                    stroke="rgba(12,14,24,0.8)"
                    strokeWidth={2}
                  >
                    {statusData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip content={<GlassTooltip valueSuffix=" titles" />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-2xl font-display font-black text-white leading-none">
                  {totalTracked}
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 mt-1">
                  Tracked
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-2 mt-3 pt-3 border-t border-white/[0.08]">
              {statusData.map((entry) => (
                <div key={entry.name} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-gray-300 truncate">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: entry.color }}
                    />
                    <span className="truncate">{entry.name}</span>
                  </span>
                  <span className="font-semibold text-white ml-2">{entry.value}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <EmptyState
            icon="📊"
            message="Add titles to your watchlist to see your status breakdown."
          />
        )}
      </div>

      {/* 2. Top Genres Horizontal Bar */}
      <div className={CARD_CLASS}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-display font-bold text-white tracking-tight">
            Top Genres
          </h3>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
            Top 6
          </span>
        </div>

        {genreData.length > 0 ? (
          <div className="h-[240px] w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={genreData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
              >
                <CartesianGrid
                  stroke="rgba(255,255,255,0.06)"
                  strokeDasharray="3 3"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fill: '#9ca3af', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="genre"
                  width={88}
                  tick={{ fill: '#d1d5db', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const item = payload[0].payload;
                    return (
                      <div className="bg-[#141728]/95 backdrop-blur-xl border border-white/15 rounded-xl px-3.5 py-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.5)]">
                        <p className="text-xs font-semibold text-gray-300 mb-0.5">
                          {item.fullGenre}
                        </p>
                        <p className="text-sm font-display font-bold text-white flex items-center gap-2">
                          <span
                            className="inline-block w-2 h-2 rounded-full"
                            style={{ backgroundColor: item.color }}
                          />
                          {item.count} {item.count === 1 ? 'title' : 'titles'}
                        </p>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="count" radius={[0, 6, 6, 0]} maxBarSize={22}>
                  {genreData.map((entry) => (
                    <Cell key={entry.fullGenre} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <EmptyState
            icon="🏷️"
            message="Genre stats will appear once tracked titles include genre metadata."
          />
        )}
      </div>

      {/* 3. Score Distribution Bar (1–10) */}
      <div className={CARD_CLASS}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-display font-bold text-white tracking-tight">
            Score Distribution
          </h3>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
            1–10 Scale
          </span>
        </div>

        {hasScores ? (
          <div className="h-[240px] w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={scoreData}
                margin={{ top: 4, right: 8, left: -18, bottom: 4 }}
              >
                <CartesianGrid
                  stroke="rgba(255,255,255,0.06)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="score"
                  tick={{ fill: '#d1d5db', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#9ca3af', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  content={<GlassTooltip labelPrefix="Score " valueSuffix=" rated" />}
                />
                <Bar
                  dataKey="count"
                  fill="#a855f7"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={24}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <EmptyState
            icon="⭐"
            message="Rate titles in your watchlist to see your score distribution."
          />
        )}
      </div>
    </div>
  );
};

export default StatsCharts;
