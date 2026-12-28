import { cn } from '@/lib/utils';
import type { Street, StreetOdds } from '@/lib/odds/equity';
import { formatShare } from '@/lib/odds/verdict';

export const STREET_LABELS: Record<Street, string> = {
  preflop: 'Pre-flop',
  flop: 'Flop',
  turn: 'Turn',
  river: 'River',
};

interface StreetTableProps {
  streets: StreetOdds[];
  /** In the same order as each street's players. */
  names: string[];
}

/** How the hand swung. The favourite on each street is the bright one. */
const StreetTable = ({ streets, names }: StreetTableProps) => (
  <table className="w-full text-label tnum" data-testid="street-table">
    <caption className="eyebrow pb-2 text-left">Street by street</caption>
    <thead>
      <tr className="text-muted-foreground">
        <th scope="col" className="sr-only">Player</th>
        {streets.map(({ street }) => (
          <th key={street} scope="col" className="pb-1 text-right font-medium">{STREET_LABELS[street]}</th>
        ))}
      </tr>
    </thead>
    <tbody>
      {names.map((name, i) => (
        <tr key={i} className="border-t">
          <th scope="row" className="max-w-0 truncate py-2 pr-2 text-left font-medium" style={{ width: '28%' }}>
            {name}
          </th>
          {streets.map(({ street, players }) => {
            const best = Math.max(...players.map((p) => p.share));
            return (
              <td
                key={street}
                className={cn('py-2 text-right', players[i].share === best ? 'font-semibold' : 'text-muted-foreground')}
              >
                {formatShare(players[i].share)}
              </td>
            );
          })}
        </tr>
      ))}
    </tbody>
  </table>
);

export default StreetTable;
