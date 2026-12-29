import { Crosshair } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { useSeasonPoints } from '@/hooks/useSeasonPoints';
import { useSeasons } from '@/hooks/useSeasons';
import { useSessionsByGroup } from '@/hooks/useSessions';
import { seasonCovering } from '@/lib/season';
import { formatPoints, huntedOn } from '@/lib/seasonPoints';
import type { Session } from '@/types';

/**
 * Who to finish above tonight. Renders nothing in a money season, before the
 * hunt starts, or when the season's leader is not playing.
 */
const LeaderHuntCard = ({ session }: { session: Session }) => {
  const { data: seasons } = useSeasons(session.groupId);
  const { data: sessions } = useSessionsByGroup(session.groupId);
  const { data: points } = useSeasonPoints(seasonCovering(session.date, seasons));
  const hunted = huntedOn(session, points, sessions);

  if (!hunted) return null;

  return (
    <Card className="flex items-start gap-3 border-primary/40 p-4 sm:p-5" data-testid="leader-hunt">
      <Crosshair className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0 flex-1">
        <h2 className="break-words font-display text-lg font-semibold leading-tight tracking-tight">
          Leader to hunt: {hunted.playerName}
        </h2>
        <p className="mt-1 text-label text-muted-foreground">
          Finish above them for 1 extra point.
        </p>
      </div>
      <span className="shrink-0 font-display text-lg font-bold leading-tight tnum">
        {formatPoints(hunted.points)}
      </span>
    </Card>
  );
};

export default LeaderHuntCard;
