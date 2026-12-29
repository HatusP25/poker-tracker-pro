import { describe, it, expect } from 'vitest';
import {
  defaultPoolDates,
  isPoolFinal,
  poolDatesNote,
  poolFooter,
  poolTitle,
  poolsInWindow,
  readPoolForm,
  suggestPoolDates,
  type PoolDraft,
} from './prizePool';
import { seasonWindow, yearWindow, type SeasonPeriod } from './season';
import type { PoolRow } from '@/types';

const yearPeriod = (year: number): SeasonPeriod => ({
  value: `year:${year}`,
  label: `${year} season`,
  window: yearWindow(year),
  seasonId: null,
  year,
});

const custom = (from: string, to: string): SeasonPeriod => ({
  value: 'season:s1',
  label: 'Custom',
  window: seasonWindow({ startDate: from, endDate: to }),
  seasonId: 's1',
  year: null,
});

const pool = (from: string, to: string) => ({
  startDate: `${from}T00:00:00.000Z`,
  endDate: `${to}T23:59:59.999Z`,
});

describe('defaultPoolDates', () => {
  it('moves on to next year when the season is nearly over', () => {
    expect(defaultPoolDates(yearPeriod(2026), new Date(2026, 11, 28))).toEqual({
      startDate: '2027-01-01',
      endDate: '2027-12-31',
    });
  });

  it('keeps a season with plenty left', () => {
    expect(defaultPoolDates(yearPeriod(2027), new Date(2027, 0, 10))).toEqual({
      startDate: '2027-01-01',
      endDate: '2027-12-31',
    });
  });

  it('follows a custom season with the year after it', () => {
    const season = custom('2026-04-01', '2027-03-31');
    expect(defaultPoolDates(season, new Date(2027, 2, 15))).toEqual({
      startDate: '2027-04-01',
      endDate: '2028-03-31',
    });
  });

  it('draws the line at 60 days left, whatever the time of day', () => {
    // 1 November is 60 days before 31 December, 31 October is 61.
    expect(defaultPoolDates(yearPeriod(2027), new Date(2027, 10, 1, 0, 1)).startDate).toBe(
      '2028-01-01'
    );
    expect(defaultPoolDates(yearPeriod(2027), new Date(2027, 9, 31, 23, 59)).startDate).toBe(
      '2027-01-01'
    );
  });

  it('ends the day before the same date a year later, around a leap day', () => {
    expect(
      defaultPoolDates(custom('2027-03-01', '2028-02-28'), new Date(2028, 1, 1))
    ).toEqual({ startDate: '2028-02-29', endDate: '2029-02-28' });
    expect(
      defaultPoolDates(custom('2026-03-01', '2027-02-28'), new Date(2027, 1, 1))
    ).toEqual({ startDate: '2027-03-01', endDate: '2028-02-29' });
  });
});

describe('suggestPoolDates', () => {
  const now = new Date(2026, 11, 28);

  it('is the default when no pool is in the way', () => {
    expect(suggestPoolDates(yearPeriod(2026), now, [pool('2025-01-01', '2025-12-31')])).toEqual({
      startDate: '2027-01-01',
      endDate: '2027-12-31',
    });
  });

  it('goes past the latest pool when the default overlaps one', () => {
    const pools = [pool('2027-01-01', '2027-12-31'), pool('2028-01-01', '2028-12-31')];
    expect(suggestPoolDates(yearPeriod(2026), now, pools)).toEqual({
      startDate: '2029-01-01',
      endDate: '2029-12-31',
    });
  });
});

describe('poolsInWindow', () => {
  const y2027 = pool('2027-01-01', '2027-12-31');
  const windowOf = (from: string, to: string) => custom(from, to).window;

  it('shows a calendar-year pool in a season that starts later', () => {
    expect(poolsInWindow([y2027], windowOf('2027-01-08', '2027-12-31'))).toEqual([y2027]);
  });

  it('shows a calendar-year pool in both halves of the year', () => {
    expect(poolsInWindow([y2027], windowOf('2027-01-01', '2027-06-30'))).toEqual([y2027]);
    expect(poolsInWindow([y2027], windowOf('2027-07-01', '2027-12-31'))).toEqual([y2027]);
  });

  it('keeps a calendar-year pool to its own calendar year', () => {
    expect(poolsInWindow([y2027], yearWindow(2026))).toEqual([]);
    expect(poolsInWindow([y2027], yearWindow(2027))).toEqual([y2027]);
    expect(poolsInWindow([y2027], yearWindow(2028))).toEqual([]);
  });

  it('counts a single shared day, on either edge', () => {
    expect(poolsInWindow([y2027], windowOf('2026-07-01', '2027-01-01'))).toEqual([y2027]);
    expect(poolsInWindow([y2027], windowOf('2027-12-31', '2028-06-30'))).toEqual([y2027]);
    expect(poolsInWindow([y2027], windowOf('2026-07-01', '2026-12-31'))).toEqual([]);
    expect(poolsInWindow([y2027], windowOf('2028-01-01', '2028-06-30'))).toEqual([]);
  });

  it('shows every pool the season touches, oldest first', () => {
    const y2028 = pool('2028-01-01', '2028-12-31');
    const y2029 = pool('2029-01-01', '2029-12-31');
    const pools = [y2029, y2028, y2027];
    expect(poolsInWindow(pools, windowOf('2027-07-01', '2028-06-30'))).toEqual([y2027, y2028]);
    // The query cache owns the list.
    expect(pools).toEqual([y2029, y2028, y2027]);
  });
});

