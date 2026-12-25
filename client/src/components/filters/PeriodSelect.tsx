import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ALL_TIME } from '@/hooks/useSeasonScope';
import { cn } from '@/lib/utils';
import type { SeasonPeriod } from '@/lib/season';

/**
 * Which stretch of play a page is showing: a season, or a plain range. One
 * control for both, because they answer the same question. Seasons lead — the
 * current one is every page's default (D-013).
 */

export interface PeriodRange {
  value: string;
  label: string;
}

const ALL_TIME_ONLY: readonly PeriodRange[] = [{ value: ALL_TIME, label: 'All time' }];

interface PeriodSelectProps {
  value: string;
  onChange: (value: string) => void;
  periods: readonly SeasonPeriod[];
  ranges?: readonly PeriodRange[];
  className?: string;
}

const PeriodSelect = ({
  value,
  onChange,
  periods,
  ranges = ALL_TIME_ONLY,
  className,
}: PeriodSelectProps) => (
  <Select value={value} onValueChange={onChange}>
    <SelectTrigger aria-label="Season" className={cn('h-9 w-[9.5rem] shrink-0', className)}>
      <SelectValue />
    </SelectTrigger>
    <SelectContent>
      <SelectGroup>
        <SelectLabel>Seasons</SelectLabel>
        {periods.map((period) => (
          <SelectItem key={period.value} value={period.value}>
            {period.label}
          </SelectItem>
        ))}
      </SelectGroup>
      <SelectGroup>
        <SelectLabel>Range</SelectLabel>
        {ranges.map((range) => (
          <SelectItem key={range.value} value={range.value}>
            {range.label}
          </SelectItem>
        ))}
      </SelectGroup>
    </SelectContent>
  </Select>
);

export default PeriodSelect;
