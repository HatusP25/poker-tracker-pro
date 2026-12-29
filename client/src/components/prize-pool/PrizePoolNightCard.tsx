import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useNightContributions } from '@/hooks/usePrizePool';
import { formatMoney } from '@/lib/viz';
import type { SessionEntry } from '@/types';

interface PrizePoolNightCardProps {
  sessionId: string;
  /** The night's own, for what each player has bought in. */
  entries?: SessionEntry[];
  currency?: string | null;
  /** The night is still being played, so keep the figures fresh. */
  live?: boolean;
}

/**
 * Tonight's money for the yearly pool, player by player.
 *
 * Every figure is the server's. Renders nothing unless a pool covers the night,
 * so a group without one sees no change.
 */
const PrizePoolNightCard = ({ sessionId, entries = [], currency, live }: PrizePoolNightCardProps) => {
  const { data } = useNightContributions(sessionId, { live });

  if (!data) return null;

  const money = (value: number) => formatMoney(value, { currency, decimals: 2 });

  const boughtIn = (playerId: string) => {
    const buyIn = entries.find((entry) => entry.playerId === playerId)?.buyIn;
    if (buyIn === undefined) return null;
    return `${formatMoney(buyIn, { currency, decimals: Number.isInteger(buyIn) ? 0 : 2 })} in`;
  };

  return (
    <Card data-testid="prize-pool-night">
      <CardHeader>
        <CardTitle className="tnum">Prize pool · collect {money(data.total)} tonight</CardTitle>
      </CardHeader>
      <CardContent>
        {/* One grid for all rows, so the buy-ins and the pool money line up. */}
        <ul className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-4 gap-y-2">
          {data.players.map((player) => (
            <li
              key={player.playerId}
              className="col-span-3 grid items-baseline [grid-template-columns:subgrid]"
            >
              <span className="truncate text-label font-semibold">{player.playerName}</span>
              <span className="text-label text-muted-foreground tnum">
                {boughtIn(player.playerId)}
              </span>
              <span className="text-right text-label font-semibold tnum">
                {money(player.amount)}
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
};

export default PrizePoolNightCard;