describe('poolTitle', () => {
  it('is named after the year it ends in', () => {
    const stored = (endDate: string) => ({ endDate: `${endDate}T23:59:59.999Z` });
    expect(poolTitle(stored('2027-12-31'))).toBe('2027 prize pool');
    expect(poolTitle(stored('2026-12-31'))).toBe('2026 prize pool');
  });

  it('reads the stored day, not the viewer’s', () => {
    const pool = { endDate: '2027-12-31T23:59:59.999Z' };
    const zone = process.env.TZ;
    try {
      for (const tz of ['Pacific/Kiritimati', 'America/Los_Angeles']) {
        process.env.TZ = tz;
        expect(poolTitle(pool)).toBe('2027 prize pool');
      }
    } finally {
      if (zone === undefined) delete process.env.TZ;
      else process.env.TZ = zone;
    }
  });
});

describe('poolDatesNote', () => {
  const y2027 = pool('2027-01-01', '2027-12-31');

  it('says nothing when the pool and the season are the same days', () => {
    expect(poolDatesNote(y2027, yearWindow(2027))).toBeNull();
    expect(poolDatesNote(y2027, custom('2027-01-01', '2027-12-31').window)).toBeNull();
  });

  it("gives the pool's dates when either end differs", () => {
    const note = 'Counts the nights from Jan 01, 2027 to Dec 31, 2027.';
    expect(poolDatesNote(y2027, custom('2027-01-08', '2027-12-31').window)).toBe(note);
    expect(poolDatesNote(y2027, custom('2027-01-01', '2027-06-30').window)).toBe(note);
  });
});

describe('isPoolFinal', () => {
  const p = pool('2027-01-01', '2027-12-31');

  it('is not final on the evening of the last day', () => {
    expect(isPoolFinal(p, new Date(2027, 11, 31, 21, 0))).toBe(false);
  });

  it('is final from local midnight', () => {
    expect(isPoolFinal(p, new Date(2028, 0, 1, 0, 0))).toBe(true);
  });
});

describe('readPoolForm', () => {
  const draft: PoolDraft = {
    startDate: '2027-01-01',
    endDate: '2027-12-31',
    contribution: '0.50',
    baseBuyIn: '5',
    trophyCost: '0',
    firstPct: '50',
    secondPct: '30',
    thirdPct: '20',
  };
  const errorFor = (change: Partial<PoolDraft>) => readPoolForm({ ...draft, ...change }).error;

  it('turns the typed text into what the server takes', () => {
    expect(readPoolForm(draft)).toEqual({
      data: {
        startDate: '2027-01-01',
        endDate: '2027-12-31',
        contribution: 0.5,
        baseBuyIn: 5,
        trophyCost: 0,
        firstPct: 50,
        secondPct: 30,
        thirdPct: 20,
      },
    });
  });

  it('accepts amounts that binary floats cannot hold exactly, and a one-day pool', () => {
    expect(errorFor({ contribution: '0.29', trophyCost: '1.10' })).toBeUndefined();
    expect(errorFor({ endDate: '2027-01-01' })).toBeUndefined();
  });

  it('wants both dates, in order', () => {
    expect(errorFor({ startDate: '' })).toBe('Pick a start date and an end date.');
    expect(errorFor({ endDate: '2026-12-31' })).toBe("The end date can't be before the start date.");
  });

  it('wants whole cents, and a cleared field is not zero', () => {
    expect(errorFor({ contribution: '0' })).toBe(
      '"Add" must be at least one cent, in whole cents.'
    );
    expect(errorFor({ contribution: '0.505' })).toBe(
      '"Add" must be at least one cent, in whole cents.'
    );
    expect(errorFor({ baseBuyIn: '' })).toBe(
      '"For every" must be at least one cent, in whole cents.'
    );
    expect(errorFor({ trophyCost: '' })).toBe('Trophy cost must be zero or more, in whole cents.');
    expect(errorFor({ trophyCost: '-1' })).toBe('Trophy cost must be zero or more, in whole cents.');
  });

  it('wants whole percentages adding up to 100', () => {
    const message = 'The split must be whole percentages adding up to 100.';
    expect(errorFor({ firstPct: '60' })).toBe(message);
    expect(errorFor({ firstPct: '50.5', secondPct: '29.5' })).toBe(message);
    expect(errorFor({ thirdPct: '', firstPct: '70' })).toBe(message);
  });
});

describe('poolFooter', () => {
  const short = (playerName: string, nightsShort: number): PoolRow => ({
    playerId: playerName,
    playerName,
    balance: 0,
    points: null,
    nights: 1,
    nightsShort,
    place: null,
    prize: 0,
  });

  it('is singular for the first night', () => {
    expect(poolFooter({ nights: 1, minNights: 1, short: [] })).toBe('Needs 1 of 1 night');
  });

  it('names who is short', () => {
    expect(poolFooter({ nights: 20, minNights: 7, short: [short('Pedro', 2)] })).toBe(
      'Needs 7 of 20 nights · Pedro is 2 short'
    );
  });

  it('names three and counts the rest', () => {
    const rows = ['Ana', 'Ben', 'Cal', 'Dee', 'Eve'].map((name) => short(name, 1));
    expect(poolFooter({ nights: 9, minNights: 3, short: rows.slice(0, 3) })).toBe(
      'Needs 3 of 9 nights · Ana is 1 short, Ben is 1 short, Cal is 1 short'
    );
    expect(poolFooter({ nights: 9, minNights: 3, short: rows })).toBe(
      'Needs 3 of 9 nights · Ana is 1 short, Ben is 1 short, Cal is 1 short and 2 more'
    );
  });
});
