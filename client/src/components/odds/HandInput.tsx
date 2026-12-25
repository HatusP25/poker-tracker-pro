import { usedCards } from '@/lib/odds/handState';
import CardPad from './CardPad';
import { BOARD_LABELS, type Hand } from './useHand';

/** The card pad, or once every slot is full, how to fix a wrong card. */
const HandInput = ({ hand: { state, dispatch, names } }: { hand: Hand }) => {
  const { active } = state;
  if (state.seats.length === 0) return null;
  if (!active) {
    return (
      <p className="text-center text-label-sm text-muted-foreground">Got one wrong? Tap any card to change it.</p>
    );
  }
  return (
    <CardPad
      next={active.seat === 'board' ? BOARD_LABELS[active.index] : `${names[active.seat]}, card ${active.index + 1}`}
      used={usedCards(state)}
      onPick={(card) => dispatch({ type: 'pick', card })}
      onErase={() => dispatch({ type: 'erase' })}
    />
  );
};

export default HandInput;
