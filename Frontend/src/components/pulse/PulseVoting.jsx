import { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import pulseService from '../../services/pulseService';
import { ChevronUpIcon, ChevronDownIcon } from '@heroicons/react/24/solid';

const PulseVoting = ({
  pulseId,
  initialScore = 0,
  initialUserVote = null,
  direction = 'vertical',
  size = 'md',
  onChange,
}) => {
  const { isAuthenticated } = useAuth();
  const [score, setScore] = useState(initialScore);
  const [userVote, setUserVote] = useState(initialUserVote);
  const [isVoting, setIsVoting] = useState(false);

  useEffect(() => {
    setScore(initialScore);
  }, [initialScore]);

  useEffect(() => {
    setUserVote(initialUserVote);
  }, [initialUserVote]);

  const handleVote = async (dir) => {
    if (!isAuthenticated) {
      alert('Please log in to vote on pulses.');
      return;
    }

    if (!pulseId || isVoting) return;

    const prevScore = score;
    const prevVote = userVote;

    let nextScore = prevScore;
    let nextVote = prevVote;

    if (dir === 'up') {
      if (prevVote === 'up') {
        nextVote = null;
        nextScore = prevScore - 1;
      } else if (prevVote === 'down') {
        nextVote = 'up';
        nextScore = prevScore + 2;
      } else {
        nextVote = 'up';
        nextScore = prevScore + 1;
      }
    } else if (dir === 'down') {
      if (prevVote === 'down') {
        nextVote = null;
        nextScore = prevScore + 1;
      } else if (prevVote === 'up') {
        nextVote = 'down';
        nextScore = prevScore - 2;
      } else {
        nextVote = 'down';
        nextScore = prevScore - 1;
      }
    }

    setScore(nextScore);
    setUserVote(nextVote);
    onChange?.({ pulseScore: nextScore, userVote: nextVote });

    try {
      setIsVoting(true);
      const res = await pulseService.votePulse(pulseId, dir);
      if (res?.success) {
        setScore(res.pulseScore);
        setUserVote(res.userVote);
        onChange?.({ pulseScore: res.pulseScore, userVote: res.userVote });
      }
    } catch (err) {
      console.error('Pulse voting failed:', err);
      setScore(prevScore);
      setUserVote(prevVote);
      onChange?.({ pulseScore: prevScore, userVote: prevVote });
    } finally {
      setIsVoting(false);
    }
  };

  const isVertical = direction === 'vertical';

  const sizeMap = {
    sm: { btn: 'p-1', icon: 'w-3.5 h-3.5', text: 'text-xs px-1', gap: 'gap-0.5' },
    md: { btn: 'p-1', icon: 'w-4 h-4', text: 'text-xs px-1.5', gap: 'gap-1' },
    lg: { btn: 'p-1.5', icon: 'w-4 h-4', text: 'text-sm px-2', gap: 'gap-1.5' },
  };
  const sz = sizeMap[size] || sizeMap.md;

  const scoreColor =
    score > 0
      ? 'text-[#6ee7b7]'
      : score < 0
      ? 'text-[#ff6b6b]'
      : 'text-[#8c8c96]';

  const formattedScore = score > 0 ? `+${score}` : `${score}`;

  return (
    <div
      className={`inline-flex items-center rounded-lg bg-[#141417] border border-white/[0.08] p-0.5 ${
        isVertical ? 'flex-col' : 'flex-row'
      } ${sz.gap}`}
    >
      <button
        type="button"
        onClick={() => handleVote('up')}
        disabled={isVoting}
        title="Upvote"
        aria-label="Upvote"
        className={`rounded-md transition-colors cursor-pointer ${sz.btn} ${
          userVote === 'up'
            ? 'bg-[#6ee7b7]/15 text-[#6ee7b7]'
            : 'text-[#8c8c96] hover:text-[#f4f4f5] hover:bg-white/5'
        }`}
      >
        <ChevronUpIcon className={sz.icon} />
      </button>

      <span className={`font-mono font-medium tabular-nums select-none ${sz.text} ${scoreColor}`}>
        {formattedScore}
      </span>

      <button
        type="button"
        onClick={() => handleVote('down')}
        disabled={isVoting}
        title="Downvote"
        aria-label="Downvote"
        className={`rounded-md transition-colors cursor-pointer ${sz.btn} ${
          userVote === 'down'
            ? 'bg-[#ff6b6b]/15 text-[#ff6b6b]'
            : 'text-[#8c8c96] hover:text-[#f4f4f5] hover:bg-white/5'
        }`}
      >
        <ChevronDownIcon className={sz.icon} />
      </button>
    </div>
  );
};

export default PulseVoting;
