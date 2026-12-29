import { describe, it, expect } from 'vitest';
import type { WrappedPlayer, WrappedResponse } from '@/types';
import { band, chipLabel, gridTiming, groupSlides, personalSlides, podiumBeats, stackHeights, type ShowContext } from './slides';
import { BAR } from './scenes';
import { firstName, ordinal, personaCopy, plural } from './copy';

const player = (playerId: string, rank: number, over: Partial<WrappedPlayer> = {}): WrappedPlayer => ({
  playerId, name: playerId.toUpperCase(), nickname: null, rank, nights: 4, wins: 2, losses: 2,
  profit: 30 - rank * 10, points: null, rebuys: 1, longestWinStreak: 1, longestLossStreak: 1,
  results: [5, -5, null, 0], bestNight: null, worstNight: null, nemesis: null, favourite: null,
  persona: { id: 'regular', value: 4 }, ...over,
});

const data = (over: Partial<WrappedResponse> = {}): WrappedResponse => ({
  group: { id: 'g', name: 'Friday', currency: 'USD' },
  periods: [], period: { kind: 'year', id: '2026', label: '2026' },
  totals: { nights: 4, pot: 400, rebuys: 3, seats: 12, players: 3, take: 0 },
  firstNight: null, lastNight: null,
  months: [{ month: '2026-01', nights: 3 }, { month: '2026-02', nights: 1 }],
  biggestPot: null, rebuyKing: null,
  race: { dates: ['2026-01-01', '2026-01-08', '2026-01-15', '2026-01-22'], series: [], leaders: ['a', 'a', 'a', 'a'], leadChanges: 0 },
  bestNight: null, worstNight: null, worstTies: [], hotStreak: null, coldStreak: null, rivalry: null, belt: null,
  scoring: 'MONEY', championId: 'a', championIds: ['a'], players: [player('a', 1), player('b', 2), player('c', 3)], ...over,
});

const ctx = (d: WrappedResponse): ShowContext => ({
  data: d, color: (id) => `color-${id}`, money: (v) => `$${v}`,
  big: true, seatsUrl: 'https://x.test/w/g', thisYear: 2026,
});
const ids = (d: WrappedResponse) => groupSlides(ctx(d)).map((s) => s.id);
/** The running order with everybody's charges folded into one entry. */
const order = (d: WrappedResponse) => ids(d).filter((id, i, all) => id !== all[i - 1]);

