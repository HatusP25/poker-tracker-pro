import { useState, type FormEvent, type InputHTMLAttributes } from 'react';
import { Pencil, PiggyBank, Plus, Trash2 } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { countSessionsInWindow } from '@/components/standings/standingsRules';
import { useGroup } from '@/hooks/useGroups';
import {
  useCreatePrizePool,
  useDeletePrizePool,
  usePrizePools,
  useUpdatePrizePool,
} from '@/hooks/usePrizePool';
import { useSeasons } from '@/hooks/useSeasons';
import { useSessionsByGroup } from '@/hooks/useSessions';
import { formatLocalDate, parseLocalDate } from '@/lib/dateUtils';
import { readPoolForm, suggestPoolDates, type PoolDraft } from '@/lib/prizePool';
import { currentPeriod, seasonWindow } from '@/lib/season';
import { formatMoney } from '@/lib/viz';
import type { PrizePool } from '@/types';

interface PrizePoolManagerProps {
  groupId: string;
  canEdit: boolean;
}

const poolName = (pool: PrizePool) =>
  `${parseLocalDate(pool.startDate).getFullYear()} prize pool`;

const draftOf = (pool: PrizePool): PoolDraft => ({
  startDate: pool.startDate.slice(0, 10),
  endDate: pool.endDate.slice(0, 10),
  contribution: pool.contribution.toFixed(2),
  baseBuyIn: String(pool.baseBuyIn),
  trophyCost: String(pool.trophyCost),
  firstPct: String(pool.firstPct),
  secondPct: String(pool.secondPct),
  thirdPct: String(pool.thirdPct),
});

const Field = ({
  name,
  label,
  help,
  ...input
}: {
  name: keyof PoolDraft;
  label: string;
  help?: string;
} & InputHTMLAttributes<HTMLInputElement>) => (
  <div className="min-w-0 space-y-1.5">
    <Label htmlFor={`pool-${name}`}>{label}</Label>
    <Input
      id={`pool-${name}`}
      className="tnum"
      aria-describedby={help ? `pool-${name}-help` : undefined}
      {...input}
    />
    {help && (
      <p id={`pool-${name}-help`} className="text-xs text-muted-foreground">
        {help}
      </p>
    )}
  </div>
);

/**
 * The yearly prize pool's settings, one pool per year. Only the settings are
 * kept; the server recounts the money from the saved nights.
 */
