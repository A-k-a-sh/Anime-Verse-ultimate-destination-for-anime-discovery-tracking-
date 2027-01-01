import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';

const STATUS_META = [
  { key: 'watching', label: 'Watching', color: '#ff6b6b' },
  { key: 'completed', label: 'Completed', color: '#4cc38a' },
  { key: 'planToWatch', label: 'Plan to watch', color: '#71717a' },
  { key: 'dropped', label: 'Dropped', color: '#3f3f46' },
];

const ChartTooltip = ({ active, payload, label, labelPrefix = '', valueSuffix = '' }) => {
  if (!active || !payload || payload.length === 0) return null;
  const entry = payload[0];

  return (
    <div className="bg-[#19191d] border border-white/[0.10] rounded-lg px-3 py-2 shadow-xl">
      <p className="text-[11px] text-[#8c8c96] mb-0.5">
        {label !== undefined ? `${labelPrefix}${label}` : entry.name}
      </p>
      <p className="text-sm font-mono font-medium text-[#f4f4f5] tabular-nums">
        {entry.value}
        {valueSuffix}
      </p>
    </div>
  );
};

const StatsCharts = ({ stats }) => {
  const statusItems = STATUS_META.map((meta) => ({
    ...meta,
    value: Number(stats?.[meta.key]) || 0,
  }));

  const totalTracked = statusItems.reduce((sum, item) => sum + item.value, 0);

  const genreData = Array.isArray(stats?.genreDistribution)
    ? stats.genreDistribution
        .filter((g) => g && g.genre && Number(g.count) > 0)
        .slice(0, 6)
        .map((g) => ({
          genre: g.genre,
          count: Number(g.count),
        }))
    : [];

  const maxGenreCount = genreData.length > 0 ? Math.max(...genreData.map((g) => g.count)) : 0;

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

  const maxScoreCount = Math.max(...scoreData.map((d) => d.count), 0);
  const hasScores = maxScoreCount > 0;

  return (
    <div className="space-y-10">
      {/* Status Share — Single quiet stacked bar */}
      {totalTracked > 0 && (
        <section>
          <div className="flex items-baseline justify-between mb-3">
            <h3 className="text-sm font-medium text-[#f4f4f5]">Library status</h3>
            <span className="text-xs font-mono text-[#8c8c96] tabular-nums">
              {totalTracked} total
            </span>
          </div>
          <div className="h-2 w-full rounded-full overflow-hidden bg-[#19191d] flex gap-0.5">
            {statusItems
              .filter((item) => item.value > 0)
              .map((item) => (
                <div
                  key={item.key}
                  style={{
                    width: `${(item.value / totalTracked) * 100}%`,
                    backgroundColor: item.color,
                  }}
                  title={`${item.label}: ${item.value}`}
                  className="h-full transition-[width] duration-300"
                />
              ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 mt-3">
            {statusItems
              .filter((item) => item.value > 0)
              .map((item) => (
                <div key={item.key} className="inline-flex items-center gap-2 text-xs">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-[#b4b4bc]">{item.label}</span>
                  <span className="font-mono text-[#f4f4f5] tabular-nums">{item.value}</span>
                </div>
              ))}
          </div>
        </section>
      )}

      {/* Asymmetric Data Row: Main Score Chart (2/3) + Ranked Genre List (1/3) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Main Chart: Score Distribution */}
        <section className="lg:col-span-7 xl:col-span-8">
          <div className="flex items-baseline justify-between mb-4">
            <h3 className="text-sm font-medium text-[#f4f4f5]">Score distribution</h3>
            <span className="text-xs font-mono text-[#8c8c96]">1–10 scale</span>
          </div>

          {hasScores ? (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={scoreData}
                  margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
                >
                  <CartesianGrid
                    stroke="rgba(255,255,255,0.06)"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="score"
                    tick={{ fill: '#8c8c96', fontSize: 12 }}
                    axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#8c8c96', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                    content={<ChartTooltip labelPrefix="Score " valueSuffix=" rated" />}
                  />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={32}>
                    {scoreData.map((entry) => (
                      <Cell
                        key={entry.score}
                        fill={entry.count === maxScoreCount && entry.count > 0 ? '#ff6b6b' : '#32323a'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[200px] flex items-center justify-center rounded-xl bg-[#141417] text-xs text-[#8c8c96]">
              Rate titles in your watchlist to see your score distribution.
            </div>
          )}
        </section>

        {/* Secondary Block: Ranked Genre List with Thin Bars */}
        <section className="lg:col-span-5 xl:col-span-4">
          <div className="flex items-baseline justify-between mb-4">
            <h3 className="text-sm font-medium text-[#f4f4f5]">Top genres</h3>
            <span className="text-xs font-mono text-[#8c8c96]">Top 6</span>
          </div>

          {genreData.length > 0 ? (
            <div className="space-y-3.5">
              {genreData.map((item, idx) => {
                const widthPct = maxGenreCount > 0 ? (item.count / maxGenreCount) * 100 : 0;
                return (
                  <div key={item.genre}>
                    <div className="flex items-baseline justify-between text-xs mb-1.5">
                      <span className="text-[#d4d4d9] font-medium truncate pr-2">
                        {item.genre}
                      </span>
                      <span className="font-mono text-[#8c8c96] tabular-nums shrink-0">
                        {item.count}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#19191d] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-[width] duration-300"
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: idx === 0 ? '#ff6b6b' : '#52525b',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="h-[200px] flex items-center justify-center rounded-xl bg-[#141417] text-xs text-[#8c8c96] text-center px-6">
              Genre counts appear once tracked titles include genre data.
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default StatsCharts;
