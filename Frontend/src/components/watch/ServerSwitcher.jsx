import {
  BoltIcon,
  RocketLaunchIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline';

const ServerSwitcher = ({
  activeServer = 'native',
  onServerChange,
  track = 'sub',
  onTrackChange,
}) => {
  const servers = [
    {
      id: 'native',
      name: 'Native',
      badge: 'Ad-free',
      icon: SparklesIcon,
      title: 'AnimeVerse Native: Ad-Free HLS Streaming',
    },
    {
      id: 'server1',
      name: 'MegaPlay',
      icon: RocketLaunchIcon,
      title: 'Server 1: MegaPlay',
    },
    {
      id: 'server2',
      name: 'Zoko',
      icon: BoltIcon,
      title: 'Server 2: Zoko (Auto-Skip)',
    },
    {
      id: 'server3',
      name: 'AniXo',
      icon: ShieldCheckIcon,
      title: 'Server 3: AniXo (Clean AniList Player)',
    },
    {
      id: 'server4',
      name: 'MegaVid',
      icon: RocketLaunchIcon,
      title: 'Server 4: MegaVid (Auto Subtitles)',
    },
  ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-2.5 border-b border-white/[0.07]">
      {/* Server Selection */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-[#8c8c96] mr-1.5">Server</span>
        {servers.map((srv) => {
          const Icon = srv.icon;
          const isActive = activeServer === srv.id;
          return (
            <button
              key={srv.id}
              type="button"
              onClick={() => onServerChange(srv.id)}
              title={srv.title}
              className={`h-8 inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium transition-colors duration-150 ${
                isActive
                  ? 'bg-[#f4f4f5] text-[#0d0d0f]'
                  : 'bg-[#19191d] text-[#b4b4bc] hover:text-[#f4f4f5] hover:bg-[#222228]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{srv.name}</span>
              {srv.badge && (
                <span
                  className={`text-[10px] font-medium ${
                    isActive ? 'text-[#0d0d0f]/70' : 'text-[#8c8c96]'
                  }`}
                >
                  {srv.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Audio Track Selector */}
      <div className="inline-flex items-center gap-0.5 bg-[#19191d] p-0.5 rounded-lg">
        <button
          type="button"
          onClick={() => onTrackChange('sub')}
          className={`h-7 px-3 rounded-md text-xs font-medium transition-colors ${
            track === 'sub'
              ? 'bg-[#2a2a32] text-[#f4f4f5]'
              : 'text-[#8c8c96] hover:text-[#f4f4f5]'
          }`}
        >
          Sub
        </button>
        <button
          type="button"
          onClick={() => onTrackChange('dub')}
          className={`h-7 px-3 rounded-md text-xs font-medium transition-colors ${
            track === 'dub'
              ? 'bg-[#2a2a32] text-[#f4f4f5]'
              : 'text-[#8c8c96] hover:text-[#f4f4f5]'
          }`}
        >
          Dub
        </button>
        {activeServer === 'server2' && (
          <button
            type="button"
            onClick={() => onTrackChange('hsub')}
            title="Hard Subtitled (Zoko)"
            className={`h-7 px-3 rounded-md text-xs font-medium transition-colors ${
              track === 'hsub'
                ? 'bg-[#2a2a32] text-[#f4f4f5]'
                : 'text-[#8c8c96] hover:text-[#f4f4f5]'
            }`}
          >
            HSub
          </button>
        )}
      </div>
    </div>
  );
};

export default ServerSwitcher;
