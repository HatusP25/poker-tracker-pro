import { memo, useMemo, useReducer, useState } from 'react';
import { ChevronRight, RotateCcw, Spade, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PlayerChip } from '@/components/ui/player-chip';
import { cn } from '@/lib/utils';
import { useHandOdds } from '@/hooks/useHandOdds';
import { emptyHand, handReducer, MAX_SEATS, readyHand, usedCards } from '@/lib/odds/handState';
import { verdict } from '@/lib/odds/verdict';
import type { SessionEntry } from '@/types';
import CardPad from './CardPad';
import OddsSeat from './OddsSeat';
import PlayingCard from './PlayingCard';
import StreetTable from './StreetTable';

const BOARD_LABELS = ['Flop 1', 'Flop 2', 'Flop 3', 'Turn', 'River'];
/** Under the slots: the flop is one caption beneath its middle card. */
const BOARD_CAPTIONS = ['', 'Flop', '', 'Turn', 'River'];

interface HandOddsProps {
  entries?: SessionEntry[];
}

/**
 * All-in odds for the hand being played, with every card face up.
 *
 * Cards-up only on purpose (D-012): there is no "me against unknown hands", which
 * at a live table would just be a way to cheat. The hand lives here and nowhere
 * else, so it survives closing the panel but is never saved.
 *
 * Memoised because the live screen re-renders every second for its clock.
 */
const HandOdds = memo(({ entries = [] }: HandOddsProps) => {
  const [open, setOpen] = useState(false);
  const [state, dispatch] = useReducer(handReducer, emptyHand);

  const hand = useMemo(() => readyHand(state), [state]);
  const { streets, failed, retry } = useHandOdds(hand);
  const current = streets?.[streets.length - 1] ?? null;
  const calculating = hand !== null && !streets && !failed;

  const nameOf = (playerId: string) => entries.find((e) => e.playerId === playerId)?.player?.name ?? 'Player';
  const names = state.seats.map((s) => nameOf(s.playerId));
  const seated = new Set(state.seats.map((s) => s.playerId));
  // Whoever cashed out can't be in a hand, unless they already were in this one.
  const choices = entries.filter((e) => e.player && (!e.cashedOutAt || seated.has(e.playerId)));

  const active = state.active;
  const next =
    active === null
      ? null
      : active.seat === 'board'
        ? BOARD_LABELS[active.index]
        : `${names[active.seat]}, card ${active.index + 1}`;

  const boardCards = state.board.filter((c) => c !== null).length;
  // Cards past an unfinished street are on the table but not in the odds yet. Say so.
  const boardHint =
    hand === null || boardCards === hand.board.length
      ? null
      : hand.board.length === 0
        ? 'Pre-flop odds until the whole flop is in.'
        : 'Flop odds until the turn is in.';

  const headline = failed
    ? 'Couldn’t work out the odds.'
    : streets
      ? verdict(streets, names)
      : calculating
        ? 'Doing the math…'
        : state.seats.length < 2
          ? 'Tap who’s in the hand.'
          : 'Enter everyone’s cards.';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3 rounded-lg border bg-card p-4 text-left shadow-elev-1 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-surface-3">
          <Spade className="h-5 w-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">Hand odds</span>
          <span className="block text-sm text-muted-foreground">
            {state.seats.length > 0 ? 'Back to the hand' : 'All in? Flip the cards and see who’s fucked.'}
          </span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex h-dvh max-w-none flex-col gap-0 overflow-hidden border-0 p-0 sm:h-auto sm:max-h-[92dvh] sm:max-w-xl sm:border">
          <DialogHeader className="space-y-1 border-b px-4 py-3 pr-12 text-left">
            <DialogTitle>Hand odds</DialogTitle>
            <DialogDescription className="sr-only">
              Enter every player’s cards and the board to see each player’s chance of winning.
            </DialogDescription>
            <p aria-live="polite" data-testid="odds-verdict" className="min-h-10 text-sm font-medium">
              {headline}
            </p>
            {failed && (
              <Button variant="outline" size="sm" className="self-start" onClick={retry}>
                Try again
              </Button>
            )}
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
            <section aria-label="Players in the hand" className="flex flex-wrap items-center gap-2">
              {choices.map((entry) => {
                const isIn = seated.has(entry.playerId);
                return (
                  <button
                    key={entry.playerId}
                    type="button"
                    aria-pressed={isIn}
                    aria-label={entry.player!.name}
                    disabled={!isIn && state.seats.length >= MAX_SEATS}
                    onClick={() => dispatch({ type: 'toggleSeat', playerId: entry.playerId })}
                    className={cn(
                      'flex h-10 max-w-full items-center rounded-full border px-2 pr-3.5 transition-colors disabled:opacity-50',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      isIn ? 'border-primary bg-surface-3' : 'bg-transparent text-muted-foreground hover:bg-accent'
                    )}
                  >
                    <PlayerChip player={entry.player!} size="sm" />
                  </button>
                );
              })}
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

          {next !== null ? (
            <div className="border-t bg-card px-4 py-3">
              <CardPad
                next={next}
                used={usedCards(state)}
                onPick={(card) => dispatch({ type: 'pick', card })}
                onErase={() => dispatch({ type: 'erase' })}
              />
            </div>
          ) : (
            state.seats.length > 0 && (
              <p className="border-t bg-card px-4 py-3 text-center text-label-sm text-muted-foreground">
                Got one wrong? Tap any card to change it.
              </p>
            )
          )}
        </DialogContent>
      </Dialog>
    </>
  );
});
HandOdds.displayName = 'HandOdds';

export default HandOdds;
