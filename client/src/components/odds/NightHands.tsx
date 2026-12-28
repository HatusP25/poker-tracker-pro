import { memo, useMemo, useState } from 'react';
import { ChevronDown, Trash2, Trophy } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useDeleteHand, useSavedHandOdds, useSavedHands } from '@/hooks/useSavedHands';
import { displayName } from '@/lib/displayName';
import { cardName, rankLabel, rankOf, suitOf, SUIT_SYMBOLS, type Card as CardId } from '@/lib/odds/cards';
import type { StreetOdds } from '@/lib/odds/equity';
import { biggestPotFirst, cardsOf, fromAllIn, handOfTheNight } from '@/lib/odds/savedHand';
import { formatShare, savedVerdict } from '@/lib/odds/verdict';
import { cn } from '@/lib/utils';
import { formatMoney } from '@/lib/viz';
import type { AllInStreet, SavedHand } from '@/types';
import { isRedSuit } from './PlayingCard';

const ALL_IN: Record<AllInStreet, string> = {
  preflop: 'All in before the flop',
  flop: 'All in on the flop',
  turn: 'All in on the turn',
  river: 'All in on the river',
};

/** Rows shown before "Show all". A long night saves dozens, and the rest of it matters too. */
const FOLD_AT = 5;

const potText = (pot: number, currency?: string | null) =>
  formatMoney(pot, { currency, decimals: Number.isInteger(pot) ? 0 : 2 });

const SmallCard = ({ card }: { card: CardId }) => (
  <span
    role="img"
    aria-label={cardName(card)}
    className={cn(
      'inline-flex h-7 w-9 items-center justify-center rounded bg-foreground font-display text-label font-bold leading-none',
      isRedSuit(suitOf(card)) ? 'text-loss-strong' : 'text-background'
    )}
  >
    {rankLabel(rankOf(card))}
    {SUIT_SYMBOLS[suitOf(card)]}
  </span>
);

interface HandProps {
  hand: SavedHand;
  /** Undefined while counting, null when it couldn't be counted. */
  odds: StreetOdds[] | null | undefined;
  best: boolean;
  currency?: string | null;
  onDelete?: () => void;
}

