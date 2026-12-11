import { describe, it, expect } from 'vitest';
import { beltStakes, deriveBeltLine } from './beltLine';
import type { BeltLineage } from '@/types';

const makeBelt = (overrides: Partial<BeltLineage['current']> = {}): BeltLineage => ({
  current: {
    playerId: 'p1',
    playerName: 'Marcus',
    fromDate: '2026-06-01',
    toDate: null,
    nightsHeld: 5,
    defenses: 3,
    takenFromPlayerName: 'Dani',
    wonByForfeit: false,
    missedInARow: 0,
    ...overrides,
  },
  history: [],
  totalTitleChanges: 1,
});

describe('deriveBeltLine', () => {
  it('returns undefined when there is no belt / no current holder', () => {
    expect(deriveBeltLine({ sessionDate: '2026-07-10', sessionPlayerIds: ['p1'], belt: null })).toBeUndefined();
    expect(
      deriveBeltLine({ sessionDate: '2026-07-10', sessionPlayerIds: ['p1'], belt: { current: null, history: [], totalTitleChanges: 0 } })
    ).toBeUndefined();
  });

  it('announces a takeover when the reign started on this session date', () => {
    const belt = makeBelt({ fromDate: '2026-07-10', takenFromPlayerName: 'Dani' });
    expect(deriveBeltLine({ sessionDate: '2026-07-10', sessionPlayerIds: ['p1'], belt })).toBe(
      'Marcus takes The Belt from Dani'
    );
  });

  it('does not claim a forfeited belt was taken at the table', () => {
    const belt = makeBelt({ fromDate: '2026-07-10', takenFromPlayerName: 'Dani', wonByForfeit: true });
    expect(deriveBeltLine({ sessionDate: '2026-07-10', sessionPlayerIds: ['p1'], belt })).toBe(
      'Marcus claims The Belt after Dani missed three nights in a row'
    );
  });

  it('announces the first champion when the reign started tonight with no prior holder', () => {
    const belt = makeBelt({ fromDate: '2026-07-10', takenFromPlayerName: null });
    expect(deriveBeltLine({ sessionDate: '2026-07-10', sessionPlayerIds: ['p1'], belt })).toBe(
      'Marcus becomes the first champion'
    );
  });

  it('announces a defense (with correct ordinal) when the holder played and reign predates this session', () => {
    const belt = makeBelt({ fromDate: '2026-06-01', defenses: 4 });
    expect(deriveBeltLine({ sessionDate: '2026-07-10', sessionPlayerIds: ['p1', 'p2'], belt })).toBe(
      'Marcus defends (4th defense)'
    );
  });

  it('formats ordinals correctly for 1st/2nd/3rd/11th', () => {
    expect(
      deriveBeltLine({ sessionDate: '2026-07-10', sessionPlayerIds: ['p1'], belt: makeBelt({ fromDate: '2026-06-01', defenses: 1 }) })
    ).toBe('Marcus defends (1st defense)');
    expect(
      deriveBeltLine({ sessionDate: '2026-07-10', sessionPlayerIds: ['p1'], belt: makeBelt({ fromDate: '2026-06-01', defenses: 2 }) })
    ).toBe('Marcus defends (2nd defense)');
    expect(
      deriveBeltLine({ sessionDate: '2026-07-10', sessionPlayerIds: ['p1'], belt: makeBelt({ fromDate: '2026-06-01', defenses: 3 }) })
    ).toBe('Marcus defends (3rd defense)');
    expect(
      deriveBeltLine({ sessionDate: '2026-07-10', sessionPlayerIds: ['p1'], belt: makeBelt({ fromDate: '2026-06-01', defenses: 11 }) })
    ).toBe('Marcus defends (11th defense)');
  });

  it('omits the line when the holder did not play and no title change happened tonight', () => {
    const belt = makeBelt({ fromDate: '2026-06-01' });
    expect(deriveBeltLine({ sessionDate: '2026-07-10', sessionPlayerIds: ['p2', 'p3'], belt })).toBeUndefined();
  });
});

describe('beltStakes', () => {
  it('states the rule while the holder is showing up', () => {
    expect(beltStakes('Marcus', 0)).toBe(
      "The belt is at stake every time Marcus plays. Three missed nights in a row and it goes to that night's biggest winner."
    );
  });

  it('counts down as the holder misses nights', () => {
    expect(beltStakes('Marcus', 1)).toBe(
      "Marcus missed the last night. Miss the next two as well and the belt goes to that night's biggest winner."
    );
    expect(beltStakes('Marcus', 2)).toBe(
      "Marcus missed the last 2 nights. Miss the next one too and the belt goes to that night's biggest winner."
    );
  });

  it('stays on the next night when nobody won the third one', () => {
    expect(beltStakes('Marcus', 3)).toBe(
      "Marcus missed the last 3 nights. Miss the next one too and the belt goes to that night's biggest winner."
    );
  });
});