describe('groupSlides', () => {
  it('opens on the intro, ends on the finale, and waits at both', () => {
    const slides = groupSlides(ctx(data()));
    expect(slides[0]).toMatchObject({ id: 'intro', seconds: null });
    expect(slides[slides.length - 1]).toMatchObject({ id: 'finale', seconds: null });
  });

  it('leaves out every slide it has nothing to say on', () => {
    expect(order(data())).toEqual([
      'intro', 'nights', 'year', 'pot', 'champion', 'flashback', 'shot', 'charges', 'roast', 'take', 'deck', 'credits', 'finale',
    ]);
  });

  it('plays the full running order when everything happened', () => {
    const fact = { playerId: 'a', sessionId: 's', date: '2026-01-01', value: 5, buyIn: 20, rebuys: 0 };
    expect(
      order(
        data({
          rebuyKing: { playerId: 'b', value: 6 }, totals: { ...data().totals, rebuys: 9 },
          bestNight: fact, worstNight: fact, hotStreak: { playerId: 'a', count: 3 },
          rivalry: { aId: 'a', bId: 'b', aAhead: 2, bAhead: 2, shared: 4 },
          belt: { holderId: 'a', nightsHeld: 1, defenses: 0, titleChanges: 1 },
        })
      )
    ).toEqual([
      'intro', 'nights', 'year', 'pot', 'rebuys', 'best', 'point', 'worst', 'rivalry', 'belt',
      'champion', 'flashback', 'shot', 'charges', 'roast', 'take', 'deck', 'credits', 'finale',
    ]);
  });

  it('skips the belt when its holder has no part in this period', () => {
    const belt = { holderId: 'gone', nightsHeld: 1, defenses: 0, titleChanges: 0 };
    expect(ids(data({ belt }))).not.toContain('belt');
  });

  it('keeps the champion out of the dark until the lights come on', () => {
    const champion = groupSlides(ctx(data())).find((s) => s.id === 'champion')!;
    const last = champion.cues[champion.cues.length - 1];
    const early = JSON.stringify(champion.cues.slice(0, -1));
    expect(early).not.toContain('"A"');
    expect(early).not.toContain('color-a');
    expect(champion.cues[0]).toMatchObject({ light: 0, music: 'hush' });
    expect(last).toMatchObject({ light: 1, music: 'hit' });
    expect(JSON.stringify(last)).toContain('"A"');
  });

  it('reads everyone their charges, but only after the champion is out', () => {
    const slides = groupSlides(ctx(data()));
    const roasted = slides.filter((s) => s.id === 'roast');
    expect(roasted.map((s) => s.playerId).sort()).toEqual(['a', 'b', 'c']);
    const at = (id: string) => slides.findIndex((s) => s.id === id);
    expect(at('charges')).toBeGreaterThan(at('champion'));
    for (const s of roasted) expect(s.cues.some((c) => c.sound === 'stamp' && c.release)).toBe(true);
  });

  it('never claims a lone champion when the top is tied', () => {
    const d = data({ championIds: ['a', 'b'], players: [player('a', 1), player('b', 1), player('c', 3)] });
    expect(ids(d)).not.toContain('flashback');
    expect(ids(d)).not.toContain('shot');
    expect(JSON.stringify(groupSlides(ctx(d)))).toContain('A TIE');
  });

  it('leaves out what only a big screen can do', () => {
    const slides = groupSlides({ ...ctx(data()), big: false });
    expect(slides.map((s) => s.id)).not.toContain('shot');
    expect(JSON.stringify(slides)).not.toContain('"qr"');
  });

  it('only promises January to the year that is ending', () => {
    const roll = (thisYear: number) =>
      groupSlides({ ...ctx(data()), thisYear }).find((s) => s.id === 'credits')!.cues.length;
    expect(roll(2026)).toBe(2);
    expect(roll(2027)).toBe(1);
  });

  it('keeps cues in order and inside the slide', () => {
    for (const s of groupSlides(ctx(data()))) {
      const times = s.cues.map((c) => c.at);
      expect([...times].sort((a, b) => a - b)).toEqual(times);
      if (s.seconds !== null) expect(Math.max(0, ...times)).toBeLessThan(s.seconds);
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
    expect(slides.map((s) => s.id)).toEqual(['you-intro', 'you-nights', 'you-money', 'you-roast', 'you-card']);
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
  it('lets the light cross the year on the beat, for long enough to hear', () => {
    for (const n of [4, 7, 8, 12, 25, 26, 44, 52]) {
      const { step, seconds } = gridTiming(n);
      expect((BAR / step) % 1).toBeCloseTo(0);
      expect(seconds).toBeGreaterThan(4);
      expect(seconds).toBeLessThan(17);
    }
  });
  it('always seats the rarest guest, however small the band', () => {
    const d = data({ players: [player('a', 1, { nights: 4 }), player('b', 2, { nights: 1 }), player('c', 3, { nights: 3 })] });
    expect(band(d, 340).map((p) => p.playerId)).toEqual(['a', 'c', 'b']);
    expect(band(d, 8).map((p) => p.playerId)).toEqual(['a', 'b']);
  });
  it('counts up to the champion, one step at a time', () => {
    const beats = podiumBeats(data({ players: [player('a', 1), player('b', 2), player('c', 2), player('d', 4)] }));
    expect(beats.map((b) => [b.place, b.ids])).toEqual([[2, ['b', 'c']], [1, ['a']]]);
    expect(beats[1].at).toBeGreaterThan(beats[0].nameAt);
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
