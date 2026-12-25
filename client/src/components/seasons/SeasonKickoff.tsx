import { Link } from 'react-router-dom';
import { CalendarPlus, Trophy } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useGroupContext } from '@/context/GroupContext';
import { usePeriodRecap } from '@/hooks/useInsights';
import { formatMoney } from '@/lib/viz';
import { periodPhrase, type SeasonPeriod } from '@/lib/season';

interface SeasonKickoffProps {
  groupId: string;
  current: SeasonPeriod;
  /** Undefined for a group that has never finished a night. */
  lastPlayed: SeasonPeriod | undefined;
}

/** The current season's board before its first night: who has to be beaten. */
const SeasonKickoff = ({ groupId, current, lastPlayed }: SeasonKickoffProps) => {
  const { selectedGroup } = useGroupContext();
  const { data: recap } = usePeriodRecap(groupId, lastPlayed);
  const champion = recap?.champion;

  const action = (
    <Link to="/entry" className={buttonVariants({ size: 'sm' })}>
      <CalendarPlus className="h-4 w-4" />
      Record a night
    </Link>
  );

  if (!lastPlayed) {
    return (
      <EmptyState
        icon={Trophy}
        title="No standings yet"
        description="Record a night and the board fills itself in — balance, form, streaks and a line about everyone who played."
        action={action}
      />
    );
  }

  return (
    <EmptyState
      icon={Trophy}
      title={`${current.label}: everyone's back to zero`}
      description={
        champion
          ? `${champion.playerName} won ${periodPhrase(lastPlayed)} with ${formatMoney(champion.value, {
              currency: selectedGroup?.currency,
              signed: true,
            })}. The next night starts the new race.`
          : 'The next night starts the new race.'
      }
      action={action}
    />
  );
};

export default SeasonKickoff;
