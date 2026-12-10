import { describe, it, expect } from 'vitest';
import type { WrappedPlayer, WrappedResponse } from '@/types';
import { chipLabel, raceCut, groupSlides, personalSlides, stackHeights, type ShowContext } from './slides';
import { firstName, ordinal, personaCopy, plural } from './copy';

const player = (playerId: string, rank: number, over: Partial<WrappedPlayer> = {}): WrappedPlayer => ({
  playerId, name: playerId.toUpperCase(), nickname: null, rank, nights: 4, wins: 2, losses: 2,
  profit: 30 - rank * 10, rebuys: 1, longestWinStreak: 1, longestLossStreak: 1,
  results: [5, -5, null, 0], bestNight: null, worstNight: null, nemesis: null, favourite: null,
  persona: { id: 'regular', value: 4 }, ...over,
});

const data = (over: Partial<WrappedResponse> = {}): WrappedResponse => ({
  group: { id: 'g', name: 'Friday', currency: 'USD' },
  periods: [], period: { kind: 'year', id: '2026', label: '2026' },
  totals: { nights: 4, pot: 400, rebuys: 3, seats: 12, players: 3 },
  firstNight: null, lastNight: null,
  months: [{ month: '2026-01', nights: 3 }, { month: '2026-02', nights: 1 }],
  biggestPot: null, rebuyKing: null,
  race: { dates: [], series: [], leaders: [], leadChanges: 0 },
  bestNight: null, worstNight: null, hotStreak: null, coldStreak: null, rivalry: null, belt: null,
  championId: 'a', players: [player('a', 1), player('b', 2), player('c', 3)], ...over,
});

const ctx = (d: WrappedResponse): ShowContext => ({
  data: d, color: (id) => `color-${id}`, money: (v) => `$${v}`,
});
const ids = (d: WrappedResponse) => groupSlides(ctx(d)).map((s) => s.id);

describe('groupSlides', () => {
  it('opens on the intro, ends on the finale, and waits at both', () => {
    const slides = groupSlides(ctx(data()));
    expect(slides[0]).toMatchObject({ id: 'intro', seconds: null });
    expect(slides[slides.length - 1]).toMatchObject({ id: 'finale', seconds: null });
  });

  it('leaves out every slide it has nothing to say on', () => {
    expect(ids(data())).toEqual(['intro', 'nights', 'pot', 'race', 'champion', 'deck', 'finale']);
  });

  it('plays the full running order when everything happened', () => {
    const fact = { playerId: 'a', sessionId: 's', date: '2026-01-01', value: 5 };
    expect(
      ids(
        data({
          rebuyKing: { playerId: 'b', value: 3 }, bestNight: fact, worstNight: fact,
          hotStreak: { playerId: 'a', count: 3 },
          rivalry: { aId: 'a', bId: 'b', aAhead: 2, bAhead: 2, shared: 4 },
          belt: { holderId: 'a', nightsHeld: 1, defenses: 0, titleChanges: 1 },
        })
      )
    ).toEqual([
      'intro', 'nights', 'pot', 'rebuys', 'best', 'worst', 'streaks', 'rivalry', 'belt', 'race',
      'champion', 'deck', 'finale',
    ]);
  });

  it('skips the belt when its holder has no part in this period', () => {
    const belt = { holderId: 'gone', nightsHeld: 1, defenses: 0, titleChanges: 0 };
    expect(ids(data({ belt }))).not.toContain('belt');
  });

  it('never gives away the champion before the reveal', () => {
    const champion = groupSlides(ctx(data())).find((s) => s.id === 'champion')!;
    const early = JSON.stringify(champion.cues.slice(0, -1));
    expect(early).not.toContain('"A"');
    expect(early).not.toContain('color-a');
    expect(JSON.stringify(champion.cues[champion.cues.length - 1])).toContain('"A"');
  });

  it('keeps cues in order and inside the slide', () => {
    for (const s of groupSlides(ctx(data()))) {
      const times = s.cues.map((c) => c.at);
      expect([...times].sort((a, b) => a - b)).toEqual(times);
      if (s.seconds !== null) expect(Math.max(...times)).toBeLessThan(s.seconds);
    }
  });

  it('survives a two-player group', () => {
    const d = data({ players: [player('a', 1), player('b', 2)] });
    expect(ids(d)).toContain('champion');
  });
});

describe('personalSlides', () => {
  it('is shorter than the group show and waits on the card', () => {
    const slides = personalSlides(ctx(data()), 'b');
    expect(slides.map((s) => s.id)).toEqual(['you-intro', 'you-nights', 'you-money', 'you-card']);
    expect(slides[slides.length - 1].seconds).toBeNull();
  });

  it('gives every night of the year a chip, missed ones included', () => {
    const nights = personalSlides(ctx(data()), 'b').find((s) => s.id === 'you-nights')!;
    const f = nights.cues[0].scene!.formation;
    expect(f.kind === 'rows' && f.rows.flat()).toHaveLength(4);
    expect(f.kind === 'rows' && f.rows.flat()[2]).toBeNull();
  });
});

describe('helpers', () => {
  it('scales small counts up to whole multiples', () => {
    expect(stackHeights([3, 1, 0], 26)).toEqual({ chips: [24, 8, 0], unit: 8 });
  });
  it('scales big values down, but never to nothing', () => {
    expect(stackHeights([1000, 1], 26)).toEqual({ chips: [26, 1], unit: 1 });
    expect(stackHeights([0, 0])).toEqual({ chips: [0, 0], unit: 1 });
  });
  it('stops the race before its last night, however short the year', () => {
    for (let n = 4; n < 60; n++) {
      expect(raceCut(n)).toBeGreaterThanOrEqual(3);
      expect(raceCut(n)).toBeLessThan(n);
    }
  });
  it('spells only what fits', () => {
    expect(chipLabel('2026')).toBe('2026');
    expect(chipLabel('The Long Winter')).toBe('WRAPPED');
    expect(firstName('Maria Fernanda')).toBe('Maria');
  });
  it('counts and ranks in English', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 103].map(ordinal)).toEqual(
      ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '103rd']
    );
    expect(plural(1, 'night')).toBe('1 night');
    expect(plural(1200, 'night')).toBe('1,200 nights');
  });
  it('words a persona from its facts', () => {
    const money = (v: number) => `$${v}`;
    expect(personaCopy({ id: 'ghost', value: 2, value2: 10 }, money).line).toBe('Sighted on 2 of 10 nights');
    expect(personaCopy({ id: 'sponsor', value: -80 }, money).line).toBe('Donated $80 to the cause');
  });
});
