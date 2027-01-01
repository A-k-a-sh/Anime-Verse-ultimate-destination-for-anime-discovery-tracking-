import { Link } from 'react-router-dom';

const CharacterCard = ({ character }) => {
  if (!character) return null;

  const charData = character.character || character;
  const malId = charData.mal_id || charData.malId || charData.id;
  const name = charData.name || 'Unknown';
  const imageUrl = charData.images?.jpg?.image_url || charData.imageUrl || '';
  const role = character.role || 'Supporting';

  const voiceActors = character.voice_actors || character.voiceActors || [];
  const mainVA =
    voiceActors.find((va) => va.language === 'Japanese' || va.languageV2 === 'Japanese') ||
    voiceActors[0];
  const vaName = mainVA?.person?.name || mainVA?.name;
  const vaImage = mainVA?.person?.images?.jpg?.image_url || mainVA?.imageUrl;

  return (
    <Link to={`/character/${malId}`} className="group flex flex-col h-full">
      <div className="relative aspect-[3/4] rounded-xl overflow-hidden bg-[#16161a]">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={name}
            loading="lazy"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-[#8c8c96] text-xs">
            No image
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#0d0d0f]/80 to-transparent" />
        <span
          className={`absolute bottom-2 left-2 px-2 py-0.5 rounded-md text-[11px] font-medium backdrop-blur-md ${
            role === 'Main' ? 'bg-[#0d0d0f]/85 text-[#f4f4f5]' : 'bg-[#0d0d0f]/65 text-[#b4b4bc]'
          }`}
        >
          {role}
        </span>
      </div>

      <h4 className="mt-2.5 font-medium text-[#f4f4f5] text-[13px] leading-snug line-clamp-1 group-hover:text-[#ff6b6b] transition-colors">
        {name}
      </h4>

      {mainVA && vaName && (
        <div className="flex items-center gap-2 mt-1.5">
          {vaImage ? (
            <img
              src={vaImage}
              alt={vaName}
              loading="lazy"
              className="w-5 h-5 rounded-full object-cover shrink-0 bg-white/[0.05]"
            />
          ) : (
            <div className="w-5 h-5 rounded-full bg-white/[0.06] shrink-0" />
          )}
          <p className="text-xs text-[#8c8c96] truncate">{vaName}</p>
        </div>
      )}
    </Link>
  );
};

export default CharacterCard;
