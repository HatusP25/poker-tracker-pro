import { describe, expect, it } from 'vitest';
import type { LeaderboardEntry } from '@/types';
import { rankingsToCSV } from './export';

const entry = (over: Partial<LeaderboardEntry>): LeaderboardEntry => ({
  rank: 1,
  playerId: 'a',
  playerName: 'Ana',
  totalGames: 2,
  totalBuyIn: 20,
  totalCashOut: 25,
  balance: 5,
  roi: 25,
  winRate: 50,
  avgProfit: 2.5,
  bestSession: 10,
  recentFormWinRate: 50,
  currentStreak: { type: 'win', count: 1 },
  isActive: true,
  ...over,
});

const cells = (csv: string) => csv.split('\n').map((line) => line.split(','));

describe('rankingsToCSV', () => {
  it('has the points right after the name in a points season', () => {
    const [headers, row] = cells(rankingsToCSV([entry({ points: 4.5 })]));
    expect(headers.slice(0, 4)).toEqual(['Rank', 'Player Name', 'Points', 'Games Played']);
    expect(row.slice(0, 4)).toEqual(['1', 'Ana', '4.5', '2']);
    expect(row).toHaveLength(headers.length);
  });

  it('is the file it always was without points', () => {
    const [headers, row] = cells(rankingsToCSV([entry({ points: null })]));
    expect(headers).not.toContain('Points');
    expect(row.slice(0, 3)).toEqual(['1', 'Ana', '2']);
    expect(row).toHaveLength(headers.length);
  });
});
