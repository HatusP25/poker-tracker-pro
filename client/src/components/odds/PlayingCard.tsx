import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import { cardName, rankLabel, rankOf, suitOf, SUIT_SYMBOLS, type Card } from '@/lib/odds/cards';

/** Hearts and diamonds. Two colours, like the deck on the table. */
export const isRedSuit = (suit: number): boolean => suit === 1 || suit === 2;

interface PlayingCardProps {
  card: Card | null;
  /** Which slot this is, for screen readers: "Alice, card 1". */
  label: string;
  active: boolean;
  onSelect: () => void;
}

/** A card slot. Tapping it moves the cursor there, whether it is empty or not. */
const PlayingCard = ({ card, label, active, onSelect }: PlayingCardProps) => {
  const ref = useRef<HTMLButtonElement>(null);

  // With four hands in on a small phone, the next slot is often below the fold.
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  return (
    <button
      ref={ref}
      type="button"
      aria-label={`${label}: ${card === null ? 'empty' : cardName(card)}`}
      aria-pressed={active}
      onClick={onSelect}
      className={cn(
        'grid h-14 w-10 shrink-0 scroll-mb-[var(--card-scroll-bottom,1rem)] scroll-mt-[var(--card-scroll-top,1rem)] place-items-center rounded-md font-display font-bold leading-none transition-shadow',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        card === null
          ? 'border border-dashed border-border-strong bg-surface-2'
          : cn('bg-foreground shadow-elev-1', isRedSuit(suitOf(card)) ? 'text-loss-strong' : 'text-background'),
        active && 'ring-2 ring-primary ring-offset-2 ring-offset-background'
      )}
    >
      {card !== null && (
        <span className="flex flex-col items-center gap-0.5">
          <span className="text-lg leading-none">{rankLabel(rankOf(card))}</span>
          <span className="text-lg leading-none">{SUIT_SYMBOLS[suitOf(card)]}</span>
        </span>
      )}
    </button>
  );
};

export default PlayingCard;
