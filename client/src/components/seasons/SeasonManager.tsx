import { useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { CalendarRange, Plus, Trash2 } from 'lucide-react';
import { useSeasons, useCreateSeason, useDeleteSeason, useUpdateSeason } from '@/hooks/useSeasons';
import { formatLocalDate } from '@/lib/dateUtils';
import { POINTS_RULES, SCORING_LABEL, proposedScoring } from '@/lib/seasonPoints';
import type { Season, SeasonScoring } from '@/types';

interface SeasonManagerProps {
  groupId: string;
  canEdit: boolean;
}

/** Switching moves every place in the season, so it asks first. */
const SwitchScoring = ({ season, groupId }: { season: Season; groupId: string }) => {
  const updateSeason = useUpdateSeason();
  const next: SeasonScoring = season.scoring === 'POINTS' ? 'MONEY' : 'POINTS';
  const by = SCORING_LABEL[next].toLowerCase();

  return (
    <AlertDialog>
      {/* Not `disabled` while it saves: that would drop the focus the closing
        * dialog has just given back. */}
      <AlertDialogTrigger asChild onClick={(e) => updateSeason.isPending && e.preventDefault()}>
        <Button
          variant="link"
          size="sm"
          className="h-11 px-0 aria-disabled:opacity-50 sm:h-auto"
          aria-disabled={updateSeason.isPending}
          aria-label={`Switch to ${by}: ${season.name}`}
        >
          Switch to {by}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="[overflow-wrap:anywhere]">
            Decide {season.name} by {by}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            This recounts the whole season.{next === 'POINTS' && ` ${POINTS_RULES}`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => updateSeason.mutate({ id: season.id, groupId, data: { scoring: next } })}
          >
            Switch to {by}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

/**
 * Define the stretches of play a group thinks in. Every season picker reads from
 * these; days outside all of them fall back to their calendar year (D-013).
 */
const SeasonManager = ({ groupId, canEdit }: SeasonManagerProps) => {
  const { data: seasons = [], isLoading } = useSeasons(groupId);
  const createSeason = useCreateSeason();
  const deleteSeason = useDeleteSeason();

  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  // Null follows the latest season's choice.
  const [pickedScoring, setPickedScoring] = useState<SeasonScoring | null>(null);
  const scoring = pickedScoring ?? proposedScoring(seasons);

  const canSubmit = name.trim().length >= 2 && !!startDate && !!endDate;

  const handleCreate = async () => {
    if (!canSubmit) return;
    await createSeason.mutateAsync(
      { groupId, name: name.trim(), startDate, endDate, scoring },
      {
        onSuccess: () => {
          setName('');
          setStartDate('');
          setEndDate('');
          setPickedScoring(null);
        },
      }
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarRange className="h-5 w-5" />
          Seasons
        </CardTitle>
        <CardDescription>
          Every calendar year is its own season and starts by itself on 1 January. Add one here only
          if you want different dates or a name of your own.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        <div className="space-y-2">
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : seasons.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No seasons yet — using calendar years.
            </p>
          ) : (
            seasons.map((season) => (
              <div
                key={season.id}
                className="flex items-center justify-between gap-3 rounded-lg border p-3"
                data-testid={`season-${season.name}`}
              >
                <div className="min-w-0">
                  <div className="font-medium truncate">{season.name}</div>
                  <div className="text-sm text-muted-foreground">
                    {formatLocalDate(season.startDate, 'MMM dd, yyyy')} –{' '}
                    {formatLocalDate(season.endDate, 'MMM dd, yyyy')}
                  </div>
                  <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
                    <span>Decided by {SCORING_LABEL[season.scoring].toLowerCase()}</span>
                    {canEdit && <SwitchScoring season={season} groupId={groupId} />}
                  </div>
                </div>
                {canEdit && (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Remove ${season.name}`}
                    onClick={() => deleteSeason.mutate({ id: season.id, groupId })}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                )}
              </div>
            ))
          )}
        </div>

        {canEdit && (
          <div className="space-y-3 border-t pt-4">
            <Label>Add a season</Label>
            <div className="grid gap-3 sm:grid-cols-3">
              <Input
                placeholder="Season 3"
                value={name}
                maxLength={40}
                onChange={(e) => setName(e.target.value)}
                aria-label="Season name"
              />
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                aria-label="Season start"
              />
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                aria-label="Season end"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="season-scoring">Decided by</Label>
              <Select
                value={scoring}
                onValueChange={(value) => setPickedScoring(value as SeasonScoring)}
              >
                <SelectTrigger
                  id="season-scoring"
                  className="sm:w-48"
                  aria-describedby="season-scoring-help"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(['POINTS', 'MONEY'] as const).map((option) => (
                    <SelectItem key={option} value={option}>
                      {SCORING_LABEL[option]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p id="season-scoring-help" className="text-xs text-muted-foreground">
                <span className="font-medium text-foreground">Points:</span> {POINTS_RULES}
              </p>
            </div>
            <Button onClick={handleCreate} disabled={!canSubmit || createSeason.isPending}>
              <Plus className="h-4 w-4 mr-2" />
              Add season
            </Button>
            <p className="text-xs text-muted-foreground">
              Both dates are included. Seasons can't overlap — a night has to belong to just one. Nights in a season
              here don't count for their calendar year.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default SeasonManager;
