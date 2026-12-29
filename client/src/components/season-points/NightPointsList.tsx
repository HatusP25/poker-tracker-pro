import { PlayerChip, type PlayerChipPlayer } from '@/components/ui/player-chip';
import { formatNightPoints } from '@/lib/seasonPoints';
import type { PlayerNightPoints, SessionEntry } from '@/types';

interface NightPointsListProps {
  /** Best result first, as the server sends them. */
  points: PlayerNightPoints[];
  /** The night's own entries: they name everyone who played, deactivated players too. */
  entries: SessionEntry[];
}

/** What each player earned for the season that night. */
const NightPointsList = ({ points, entries }: NightPointsListProps) => {
  const players = new Map<string, PlayerChipPlayer | undefined>(
    entries.map((entry) => [entry.playerId, entry.player])
  );

  return (
    <section className="space-y-3" data-testid="night-points">
      <h3 className="eyebrow">Season points earned</h3>
      <ul className="divide-y divide-border/70 overflow-hidden rounded-lg border border-border bg-surface-2">
        {points.map((row) => (
          <li key={row.playerId} className="flex items-center gap-3 px-4 py-2.5">
            <div className="flex min-w-0 flex-1">
              <PlayerChip
                player={players.get(row.playerId) ?? { id: row.playerId, name: 'Unknown' }}
                size="sm"
                className="max-w-full font-semibold"
              />
            </div>
            <span className="shrink-0 font-display text-label font-bold tnum">
              {formatNightPoints(row)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default NightPointsList;
