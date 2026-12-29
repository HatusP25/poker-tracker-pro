import { describe, expect, it } from 'vitest';
import type { Season, SeasonPoints } from '@/types';
import { formatChampionFigure, formatNightPoints, formatPoints, huntedOn, proposedScoring } from './seasonPoints';

describe('formatPoints', () => {
  it.each([
    [34, '34 pts'],
    [4.5, '4.5 pts'],
    [1, '1 pt'],
    [0, '0 pts'],
    [0.5, '0.5 pts'],
    [1204.5, '1,204.5 pts'],
  ])('%s reads as %s', (value, text) => {
    expect(formatPoints(value)).toBe(text);
  });
});

describe('proposedScoring', () => {
  const season = (startDate: string, scoring: Season['scoring']) => ({ startDate, scoring });

  it('copies the season that starts last, whatever order they come in', () => {
    expect(
      proposedScoring([
        season('2025-01-01T00:00:00.000Z', 'MONEY'),
        season('2027-01-01T00:00:00.000Z', 'POINTS'),
        season('2026-01-01T00:00:00.000Z', 'MONEY'),
      ])
    ).toBe('POINTS');
  });

  it('is money for a group with no seasons', () => {
    expect(proposedScoring([])).toBe('MONEY');
  });
});

describe('formatChampionFigure', () => {
  const champion = { playerId: 'a', playerName: 'Ana', value: 34 };

  it('is points in a points season and signed money otherwise', () => {
    expect(formatChampionFigure({ scoring: 'POINTS', champion }, 'USD')).toBe('34 pts');
    expect(formatChampionFigure({ scoring: 'MONEY', champion }, 'USD')).toBe('+$34');
  });
});

describe('formatNightPoints', () => {
  const night = (placePoints: number, huntPoints: number) => ({
    playerId: 'a', placePoints, huntPoints, points: placePoints + huntPoints,
  });

  it('shows the hunt point apart from the place', () => {
    expect(formatNightPoints(night(5, 0))).toBe('5 pts');
    expect(formatNightPoints(night(1, 0))).toBe('1 pt');
    expect(formatNightPoints(night(4, 1))).toBe('4 + 1 hunt');
    expect(formatNightPoints(night(4.5, 1))).toBe('4.5 + 1 hunt');
  });
});

describe('huntedOn', () => {
  const at = (id: string, day: string, createdAt = '2027-01-01T20:00:00.000Z') => ({
    id, date: `${day}T00:00:00.000Z`, createdAt,
  });
  const tonight = {
    ...at('tonight', '2027-04-10'),
    entries: [{ playerId: 'ana' }, { playerId: 'bo' }],
  };
  const row = { points: 34, huntPoints: 0, nightsWon: 5, balance: 10, nights: 10, isActive: true };
  const points = (over: Partial<SeasonPoints> = {}): SeasonPoints => ({
    seasonId: 's',
    nights: [{ sessionId: 'last', huntedId: null, players: [], order: [] }],
    table: [{ playerId: 'ana', playerName: 'Ana', ...row }],
    hunted: { playerId: 'ana', playerName: 'Ana', points: 34 },
    ...over,
  });
  const sessions = [at('last', '2027-04-03'), tonight];

  it('is the leader when they are at the table', () => {
    expect(huntedOn(tonight, points(), sessions)).toEqual({ playerId: 'ana', playerName: 'Ana', points: 34 });
  });

  it('is nobody without points, a leader, or the leader at the table', () => {
    expect(huntedOn(tonight, undefined, sessions)).toBeNull();
    expect(huntedOn(tonight, points({ hunted: null }), sessions)).toBeNull();
    expect(huntedOn({ ...tonight, entries: [{ playerId: 'bo' }] }, points(), sessions)).toBeNull();
  });

  it('is nobody when the leader was deactivated', () => {
    const table = [{ playerId: 'ana', playerName: 'Ana', ...row, isActive: false }];
    expect(huntedOn(tonight, points({ table }), sessions)).toBeNull();
  });

  it('is nobody once a later night has been counted', () => {
    expect(huntedOn(tonight, points(), [at('last', '2027-04-11')])).toBeNull();
    // The same day: whichever was created first comes first, as on the server.
    expect(huntedOn(tonight, points(), [at('last', '2027-04-10', '2027-01-01T21:00:00.000Z')])).toBeNull();
    expect(huntedOn(tonight, points(), [at('last', '2027-04-10', '2027-01-01T19:00:00.000Z')])).not.toBeNull();
  });

  it('is nobody while the last counted night is unknown', () => {
    expect(huntedOn(tonight, points(), undefined)).toBeNull();
    expect(huntedOn(tonight, points(), [])).toBeNull();
  });
});
