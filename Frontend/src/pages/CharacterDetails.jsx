import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { characterService } from '../services/characterService';
import ImageGallery from '../components/ImageGallery';
import AnimeCard from '../components/AnimeCard';
import Loader from '../components/Loader';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const CharacterDetails = () => {
  const { id } = useParams();
  const [character, setCharacter] = useState(null);

  // Dynamic Browser Tab Title
  const charName = character?.name || '';
  useDocumentTitle(charName || 'Character Profile');
  const [pictures, setPictures] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showFullBio, setShowFullBio] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const fetchCharacterData = async () => {
      try {
        setLoading(true);
        const charData = await characterService.getCharacterById(id);
        if (!isMounted) return;
        setCharacter(charData.data);

        const picsData = await characterService.getCharacterPictures(id);
        if (!isMounted) return;
        setPictures(picsData.data || []);
      } catch (error) {
        if (!isMounted) return;
        console.error('Error fetching character:', error);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchCharacterData();
    return () => {
      isMounted = false;
    };
  }, [id]);

  if (loading) return <Loader fullScreen />;
  if (!character) {
    return (
      <div className="relative min-h-screen flex items-center justify-center px-4 overflow-hidden">
        <div className="w-96 h-96 bg-primary/10 rounded-full blur-[140px] pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
        <div className="relative overflow-hidden text-center max-w-md w-full bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] p-8 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)]">
          <div className="absolute top-0 inset-x-10 h-[1px] bg-gradient-to-r from-transparent via-primary/35 to-transparent pointer-events-none" />
          <div className="text-6xl mb-4">😢</div>
          <h2 className="text-2xl font-display font-bold text-white mb-2">Character Not Found</h2>
          <p className="text-gray-400 text-sm mb-6">
            The character you&apos;re looking for doesn&apos;t exist or could not be loaded.
          </p>
          <Link
            to="/browse"
            className="inline-flex items-center px-5 py-2.5 rounded-xl bg-gradient-to-r from-primary to-secondary text-white font-semibold text-sm hover:shadow-glow-md transition-all hover:scale-105 active:scale-95"
          >
            Browse Anime →
          </Link>
        </div>
      </div>
    );
  }

  const bio = character.about || 'No biography available.';
  const shouldTruncate = bio.length > 500;

  const formatInlineLinks = (str) => {
    if (!str) return '';
    const linkRegex = /\[([^\]]+)\]\(([^)]+)\)/g;
    const parts = [];
    let lastIndex = 0;
    let match;

    while ((match = linkRegex.exec(str)) !== null) {
      if (match.index > lastIndex) {
        parts.push(str.substring(lastIndex, match.index));
      }

      const linkText = match[1];
      const linkUrl = match[2];
      const charMatch = linkUrl.match(/\/character\/(\d+)/);

      if (charMatch) {
        parts.push(
          <Link
            key={match.index}
            to={`/character/${charMatch[1]}`}
            className="text-primary hover:underline font-medium"
          >
            {linkText}
          </Link>
        );
      } else {
        parts.push(
          <span key={match.index} className="text-primary font-medium">
            {linkText}
          </span>
        );
      }

      lastIndex = linkRegex.lastIndex;
    }

    if (lastIndex < str.length) {
      parts.push(str.substring(lastIndex));
    }

    return parts;
  };

  const renderBioText = (text) => {
    if (!text) return 'No biography available.';
    const displayText = shouldTruncate && !showFullBio ? text.slice(0, 500) + '...' : text;
    const paragraphs = displayText.split(/\n+/).filter(Boolean);

    return (
      <div className="space-y-3">
        {paragraphs.map((p, pIdx) => {
          const labelMatch = p.match(/^(__|\*\*)(.+?)(__|\*\*)\s*(.*)$/);
          if (labelMatch) {
            const label = labelMatch[2];
            const rest = labelMatch[4];
            return (
              <div key={pIdx} className="text-sm">
                <span className="font-semibold text-white mr-2">{label}</span>
                <span className="text-gray-300">{formatInlineLinks(rest)}</span>
              </div>
            );
          }

          return (
            <p key={pIdx} className="text-gray-300 leading-relaxed text-sm">
              {formatInlineLinks(p)}
            </p>
          );
        })}
      </div>
    );
  };

  return (
    <div className="relative min-h-screen py-10 overflow-x-clip">
      {/* Ambient Hero Glow */}
      <div className="w-96 h-96 bg-primary/12 rounded-full blur-[140px] pointer-events-none absolute top-0 left-1/4 -z-10" />
      <div className="w-80 h-80 bg-secondary/10 rounded-full blur-[140px] pointer-events-none absolute top-24 right-1/4 -z-10" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column - Glass Portrait Card */}
          <div>
            <div className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-5 sticky top-24">
              <div className="p-1.5 rounded-2xl bg-white/5 border border-white/10 shadow-xl mb-5">
                <img
                  src={character.images?.jpg?.image_url || character?.imageUrl}
                  alt={character.name}
                  className="w-full rounded-xl object-cover"
                />
              </div>
              <h1 className="text-2xl sm:text-3xl font-display font-black tracking-tight text-white mb-1">
                {character.name}
              </h1>
              {character.name_kanji && (
                <p className="text-sm text-gray-400 mb-4">{character.name_kanji}</p>
              )}
              {character.nicknames && character.nicknames.length > 0 && (
                <div className="mb-4 pt-4 border-t border-white/10">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2.5">
                    Nicknames
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {character.nicknames.map((nickname, i) => (
                      <span
                        key={i}
                        className="inline-block bg-white/5 border border-white/10 px-2.5 py-1 rounded-full text-xs text-gray-200"
                      >
                        {nickname}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {character.favorites && (
                <div className="pt-4 border-t border-white/10">
                  <span className="inline-flex items-center gap-1.5 bg-primary/10 border border-primary/25 text-primary px-3 py-1.5 rounded-full text-xs font-semibold">
                    <span>❤️</span>
                    <span>{character.favorites.toLocaleString()} favorites</span>
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Right Column */}
          <div className="lg:col-span-2 space-y-6">
            {/* Biography */}
            <section className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6">
              <h2 className="text-xl sm:text-2xl font-display font-bold text-white mb-4 pb-3 border-b border-white/10">
                About
              </h2>
              {renderBioText(bio)}
              {shouldTruncate && (
                <button
                  onClick={() => setShowFullBio(!showFullBio)}
                  className="mt-4 text-primary hover:text-primary/80 font-semibold text-sm transition-colors"
                >
                  {showFullBio ? 'Show Less' : 'Read More'}
                </button>
              )}
            </section>

            {/* Voice Actors */}
            {character.voices && character.voices.length > 0 && (
              <section className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6">
                <h2 className="text-xl sm:text-2xl font-display font-bold text-white mb-4 pb-3 border-b border-white/10">
                  Voice Actors
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {character.voices.map((va, index) => (
                    <div
                      key={index}
                      className="flex items-center gap-3 bg-white/[0.04] border border-white/[0.11] hover:border-white/[0.15] p-3 rounded-xl transition-colors"
                    >
                      <img
                        src={va.person?.images?.jpg?.image_url || 'https://via.placeholder.com/64'}
                        alt={va.person?.name || 'Voice Actor'}
                        className="w-14 h-14 rounded-full object-cover ring-1 ring-white/10"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-white text-sm truncate">
                          {va.person?.name || 'Unknown'}
                        </p>
                        <p className="text-xs text-gray-400">{va.language}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Anime Appearances */}
            {character.anime && character.anime.length > 0 && (
              <section className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6">
                <h2 className="text-xl sm:text-2xl font-display font-bold text-white mb-4 pb-3 border-b border-white/10">
                  Anime Appearances
                </h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {character.anime.slice(0, 8).map((anime, index) => (
                    anime?.anime ? (
                      <AnimeCard key={anime.anime.mal_id ?? index} anime={anime.anime} />
                    ) : null
                  ))}
                </div>
              </section>
            )}

            {/* Pictures */}
            {pictures.length > 0 && (
              <section className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6">
                <h2 className="text-xl sm:text-2xl font-display font-bold text-white mb-4 pb-3 border-b border-white/10">
                  Pictures
                </h2>
                <ImageGallery images={pictures} />
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CharacterDetails;
