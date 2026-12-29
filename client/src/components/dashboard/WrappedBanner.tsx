import { Link } from 'react-router-dom';
import { Play } from 'lucide-react';
import { useWrappedEnabled } from '@/hooks/useGroups';
import { useSeasonRecap } from '@/hooks/useInsights';
import { useSeasonPeriods } from '@/hooks/useSeasonScope';
import { runningSeasonOfYear } from '@/lib/season';
import { wrappedYear } from '@/lib/wrapped/season';

/**
 * Poker Wrapped is out. Once released, December and January only, and only if anyone played:
 * the rest of the year it lives at the bottom of Insights.
 */
const WrappedBanner = ({ groupId }: { groupId: string }) => {
  const released = useWrappedEnabled(groupId);
  const { periods, seasons, isLoading, seasonsFailed } = useSeasonPeriods(groupId);
  const holidayYear = released && !isLoading && !seasonsFailed ? wrappedYear(new Date()) : null;
  const year =
    holidayYear !== null && !runningSeasonOfYear(holidayYear, periods, seasons)
      ? holidayYear
      : null;
  const { data } = useSeasonRecap(year === null ? '' : groupId, year ?? 0);
  if (year === null || !data?.totalSessions) return null;

  return (
    <Link
      to={`/wrapped/${groupId}?year=${year}`}
      className="animate-rise flex items-center justify-between gap-4 rounded-lg bg-[#0B6B45] px-6 py-5 text-[#FFF1D0] shadow-elev-2 transition-transform duration-150 active:scale-[0.99]"
    >
      <span className="min-w-0">
        <span className="block font-display text-stat leading-none tracking-tight">
          Your {year} Wrapped is here
        </span>
        <span className="mt-1.5 block text-label opacity-85">
          The whole group’s year first, then everyone gets their own
        </span>
      </span>
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#FFF1D0] text-[#0B3D28]">
        <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden />
      </span>
    </Link>
  );
};

export default WrappedBanner;