/** Every card, how the odds swung, and the line. */
const FullHand = ({ hand, odds, best, currency, onDelete }: HandProps) => {
  const names = hand.seats.map(displayName);
  const streets = odds && fromAllIn(odds, hand.allInStreet);
  const start = streets?.[0].players;
  const end = streets?.[streets.length - 1].players;
  const board = cardsOf(hand.board);

  return (
    <div
      data-testid={best ? 'hand-of-the-night' : undefined}
      className={cn('space-y-3', best && 'rounded-lg border border-primary/60 bg-surface-2 p-4')}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          {best && <p className="eyebrow text-primary">Hand of the Night</p>}
          <p className="text-label-sm text-muted-foreground">
            {hand.allInStreet ? ALL_IN[hand.allInStreet] : 'No all-in'}
            {hand.pot !== null && (
              <>
                {' · '}
                <span className="font-semibold text-foreground tnum">
                  {potText(hand.pot, currency)} pot
                </span>
              </>
            )}
          </p>
        </div>
        {onDelete && (
          <Button
            variant="ghost"
            size="icon"
            className="-my-2 -mr-2 shrink-0 text-muted-foreground hover:text-destructive"
            aria-label={`Delete the hand between ${names.join(' and ')}`}
            onClick={onDelete}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
      </div>

      <div className="flex gap-1" role="group" aria-label="Board">
        {board.map((card, i) => (
          <span key={card} className={cn(i >= 3 && 'ml-1.5')}>
            <SmallCard card={card} />
          </span>
        ))}
      </div>

      <ul className="space-y-2">
        {hand.seats.map((seat, i) => {
          const won = !!end && end[i].share > 0;
          return (
            <li key={seat.playerId} className="flex items-center gap-3">
              <span className="flex shrink-0 gap-1">
                {cardsOf(seat.cards).map((card) => (
                  <SmallCard key={card} card={card} />
                ))}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn('flex items-center gap-1.5 text-label', won ? 'font-semibold' : 'text-muted-foreground')}>
                  <span className="truncate">{names[i]}</span>
                  {won && <Trophy className="h-3.5 w-3.5 shrink-0 text-primary" aria-label="Winner" />}
                </span>
                {end && <span className="block text-caption text-muted-foreground">{end[i].hand}</span>}
              </span>
              <span className={cn('shrink-0 text-right text-label tnum', !won && 'text-muted-foreground')}>
                {start && end
                  ? streets.length > 1
                    ? `${formatShare(start[i].share)} → ${formatShare(end[i].share)}`
                    : formatShare(end[i].share)
                  : odds === undefined && '…'}
              </span>
            </li>
          );
        })}
      </ul>

      {odds && <p className="text-label">{savedVerdict(odds, hand.allInStreet, names)}</p>}
    </div>
  );
};

/** One line per hand: who beat whom, from how far back, and for how much. Tap for the cards. */
const HandRow = (props: HandProps) => {
  const { hand, odds, currency } = props;
  const [open, setOpen] = useState(false);
  const names = hand.seats.map(displayName);
  const streets = odds && fromAllIn(odds, hand.allInStreet);
  const end = streets?.[streets.length - 1].players;
  const winners = names.filter((_, i) => end && end[i].share > 0);
  const losers = names.filter((_, i) => end && end[i].share === 0);
  const from = streets && streets.length > 1 && winners.length === 1 && streets[0].players[names.indexOf(winners[0])].share;

  return (
    <li data-testid="saved-hand">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-3 rounded-md py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-label">
            {winners.length === 0 ? (
              names.join(' v ')
            ) : winners.length > 1 ? (
              `${winners.join(' and ')} split it`
            ) : (
              <>
                <span className="font-semibold">{winners[0]}</span>
                <span className="text-muted-foreground"> beat {losers.join(' and ')}</span>
              </>
            )}
          </span>
          <span className="block truncate text-caption text-muted-foreground">
            {hand.allInStreet ? ALL_IN[hand.allInStreet] : 'No all-in'}
            {typeof from === 'number' && (from === 1 ? ' · had it locked up' : ` · won from ${formatShare(from)}`)}
          </span>
        </span>
        {hand.pot !== null && (
          <span className="shrink-0 text-label font-semibold tnum">{potText(hand.pot, currency)}</span>
        )}
        <ChevronDown
          className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')}
          aria-hidden
        />
      </button>
      {open && (
        <div className="pb-4">
          <FullHand {...props} />
        </div>
      )}
    </li>
  );
};

const NO_HANDS: SavedHand[] = [];

interface NightHandsProps {
  sessionId: string;
  currency?: string | null;
  /** The night is still being played: keep up with other phones, and crown nothing yet. */
  live?: boolean;
  canDelete: boolean;
}

/**
 * The hands saved during a night. Nothing at all when there are none.
 *
 * Memoised because the live screen re-renders every second for its clock.
 */
const NightHands = memo(({ sessionId, currency, live = false, canDelete }: NightHandsProps) => {
  const { data: hands = NO_HANDS, isError } = useSavedHands(sessionId, live);
  // Newest first while playing; once it's over, what people come back for.
  const ordered = useMemo(() => (live ? hands : biggestPotFirst(hands)), [hands, live]);
  const odds = useSavedHandOdds(ordered);
  const deleteHand = useDeleteHand(sessionId);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  if (hands.length === 0) {
    return isError ? <p className="text-label text-muted-foreground">Couldn’t load the hands of this night.</p> : null;
  }

  const bestId = live ? null : handOfTheNight(hands, odds);
  const best = ordered.find((h) => h.id === bestId);
  const others = ordered.filter((h) => h !== best);
  // Never hide a single hand behind a button that takes as much room.
  const shown = showAll || others.length <= FOLD_AT + 1 ? others : others.slice(0, FOLD_AT);
  const propsOf = (hand: SavedHand): HandProps => ({
    hand,
    odds: odds.get(hand.id),
    best: hand === best,
    currency,
    onDelete: canDelete ? () => setDeleting(hand.id) : undefined,
  });

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-semibold tracking-tight">The hands</h2>
        <span className="text-label-sm text-muted-foreground">{hands.length} saved</span>
      </div>
      {best && (
        <div className="mt-4">
          <FullHand {...propsOf(best)} />
        </div>
      )}
      {!best && !live && (
        <p className="mt-4 animate-pulse text-label text-muted-foreground">Picking the Hand of the Night…</p>
      )}
      {shown.length > 0 && (
        <ul className="mt-2 divide-y divide-border/70">
          {shown.map((hand) => (
            <HandRow key={hand.id} {...propsOf(hand)} />
          ))}
        </ul>
      )}
      {shown.length < others.length && (
        <Button variant="outline" className="mt-3 h-11 w-full" onClick={() => setShowAll(true)}>
          Show all {hands.length} hands
        </Button>
      )}

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this hand?</AlertDialogTitle>
            <AlertDialogDescription>
              It’s gone for good. Buy-ins, cash-outs and settlements stay as they are.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleting && deleteHand.mutate(deleting)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete hand
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
});
NightHands.displayName = 'NightHands';

export default NightHands;
