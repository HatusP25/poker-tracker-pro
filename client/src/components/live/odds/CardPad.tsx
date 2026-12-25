import { useRef, useState, type KeyboardEvent } from 'react';
import { Delete } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { makeCard, RANK_NAMES, RANKS, rankLabel, SUITS, SUIT_SYMBOLS, type Card } from '@/lib/odds/cards';
import { isRedSuit } from './PlayingCard';

const RANKS_HIGH_TO_LOW = [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0];
const SUIT_LABELS = ['Spades', 'Hearts', 'Diamonds', 'Clubs'];

interface CardPadProps {
  /** Whose card, or which board card, the next pick fills. */
  next: string;
  used: Set<Card>;
  onPick: (card: Card) => void;
  onErase: () => void;
}

/**
 * Rank, then suit. A 52-card grid would leave 26px targets on a phone; this keeps
 * every key thumb-sized for the same two rows.
 */
const CardPad = ({ next, used, onPick, onErase }: CardPadProps) => {
  const [rank, setRank] = useState<number | null>(null);

  const pad = useRef<HTMLDivElement>(null);

  const pickSuit = (suit: number) => {
    if (rank === null || used.has(makeCard(rank, suit))) return;
    onPick(makeCard(rank, suit));
    setRank(null);
    // The suit key just used is about to be disabled, which would drop focus.
    pad.current?.focus({ preventScroll: true });
  };

  const erase = () => (rank === null ? onErase() : setRank(null));

  /** "a" then "s" is the ace of spades. */
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'Backspace') {
      event.preventDefault();
      erase();
      return;
    }
    if (event.key.length !== 1) return;
    const typedRank = RANKS.indexOf(event.key.toUpperCase());
    const typedSuit = SUITS.indexOf(event.key.toLowerCase());
    if (typedRank >= 0) setRank(typedRank);
    else if (typedSuit >= 0) pickSuit(typedSuit);
  };

  return (
    <div
      ref={pad}
      role="group"
      aria-label="Card pad"
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className="space-y-1.5 outline-none"
    >
      <p aria-live="polite" data-testid="next-card" className="truncate text-label-sm text-muted-foreground">
        Next: <span className="text-foreground">{next}</span>
      </p>
      <div className="grid grid-cols-7 gap-1.5">
        {RANKS_HIGH_TO_LOW.map((r) => (
          <Button
            key={r}
            type="button"
            variant={rank === r ? 'default' : 'secondary'}
            className="h-11 px-0 font-display text-base font-bold"
            aria-label={RANK_NAMES[r]}
            aria-pressed={rank === r}
            disabled={SUIT_LABELS.every((_, suit) => used.has(makeCard(r, suit)))}
            onClick={() => setRank(rank === r ? null : r)}
          >
            {rankLabel(r)}
          </Button>
        ))}
        <Button
          type="button"
          variant="outline"
          className="h-11 px-0"
          aria-label="Delete card"
          onClick={erase}
        >
          <Delete className="h-5 w-5" />
        </Button>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {SUIT_LABELS.map((label, suit) => (
          <Button
            key={label}
            type="button"
            variant="outline"
            className={cn('h-12 text-2xl', isRedSuit(suit) ? 'text-loss hover:text-loss' : 'text-foreground')}
            aria-label={label}
            disabled={rank === null || used.has(makeCard(rank, suit))}
            onClick={() => pickSuit(suit)}
          >
            {SUIT_SYMBOLS[suit]}
          </Button>
        ))}
      </div>
    </div>
  );
};

export default CardPad;
