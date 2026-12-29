import { describe, expect, it } from 'vitest';
import type { Season } from '@/types';
import { formatChampionFigure, formatPoints, proposedScoring } from './seasonPoints';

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
