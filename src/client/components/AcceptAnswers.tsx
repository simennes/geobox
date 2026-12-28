import { Check } from 'lucide-react';
import type { Appeal, Player } from '../../shared/types';
import { socket } from '../game';
import { translateUiText } from '../i18n';
import { PlayerAvatar } from './ui';

/** Lets the host overrule an answer that was judged wrong. */
export function AcceptAnswers({ appeals, players }: { appeals: Appeal[]; players: Player[] }) {
  if (!appeals.length) return null;
  return (
    <div className="flex max-h-24 flex-wrap items-center gap-2 overflow-y-auto">
      <span className="text-xs font-bold uppercase tracking-widest text-white/50">{translateUiText('Count as right?')}</span>
      {appeals.map(({ playerId, text }) => {
        const player = players.find((p) => p.id === playerId);
        if (!player) return null;
        return (
          <button
            key={playerId}
            onClick={(e) => {
              // Otherwise Enter or space, which moves the host on, would also press this again.
              e.currentTarget.blur();
              socket.emit('host:acceptAnswer', playerId);
            }}
            className="flex items-center gap-1.5 rounded-full border border-teal/60 py-1 pl-1 pr-3 text-sm font-bold text-teal"
          >
            <PlayerAvatar player={player} size={22} />
            <span className="max-w-48 truncate">{text ? `${player.name}: ${text}` : player.name}</span>
            <Check size={14} strokeWidth={3} />
          </button>
        );
      })}
    </div>
  );
}