const PrizePoolManager = ({ groupId, canEdit }: PrizePoolManagerProps) => {
  const { data: loadedPools, isLoading } = usePrizePools(groupId);
  const pools = loadedPools ?? [];
  const { data: seasons } = useSeasons(groupId);
  const { data: sessions } = useSessionsByGroup(groupId);
  // The group kept in context can be stale; this is the server's copy.
  const { data: group } = useGroup(groupId);

  const createPool = useCreatePrizePool(groupId);
  const updatePool = useUpdatePrizePool(groupId);
  const deletePool = useDeletePrizePool(groupId);

  const [editingId, setEditingId] = useState<string | null>(null);
  // Only what has been typed, so the suggestions keep up with what loads later.
  const [typed, setTyped] = useState<Partial<PoolDraft>>({});
  const [submitted, setSubmitted] = useState(false);

  const editing = pools.find((pool) => pool.id === editingId);
  const now = new Date();
  const draft: PoolDraft = {
    ...(editing
      ? draftOf(editing)
      : {
          // Without the list, a suggestion could land on a pool nobody can see here.
          ...(loadedPools
            ? suggestPoolDates(currentPeriod(seasons, now), now, loadedPools)
            : { startDate: '', endDate: '' }),
          contribution: '0.50',
          baseBuyIn: group ? String(group.defaultBuyIn) : '',
          trophyCost: '0',
          firstPct: '50',
          secondPct: '30',
          thirdPct: '20',
        }),
    ...typed,
  };
  const form = readPoolForm(draft);

  const pastNights =
    draft.startDate && draft.endDate
      ? countSessionsInWindow(sessions, seasonWindow(draft))
      : 0;

  const startOver = (poolId: string | null) => {
    setEditingId(poolId);
    setTyped({});
    setSubmitted(false);
  };

  const bind = (name: keyof PoolDraft) => ({
    name,
    value: draft[name],
    onChange: (e: { target: { value: string } }) =>
      setTyped((current) => ({ ...current, [name]: e.target.value })),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (!form.data) return;
    const done = { onSuccess: () => startOver(null) };
    if (editing) updatePool.mutate({ id: editing.id, data: form.data }, done);
    else createPool.mutate(form.data, done);
  };

  const money = (value: number) =>
    formatMoney(value, { currency: group?.currency, decimals: 2 });

  return (
    <Card data-testid="prize-pool-settings">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <PiggyBank className="h-5 w-5" />
          Prize pool
        </CardTitle>
        <CardDescription>
          Money bought in adds a little to a yearly pot, paid on top of it. At the end of the year the
          pot pays first, second and third.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : !loadedPools ? (
          <p role="alert" className="text-sm text-destructive">
            The prize pools couldn't be loaded. Reload the page to try again.
          </p>
        ) : pools.length === 0 ? (
          <p className="text-sm text-muted-foreground">No prize pool yet.</p>
        ) : (
          <ul className="space-y-2">
            {pools.map((pool) => (
              <li
                key={pool.id}
                className="flex items-center justify-between gap-2 rounded-lg border p-3"
              >
                <div className="min-w-0">
                  <div className="font-medium tnum">{poolName(pool)}</div>
                  <div className="text-sm text-muted-foreground tnum">
                    {/* A narrow screen breaks between the dates, not inside one. */}
                    <span className="whitespace-nowrap">
                      {formatLocalDate(pool.startDate, 'MMM dd, yyyy')} –
                    </span>{' '}
                    <span className="whitespace-nowrap">
                      {formatLocalDate(pool.endDate, 'MMM dd, yyyy')}
                    </span>
                  </div>
                  <div className="text-sm text-muted-foreground tnum">
                    {money(pool.contribution)} for every{' '}
                    {formatMoney(pool.baseBuyIn, {
                      currency: group?.currency,
                      decimals: Number.isInteger(pool.baseBuyIn) ? 0 : 2,
                    })}{' '}
                    · {pool.firstPct}/{pool.secondPct}/{pool.thirdPct}
                    {pool.trophyCost > 0 && ` · ${money(pool.trophyCost)} trophy`}
                  </div>
                </div>
                {canEdit && (
                  <div className="flex shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Edit the ${poolName(pool)}`}
                      onClick={() => startOver(pool.id)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="sm" aria-label={`Delete the ${poolName(pool)}`}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete the {poolName(pool)}?</AlertDialogTitle>
                          <AlertDialogDescription>
                            Its settings are removed, and the pool no longer shows on Standings or on
                            its nights. Saved nights are not affected.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => {
                              if (pool.id === editingId) startOver(null);
                              deletePool.mutate(pool.id);
                            }}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          >
                            Delete pool
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        {canEdit && (
          // The browser's own bubbles are off: readPoolForm says what is wrong.
          <form className="space-y-4 border-t pt-4" onSubmit={handleSubmit} noValidate>
            <h3 className="text-sm font-medium">
              {editing ? `Edit the ${poolName(editing)}` : 'Add a prize pool'}
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Starts" type="date" {...bind('startDate')} />
              <Field label="Ends" type="date" {...bind('endDate')} />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Add" type="number" step="0.01" min="0.01" {...bind('contribution')} />
              <Field
                label="For every"
                help="Bought in on the night, rebuys included. Part of one counts as a whole one."
                type="number"
                step="0.01"
                min="0.01"
                {...bind('baseBuyIn')}
              />
              <Field label="Trophy cost" type="number" step="0.01" min="0" {...bind('trophyCost')} />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Field label="1st place %" type="number" step="1" min="0" {...bind('firstPct')} />
              <Field label="2nd place %" type="number" step="1" min="0" {...bind('secondPct')} />
              <Field label="3rd place %" type="number" step="1" min="0" {...bind('thirdPct')} />
            </div>

            {pastNights > 0 && (
              <p className="text-sm tnum">
                {pastNights} {pastNights === 1 ? 'night' : 'nights'} already played will count.
              </p>
            )}
            {editing && (
              <p className="text-sm text-muted-foreground">
                Changing this recalculates the whole pool.
              </p>
            )}
            {submitted && form.error && (
              <p role="alert" className="text-sm text-destructive">
                {form.error}
              </p>
            )}

            <div className="flex flex-wrap gap-3">
              <Button type="submit" disabled={createPool.isPending || updatePool.isPending}>
                {editing ? (
                  'Save pool'
                ) : (
                  <>
                    <Plus className="mr-2 h-4 w-4" />
                    Add prize pool
                  </>
                )}
              </Button>
              {editing && (
                <Button type="button" variant="outline" onClick={() => startOver(null)}>
                  Cancel
                </Button>
              )}
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
};

export default PrizePoolManager;
