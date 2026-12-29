import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { usePoolStanding, usePrizePools } from '@/hooks/usePrizePool';
import { isPoolFinal, poolDatesNote, poolFooter, poolTitle, poolsInWindow } from '@/lib/prizePool';
import { formatPoints } from '@/lib/seasonPoints';
import type { DateWindow } from '@/lib/season';
import { cn } from '@/lib/utils';
import { formatMoney, moneyTextClass } from '@/lib/viz';
import type { PrizePool } from '@/types';

interface PrizePoolCardProps {
  groupId: string;
  /** The season or year on screen; a pool shows in every one it touches. */
  window: DateWindow;
  currency?: string | null;
}

const PAID_PLACES = 3;

/**
 * One pool as the server has it: what has collected and who would be paid today.
 * Nothing here is recounted or re-ranked.
 */
const PoolStandingCard = ({
  pool,
  window,
  currency,
}: { pool: PrizePool } & Pick<PrizePoolCardProps, 'window' | 'currency'>) => {
  const { data: standing } = usePoolStanding(pool.groupId, pool.id);

  if (!standing) return null;

  const datesNote = poolDatesNote(pool, window);
  const money = (value: number) => formatMoney(value, { currency, decimals: 2 });
  // Tied players share a place number, so this can be more than three rows.
  const paid = standing.ranked.filter((row) => row.place! <= PAID_PLACES);

  return (
    <Card data-testid="prize-pool-card">
      <CardHeader className="flex-row items-center justify-between gap-4 space-y-0 pb-4">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <CardTitle className="tnum">{poolTitle(pool)}</CardTitle>
          {isPoolFinal(pool, new Date()) && <Badge variant="secondary">Final</Badge>}
        </div>
        <p className="font-display text-display-4 tnum leading-none">{money(standing.total)}</p>
      </CardHeader>

      <CardContent className="space-y-4">
        {standing.nights === 0 ? (
          <p className="text-label text-muted-foreground">It starts with the first night.</p>
        ) : (
          <>
            {paid.length > 0 && (
              // One grid for all rows, so names and money line up.
              <ul className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] gap-x-3 gap-y-2.5 sm:gap-x-6">
                {paid.map((row) => (
                  <li
                    key={row.playerId}
                    className="col-span-4 grid items-baseline [grid-template-columns:subgrid]"
                  >
                    <span className="font-display text-label font-bold text-muted-foreground tnum">
                      {row.place}
                    </span>
                    <span className="truncate text-label font-semibold">{row.playerName}</span>
                    <span className="flex flex-col items-end text-right text-label tnum">
                      {row.points !== null && (
                        <span className="font-display font-bold">{formatPoints(row.points)}</span>
                      )}
                      <span
                        className={cn(
                          row.points !== null && 'text-label-sm',
                          moneyTextClass(row.balance)
                        )}
                      >
                        {formatMoney(row.balance, {
                          currency,
                          signed: true,
                          // Cents decide the places, so they show when there are any.
                          decimals: Number.isInteger(row.balance) ? 0 : 2,
                        })}
                      </span>
                    </span>
                    <span className="text-right font-display text-label font-bold tnum">
                      {money(row.prize)}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="border-t pt-3">
              <h4 id={`put-in-${pool.id}`} className="eyebrow">
                Who put it in
              </h4>
              <ul
                aria-labelledby={`put-in-${pool.id}`}
                className="mt-2.5 grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-4 gap-y-2"
              >
                {standing.contributions.map((row) => (
                  <li
                    key={row.playerId}
                    className="col-span-3 grid items-baseline [grid-template-columns:subgrid]"
                  >
                    <span className="truncate text-label font-semibold">{row.playerName}</span>
                    <span className="text-right text-label text-muted-foreground tnum">
                      {formatMoney(row.boughtIn, {
                        currency,
                        decimals: Number.isInteger(row.boughtIn) ? 0 : 2,
                      })}{' '}
                      in
                    </span>
                    <span className="text-right font-display text-label font-bold tnum">
                      {money(row.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-1 border-t pt-3 text-label-sm text-muted-foreground tnum">
              <p>{poolFooter(standing)}</p>
              {datesNote && <p>{datesNote}</p>}
              <p>Regulars only, so this can differ from the podium.</p>
              {(pool.trophyCost > 0 || standing.unassigned > 0) && (
                <p>
                  {[
                    pool.trophyCost > 0 && `${money(pool.trophyCost)} trophy`,
                    standing.unassigned > 0 && `${money(standing.unassigned)} unassigned`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
};

/** The pools that touch the window. A group with none sees nothing. */
const PrizePoolCard = ({ groupId, window, currency }: PrizePoolCardProps) => {
  const { data: pools = [] } = usePrizePools(groupId);

  return (
    <>
      {poolsInWindow(pools, window).map((pool) => (
        <PoolStandingCard key={pool.id} pool={pool} window={window} currency={currency} />
      ))}
    </>
  );
};

export default PrizePoolCard;
