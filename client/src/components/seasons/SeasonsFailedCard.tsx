import { CalendarRange, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';

/** Stands in for a season's figures when the group's seasons did not load. */
const SeasonsFailedCard = ({ onRetry }: { onRetry: () => void }) => (
  <Card role="alert">
    <EmptyState
      icon={CalendarRange}
      title="The seasons couldn't be loaded"
      description="Without them there is no telling which nights count, or whether points or money decide."
      action={
        <Button size="sm" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" />
          Try again
        </Button>
      }
    />
  </Card>
);

export default SeasonsFailedCard;
