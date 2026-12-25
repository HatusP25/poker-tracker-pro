import { useState } from 'react';
import { RotateCcw, Undo2, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PlayerChip } from '@/components/ui/player-chip';
import { cn } from '@/lib/utils';
import { MAX_SEATS } from '@/lib/odds/handState';
import OddsSeat from './OddsSeat';
import PlayingCard from './PlayingCard';
import StreetTable from './StreetTable';
import { BOARD_LABELS, boardHintOf, type Hand, type HandPlayer } from './useHand';

/** Under the slots: the flop is one caption beneath its middle card. */
const BOARD_CAPTIONS = ['', 'Flop', '', 'Turn', 'River'];

interface HandTableProps {
  hand: Hand;
  /** Who can be put in the hand. */
  players: HandPlayer[];
  /** Offers a seat for somebody who isn't in `players`. */
  onAddGuest?: () => void;
}

/** Who is in, the board, and everybody's cards and odds. */
const HandTable = ({ hand, players, onAddGuest }: HandTableProps) => {
  const { state, dispatch, names, streets, calculating } = hand;
  const [showAll, setShowAll] = useState(false);
  const current = streets?.[streets.length - 1] ?? null;
  const boardHint = boardHintOf(hand);

  const seated = new Set(state.seats.map((s) => s.playerId));
  const full = state.seats.length >= MAX_SEATS;
  // A big group would push the cards off a phone. Whoever is in always shows.
  const shown = showAll ? players : players.filter((p, i) => i < MAX_SEATS || seated.has(p.id));
  const hidden = players.length - shown.length;

  return (
    <div className="space-y-4">
      <section aria-label="Players in the hand" className="flex flex-wrap items-center gap-2">
        {shown.map((player) => {
          const isIn = seated.has(player.id);
          return (
            <button
              key={player.id}
              type="button"
              aria-pressed={isIn}
              aria-label={player.name}
              disabled={!isIn && full}
              onClick={() => dispatch({ type: 'toggleSeat', playerId: player.id })}
              className={cn(
                'flex h-10 max-w-full items-center rounded-full border px-2 pr-3.5 transition-colors disabled:opacity-50',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                isIn ? 'border-primary bg-surface-3' : 'bg-transparent text-muted-foreground hover:bg-accent'
              )}
            >
              <PlayerChip player={player} size="sm" />
            </button>
          );
        })}
        {hidden > 0 && (
          <Button variant="ghost" size="sm" className="h-10" onClick={() => setShowAll(true)}>
            +{hidden} more
          </Button>
        )}
        {onAddGuest && (
          <Button variant="outline" size="sm" className="h-10 rounded-full border-dashed" disabled={full} onClick={onAddGuest}>
            <UserPlus className="h-4 w-4" />
            Guest
          </Button>
        )}
        {state.undo && (
          <Button variant="ghost" size="sm" className="h-10" onClick={() => dispatch({ type: 'undo' })}>
            <Undo2 className="h-4 w-4" />
            Undo
          </Button>
        )}
      </section>

      {state.seats.length > 0 && (
        <section aria-label="Board">
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {state.board.map((card, index) => (
                <div key={index} className={cn('space-y-1', index >= 3 && 'ml-1.5')}>
                  <PlayingCard
                    card={card}
                    label={BOARD_LABELS[index]}
                    active={state.active?.seat === 'board' && state.active.index === index}
                    onSelect={() => dispatch({ type: 'select', slot: { seat: 'board', index } })}
                  />
                  <div aria-hidden className="h-4 text-center text-caption text-muted-foreground">
                    {BOARD_CAPTIONS[index]}
                  </div>
                </div>
              ))}
            </div>
            <Button variant="ghost" size="sm" className="h-10 gap-1 px-1 sm:px-3" onClick={() => dispatch({ type: 'reset' })}>
              <RotateCcw className="h-4 w-4" />
              New hand
            </Button>
          </div>
          {boardHint && <p className="mt-2 text-label-sm text-muted-foreground">{boardHint}</p>}
        </section>
      )}

      <section aria-label="Odds" className="space-y-2">
        {state.seats.map((seat, i) => (
          <OddsSeat
            key={seat.playerId}
            seat={seat}
            name={names[i]}
            odds={current?.players[i] ?? null}
            calculating={calculating}
            final={current?.street === 'river'}
            activeIndex={state.active?.seat === i ? state.active.index : null}
            onSelect={(index) => dispatch({ type: 'select', slot: { seat: i, index } })}
          />
        ))}
      </section>

      {streets && streets.length > 1 && <StreetTable streets={streets} names={names} />}
    </div>
  );
};

export default HandTable;
