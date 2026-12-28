import { memo, useMemo, useState } from 'react';
import { ChevronRight, Spade } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toSavedCards } from '@/lib/odds/savedHand';
import type { SessionEntry } from '@/types';
import HandHeadline from './HandHeadline';
import HandInput from './HandInput';
import HandTable from './HandTable';
import SaveHand from './SaveHand';
import { useHand } from './useHand';

interface HandOddsProps {
  sessionId: string;
  entries?: SessionEntry[];
  currency?: string | null;
  /** Viewers can count a hand, but not keep it. */
  canSave: boolean;
}

/**
 * All-in odds for the hand being played, opened from the live screen.
 *
 * Cards-up only on purpose (D-012): there is no "me against unknown hands", which
 * at a live table would just be a way to cheat.
 *
 * Memoised because the live screen re-renders every second for its clock.
 */
const HandOdds = memo(({ sessionId, entries, currency, canSave }: HandOddsProps) => {
  const [open, setOpen] = useState(false);
  const everyone = useMemo(
    () => (entries ?? []).map((e) => ({ id: e.playerId, name: e.player?.name ?? 'Player', left: !!e.cashedOutAt })),
    [entries]
  );
  const hand = useHand(everyone);
  const { seats } = hand.state;
  // Whoever cashed out can't be in a hand, unless they already were in this one.
  const choices = everyone.filter((p) => !p.left || seats.some((s) => s.playerId === p.id));

  const finished = hand.state.active === null && toSavedCards(hand.state) !== null;
  const nightTotal = (entries ?? []).reduce((sum, e) => sum + e.buyIn, 0);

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
            {seats.length > 0 ? 'Back to the hand' : 'All in? Flip the cards and see who’s fucked.'}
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
            <HandHeadline hand={hand} />
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
            <HandTable hand={hand} players={choices} />
          </div>
          {seats.length > 0 && (
            <div className="border-t bg-card px-4 py-3">
              {canSave && finished ? (
                <SaveHand hand={hand} sessionId={sessionId} currency={currency} nightTotal={nightTotal} />
              ) : (
                <HandInput hand={hand} />
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
});
HandOdds.displayName = 'HandOdds';

export default HandOdds;
