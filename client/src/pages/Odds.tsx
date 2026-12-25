import { useMemo, useState } from 'react';
import HandHeadline from '@/components/odds/HandHeadline';
import HandInput from '@/components/odds/HandInput';
import HandTable from '@/components/odds/HandTable';
import { useHand } from '@/components/odds/useHand';
import { useGroupContext } from '@/context/GroupContext';
import { usePlayersByGroup } from '@/hooks/usePlayers';

/**
 * Hand odds at any time, with no live night needed.
 *
 * The same calculator the live screen opens. Seats come from the group, plus
 * guests who exist only on this page: nobody is created and nothing is saved.
 */
const Odds = () => {
  const { selectedGroup } = useGroupContext();
  const { data: roster } = usePlayersByGroup(selectedGroup?.id ?? '');
  const [guestCount, setGuestCount] = useState(0);

  const players = useMemo(
    () => [
      ...(roster ?? []).filter((p) => p.isActive).map(({ id, name }) => ({ id, name })),
      ...Array.from({ length: guestCount }, (_, i) => ({ id: `guest-${i + 1}`, name: `Guest ${i + 1}` })),
    ],
    [roster, guestCount]
  );
  const hand = useHand(players);

  const addGuest = () => {
    setGuestCount(guestCount + 1);
    hand.dispatch({ type: 'toggleSeat', playerId: `guest-${guestCount + 1}` });
  };

  return (
    <div className="mx-auto max-w-5xl [--card-scroll-bottom:19rem] [--card-scroll-top:5rem] lg:[--card-scroll-bottom:1rem]">
      <h1 className="font-display text-display-4 font-extrabold tracking-tight">Hand odds</h1>
      <HandHeadline hand={hand} className="mt-1 text-base" />

      <div className="mt-3 grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start">
        <div>
          <HandTable hand={hand} players={players} onAddGuest={addGuest} />
          {hand.state.seats.length === 0 && (
            <p className="mt-4 text-sm text-muted-foreground">
              Pick two or more, then enter their cards. Somebody not in the group? Add a guest. Nothing is saved.
            </p>
          )}
        </div>

        {/* Pinned above the tab bar on a phone, beside the table on a desktop. */}
        {hand.state.seats.length > 0 && (
          <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 -mx-4 border-t bg-card px-4 py-3 md:bottom-0 lg:top-24 lg:bottom-auto lg:mx-0 lg:rounded-lg lg:border">
            <HandInput hand={hand} />
          </div>
        )}
      </div>
    </div>
  );
};

export default Odds;
