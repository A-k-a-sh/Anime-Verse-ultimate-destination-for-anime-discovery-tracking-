import {
  BoltIcon,
  RocketLaunchIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from '@heroicons/react/24/solid';

/**
 * Server and Audio Track Switcher Component
 * Supports:
 * - Native: AnimeVerse Native Player (Artplayer Ad-Free HLS)
 * - Server 1: MegaPlay (Primary HLS)
 * - Server 2: Zoko (Auto-Skip Intro)
 * - Server 3: AniXo (Clean ad-free AniList player)
 * - Server 4: MegaVid (MAL player with multi-language subtitles)
 * - (Temporarily disabled) AnimeEmbed (origin currently down)
 */
const ServerSwitcher = ({
  activeServer = 'native',
  onServerChange,
  track = 'sub',
  onTrackChange,
}) => {
  const servers = [
    {
      id: 'native',
      name: 'AnimeVerse Native',
      badge: 'AD-FREE ⚡',
      icon: SparklesIcon,
      activeClass:
        'bg-gradient-to-r from-purple-600 via-indigo-600 to-primary text-white shadow-lg shadow-purple-500/30 font-bold scale-[1.02]',
      iconClass: 'text-amber-300 animate-pulse',
      title: 'AnimeVerse Native: Ad-Free HLS Streaming',
    },
    {
      id: 'server1',
      name: 'Server 1 (MegaPlay)',
      icon: RocketLaunchIcon,
      activeClass:
        'bg-secondary text-dark-100 shadow-md shadow-secondary/25 font-bold scale-[1.02]',
      iconClass: 'text-dark-100',
      title: 'Server 1: MegaPlay',
    },
    {
      id: 'server2',
      name: 'Server 2 (Zoko)',
      icon: BoltIcon,
      activeClass:
        'bg-primary text-white shadow-md shadow-primary/25 font-bold scale-[1.02]',
      iconClass: 'text-yellow-300',
      title: 'Server 2: Zoko (Auto-Skip)',
    },
    {
      id: 'server3',
      name: 'Server 3 (AniXo)',
      icon: ShieldCheckIcon,
      activeClass:
        'bg-emerald-600 text-white shadow-md shadow-emerald-600/25 font-bold scale-[1.02]',
      iconClass: 'text-emerald-200',
      title: 'Server 3: AniXo (Clean AniList Player with Auto-Skip)',
    },
    {
      id: 'server4',
      name: 'Server 4 (MegaVid)',
      icon: RocketLaunchIcon,
      activeClass:
        'bg-violet-600 text-white shadow-md shadow-violet-600/25 font-bold scale-[1.02]',
      iconClass: 'text-violet-200',
      title: 'Server 4: MegaVid (MAL Player with Auto Subtitles)',
    },
    /* Temporarily disabled: animeembed.com origin is currently unreachable
    {
      id: 'animeembed',
      name: 'AnimeEmbed',
      icon: ShieldCheckIcon,
      activeClass:
        'bg-emerald-600 text-white shadow-md shadow-emerald-600/25 font-bold scale-[1.02]',
      iconClass: 'text-emerald-200',
      title: 'AnimeEmbed (Temporarily Unavailable)',
    },
    */
  ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 py-3 px-4 bg-dark-200/80 rounded-2xl border border-white/10 backdrop-blur-xl">
      {/* Server Selection Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs uppercase tracking-wider text-gray-400 font-semibold mr-1">
          Server:
        </span>
        {servers.map((srv) => {
          const Icon = srv.icon;
          const isActive = activeServer === srv.id;
          return (
            <button
              key={srv.id}
              onClick={() => onServerChange(srv.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200 ${
                isActive
                  ? srv.activeClass
                  : 'bg-dark-100 text-gray-300 hover:text-white hover:bg-dark-300 border border-white/10'
              }`}
              title={srv.title}
            >
              <Icon
                className={`w-3.5 h-3.5 ${
                  isActive ? srv.iconClass : 'text-gray-400'
                }`}
              />
              <span>{srv.name}</span>
              {srv.badge && (
                <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                  isActive ? 'bg-black/30 text-yellow-300' : 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                }`}>
                  {srv.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Audio Track Selector */}
      <div className="flex items-center gap-1.5 bg-dark-100 p-1 rounded-lg border border-white/5">
        <span className="text-xs text-gray-400 px-2 font-medium">Track:</span>
        <button
          onClick={() => onTrackChange('sub')}
          className={`px-2.5 py-1 rounded text-xs font-semibold transition-all ${
            track === 'sub'
              ? 'bg-white/20 text-white'
              : 'text-gray-400 hover:text-gray-200'
          }`}
        >
          SUB
        </button>
        <button
          onClick={() => onTrackChange('dub')}
          className={`px-2.5 py-1 rounded text-xs font-semibold transition-all ${
            track === 'dub'
              ? 'bg-white/20 text-white'
              : 'text-gray-400 hover:text-gray-200'
          }`}
        >
          DUB
        </button>
        {activeServer === 'server2' && (
          <button
            onClick={() => onTrackChange('hsub')}
            className={`px-2.5 py-1 rounded text-xs font-semibold transition-all ${
              track === 'hsub'
                ? 'bg-white/20 text-white'
                : 'text-gray-400 hover:text-gray-200'
            }`}
            title="Hard Subtitled (Zoko)"
          >
            HSUB
          </button>
        )}
      </div>
    </div>
  );
};

export default ServerSwitcher;
