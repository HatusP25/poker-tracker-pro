import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { headlineOf, type Hand } from './useHand';

const HandHeadline = ({ hand, className }: { hand: Hand; className?: string }) => (
  <>
    <p aria-live="polite" data-testid="odds-verdict" className={cn('min-h-10 text-sm font-medium', className)}>
      {headlineOf(hand)}
    </p>
    {hand.failed && (
      <Button variant="outline" size="sm" className="self-start" onClick={hand.retry}>
        Try again
      </Button>
    )}
  </>
);

export default HandHeadline;
