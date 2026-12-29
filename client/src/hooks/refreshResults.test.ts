import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { refreshResults } from './refreshResults';

describe('refreshResults', () => {
  it('marks everything counted from the nights as out of date, and nothing else', async () => {
    const client = new QueryClient();
    const counted = [
      ['sessions', 'g1', undefined],
      ['sessions', 'g1', 'prize-pools'],
      ['stats', 'season-points', 's1'],
      ['insights', 'season', 'g1', 'season', 's1'],
      ['insights', 'wrapped', 'g1', null, 's1'],
      ['angles', 'group', 'g1'],
    ];
    const others = [['groups'], ['seasons', 'g1']];
    for (const key of [...counted, ...others]) client.setQueryData(key, []);

    await refreshResults(client);

    const isStale = (key: unknown[]) => client.getQueryState(key)?.isInvalidated;
    expect(counted.map(isStale)).toEqual(counted.map(() => true));
    expect(others.map(isStale)).toEqual([false, false]);
  });
});
