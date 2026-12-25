import type { WrappedPlayer } from '@/types';
import { firstName, personaCopy } from '@/lib/wrapped/copy';
import { hasNickname } from '@/lib/displayName';
import { cn } from '@/lib/utils';
import { useShow } from './context';

/**
 * A player as a court card: index in two corners, and the same portrait twice,
 * once upside down, because that is what makes a court card a court card. The
 * portrait is their initial, in their colour.
 */
const PersonaCard = ({ player, className }: { player: WrappedPlayer; className?: string }) => {
  const { color, money } = useShow();
  const { title, rank, suit, line } = personaCopy(player.persona, money);
  const name = hasNickname(player) ? player.nickname! : firstName(player.name);
  const red = suit === '♥' || suit === '♦';
  const index = (
    <>
      <span>{rank}</span>
      <span className="wr-card-suit">{suit + '︎'}</span>
    </>
  );

  return (
    <div className={cn('wr-card', className)} style={{ ['--c' as string]: color(player.playerId) }}>
      <div className="wr-card-inner">
        <div className="wr-card-back" aria-hidden />
        <div className={cn('wr-card-face', red && 'is-red')}>
          <p className="wr-card-index" aria-hidden>{index}</p>
          <p className="wr-card-index is-flipped" aria-hidden>{index}</p>
          <div className="wr-card-art" aria-hidden>
            <span>{player.name.charAt(0).toUpperCase()}</span>
            <span>{player.name.charAt(0).toUpperCase()}</span>
          </div>
          <p className="wr-card-name">{name}</p>
          <div className="wr-card-text">
            <p className="wr-card-title">{title}</p>
            <p className="wr-card-line">{line}</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PersonaCard;
