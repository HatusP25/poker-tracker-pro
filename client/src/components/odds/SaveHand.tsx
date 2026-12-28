import { useState, type FormEvent } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useSavedHands, useSaveHand } from '@/hooks/useSavedHands';
import { getCurrencySymbol } from '@/lib/nightMessage';
import { handKey, savedKey, toSavedCards } from '@/lib/odds/savedHand';
import type { AllInStreet } from '@/types';
import { STREET_LABELS } from './StreetTable';
import type { Hand } from './useHand';

type Answer = AllInStreet | 'none';

const ANSWERS: { value: Answer; label: string }[] = [
  { value: 'preflop', label: STREET_LABELS.preflop },
  { value: 'flop', label: STREET_LABELS.flop },
  { value: 'turn', label: STREET_LABELS.turn },
  { value: 'river', label: STREET_LABELS.river },
  { value: 'none', label: 'No all-in' },
];

interface SaveHandProps {
  hand: Hand;
  sessionId: string;
  currency?: string | null;
  /** Every buy-in so far: no pot should be bigger. */
  nightTotal: number;
}

/**
 * Keeps a finished hand on the night (D-017). Takes the card pad's place.
 *
 * When the money went in is asked every time and never preselected: the calculator
 * can't know, and a wrong guess would quietly turn a cooler into a bad beat.
 */
const SaveHand = ({ hand, sessionId, currency, nightTotal }: SaveHandProps) => {
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [pot, setPot] = useState('');
  const { data: hands = [] } = useSavedHands(sessionId, true);
  const save = useSaveHand(sessionId);

  const key = handKey(hand.state);
  if (hands.some((h) => savedKey(h) === key)) {
    return (
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 font-medium" role="status">
          <Check className="h-5 w-5 text-primary" aria-hidden />
          Saved to the night
        </p>
        <Button variant="secondary" className="h-11" onClick={() => hand.dispatch({ type: 'reset' })}>
          Next hand
        </Button>
      </div>
    );
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const cards = toSavedCards(hand.state);
    if (!cards || !answer || save.isPending) return;
    save.mutate({ ...cards, allInStreet: answer === 'none' ? null : answer, pot: pot === '' ? null : Number(pot) });
  };

  return (
    // The browser blocks a pot that isn't a number, rather than losing it.
    <form onSubmit={submit} className="space-y-3">
      <fieldset>
        <legend className="mb-1.5 text-label-sm text-muted-foreground">When did the money go in?</legend>
        <div className="grid grid-cols-5 gap-1.5">
          {ANSWERS.map(({ value, label }) => (
            <Button
              key={value}
              type="button"
              variant={answer === value ? 'default' : 'secondary'}
              className="h-11 px-0 text-label-sm"
              aria-pressed={answer === value}
              onClick={() => setAnswer(value)}
            >
              {label}
            </Button>
          ))}
        </div>
      </fieldset>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1 space-y-1.5">
          <Label htmlFor="hand-pot" className="text-label-sm font-normal text-muted-foreground">
            Pot in {getCurrencySymbol(currency)} (optional)
          </Label>
          <Input
            id="hand-pot"
            type="number"
            inputMode="decimal"
            min="0.01"
            step="0.01"
            className="h-11"
            value={pot}
            onChange={(e) => setPot(e.target.value)}
          />
        </div>
        <Button type="submit" className="h-11 px-6" disabled={!answer || save.isPending}>
          {save.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          Save hand
        </Button>
      </div>
      <p className="text-label-sm text-muted-foreground">
        {Number(pot) > nightTotal
          ? 'That’s more than everybody has bought in for tonight. Sure?'
          : 'Got a card wrong? Tap it to change it.'}
      </p>
    </form>
  );
};

export default SaveHand;
