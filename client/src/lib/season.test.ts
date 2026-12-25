import { describe, it, expect } from 'vitest';
import {
  currentPeriod,
  inWindow,
  latestPlayedPeriod,
  listPeriods,
  pointsInWindow,
  toDateParam,
} from './season';
import type { Season } from '@/types';

const season = (id: string, name: string, from: string, to: string): Season => ({
  id,
  groupId: 'g1',
  name,
  startDate: `${from}T00:00:00.000Z`,
  endDate: `${to}T23:59:59.999Z`,
  createdAt: '',
  updatedAt: '',
});

const night = (day: string, extra: { status?: string; deletedAt?: string | null } = {}) => ({
  date: `${day}T00:00:00.000Z`,
  ...extra,
});

describe('currentPeriod', () => {
  it('turns over at local midnight on New Year', () => {
    expect(currentPeriod([], new Date(2026, 11, 31, 23, 59)).value).toBe('year:2026');
    expect(currentPeriod([], new Date(2027, 0, 1, 0, 0)).value).toBe('year:2027');
  });

  it('prefers a group-defined season covering today, including across New Year', () => {
    const winter = season('s1', 'Winter', '2026-10-01', '2027-03-31');
    expect(currentPeriod([winter], new Date(2027, 0, 1)).label).toBe('Winter');
    expect(currentPeriod([winter], new Date(2027, 2, 31, 23, 0)).label).toBe('Winter');
    expect(currentPeriod([winter], new Date(2027, 3, 1)).value).toBe('year:2027');
  });

  it('survives seasons that have not loaded', () => {
    expect(currentPeriod(undefined, new Date(2027, 5, 1)).label).toBe('2027 season');
  });
});

describe('inWindow', () => {
  const { window } = currentPeriod([], new Date(2027, 5, 1));

  it('puts New Year’s Eve in the old year and 1 January in the new one', () => {
    expect(inWindow('2026-12-31T00:00:00.000Z', window)).toBe(false);
    expect(inWindow('2027-01-01T00:00:00.000Z', window)).toBe(true);
    expect(inWindow('2027-12-31T00:00:00.000Z', window)).toBe(true);
    expect(inWindow('2028-01-01T00:00:00.000Z', window)).toBe(false);
  });
});

describe('listPeriods', () => {
  const now = new Date(2027, 0, 2);

  it('lists the current season even before its first night, then past years with nights', () => {
    const periods = listPeriods([], [night('2026-05-01'), night('2024-05-01')], now);
    expect(periods.map((p) => p.value)).toEqual(['year:2027', 'year:2026', 'year:2024']);
  });

  it('leaves out a year whose nights all belong to custom seasons', () => {
    const y2026 = season('s1', 'The First Year', '2026-01-01', '2026-12-31');
    expect(listPeriods([y2026], [night('2026-05-01')], now).map((p) => p.label)).toEqual([
      '2027 season',
      'The First Year',
    ]);
  });
});

describe('latestPlayedPeriod', () => {
  it('stays on last season until the new one has a completed night', () => {
    const now = new Date(2027, 0, 2);
    const old = [night('2026-05-01')];
    const pick = (sessions: ReturnType<typeof night>[]) =>
      latestPlayedPeriod(listPeriods([], sessions, now), sessions)?.value;

    expect(pick(old)).toBe('year:2026');
    expect(pick([...old, night('2027-01-02', { status: 'IN_PROGRESS' })])).toBe('year:2026');
    expect(pick([...old, night('2027-01-02')])).toBe('year:2027');
    expect(pick([])).toBeUndefined();
  });
});

describe('pointsInWindow', () => {
  it('restarts the running total at zero for the season', () => {
    const { window } = currentPeriod([], new Date(2027, 5, 1));
    const points = [
      { date: '2026-12-31T00:00:00.000Z', sessionProfit: 50, cumulativeProfit: 50 },
      { date: '2027-01-08T00:00:00.000Z', sessionProfit: -10, cumulativeProfit: 40 },
      { date: '2027-01-15T00:00:00.000Z', sessionProfit: 25, cumulativeProfit: 65 },
    ];
    expect(pointsInWindow(points, window).map((p) => p.cumulativeProfit)).toEqual([-10, 15]);
    expect(pointsInWindow(points, { start: null, end: null })).toEqual(points);
  });
});

describe('toDateParam', () => {
  it('writes the local calendar day', () => {
    expect(toDateParam(new Date(2027, 11, 31, 23, 59, 59))).toBe('2027-12-31');
    expect(toDateParam(null)).toBeUndefined();
  });
});
