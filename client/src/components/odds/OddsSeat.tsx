import { Trophy } from 'lucide-react';
import { Meter } from '@/components/ui/meter';
import { cn } from '@/lib/utils';
import { playerColor } from '@/lib/viz/playerColor';
import { cardLabel } from '@/lib/odds/cards';
import type { PlayerOdds } from '@/lib/odds/equity';
import type { Seat } from '@/lib/odds/handState';
import { formatShare } from '@/lib/odds/verdict';
import PlayingCard from './PlayingCard';

const OUTS_SHOWN = 8;
/** Below this a split is noise and saying so only adds clutter. */
const SPLIT_WORTH_SHOWING = 0.01;

interface OddsSeatProps {
  seat: Seat;
  name: string;
  /** Null until every hand is in and counted. */
  odds: PlayerOdds | null;
  calculating: boolean;
  /** The board is complete, so a share is a result and not a chance. */
  final: boolean;
  activeIndex: number | null;
  onSelect: (index: number) => void;
}

const OddsSeat = ({ seat, name, odds, calculating, final, activeIndex, onSelect }: OddsSeatProps) => {
  const won = final && odds !== null && odds.share > 0;
  const dead = odds !== null && odds.share === 0;

  return (
    <div
      data-testid={`odds-${name}`}
      className={cn('rounded-lg border bg-card p-3', won && 'border-primary/60', dead && 'bg-muted/40')}
    >
      <div className="flex items-center gap-3">
        <div className="flex shrink-0 gap-1.5">
          {seat.cards.map((card, index) => (
            <PlayingCard
              key={index}
              card={card}
              label={`${name}, card ${index + 1}`}
              active={activeIndex === index}
              onSelect={() => onSelect(index)}
            />
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className={cn('truncate font-medium', dead && 'text-muted-foreground')}>{name}</div>
          {odds && <div className="text-label-sm text-muted-foreground">{odds.hand}</div>}
        </div>
        <div className="shrink-0 text-right">
          <div
            data-testid={`share-${name}`}
            className={cn(
              'flex items-center justify-end gap-1.5 font-display text-stat tnum',
              (dead || !odds) && 'text-muted-foreground'
            )}
          >
            {won && <Trophy className="h-5 w-5 text-primary" aria-label="Winner" />}
            {odds ? formatShare(odds.share) : calculating ? <span className="animate-pulse">…</span> : '–'}
          </div>
          {odds && !final && odds.tie >= SPLIT_WORTH_SHOWING && (
            <div className="text-caption text-muted-foreground">splits {formatShare(odds.tie)}</div>
          )}
        </div>
      </div>

      {odds && <Meter value={odds.share} color={playerColor(seat.playerId)} size="sm" className="mt-3" aria-hidden />}

      {odds && odds.outs.length > 0 && (
        <p className="mt-2 text-label-sm text-muted-foreground">
          <span className="text-foreground">
            {odds.outs.length} out{odds.outs.length === 1 ? '' : 's'}
          </span>{' '}
          to get ahead: {odds.outs.slice(0, OUTS_SHOWN).map(cardLabel).join(' ')}
          {odds.outs.length > OUTS_SHOWN && ` +${odds.outs.length - OUTS_SHOWN}`}
        </p>
      )}
    </div>
  );
};

export default OddsSeat;
