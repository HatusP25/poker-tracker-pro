import { describe, it, expect } from 'vitest';
import {
  fitLine,
  heroSize,
  textWidth,
  buildNightCardScene,
  buildBeltCardScene,
  buildPersonalCardScene,
  buildSeasonCardScene,
  type Scene,
  type NightCardInput,
} from './shareCard';

const texts = (scene: Scene) =>
  scene.items.filter((i) => i.kind === 'text').map((i) => (i as any).text as string);

const textItem = (scene: Scene, needle: string) =>
  scene.items.find((i) => i.kind === 'text' && (i as any).text.includes(needle)) as any;

/** Nothing may be laid out beyond the card it is drawn on. */
const withinBounds = (scene: Scene) =>
  scene.items.every((i) => {
    const y = (i as any).y as number;
    const x = (i as any).x as number;
    return y >= 0 && y <= scene.height && x >= 0 && x <= scene.width;
  });

const night = (over: Partial<NightCardInput> = {}): NightCardInput => ({
  date: '2026-05-01',
  currency: '$',
  results: [
    { name: 'Ana', profit: 45, titles: [] },
    { name: 'Dave', profit: -45, titles: [] },
  ],
  settlements: [{ from: 'Dave', to: 'Ana', amount: 45 }],
  ...over,
});

describe('buildNightCardScene', () => {
  it('names every player and their result', () => {
    const t = texts(buildNightCardScene(night())).join(' | ');

    expect(t).toContain('Ana');
    expect(t).toContain('+$45');
    expect(t).toContain('Dave');
    expect(t).toContain('-$45');
  });

  it('orders players by profit, biggest winner first — matching the text message', () => {
    const scene = buildNightCardScene(
      night({
        results: [
          { name: 'Loser', profit: -30, titles: [] },
          { name: 'Winner', profit: 30, titles: [] },
        ],
        settlements: [],
      })
    );

    const winnerY = textItem(scene, 'Winner').y;
    const loserY = textItem(scene, 'Loser').y;
    expect(winnerY).toBeLessThan(loserY);
  });

  it('colours a win green and a loss red', () => {
    const scene = buildNightCardScene(night());

    expect(textItem(scene, '+$45').color).toBe('#10B981');
    expect(textItem(scene, '-$45').color).toBe('#EF4444');
  });

  it('carries night-title emoji alongside the name', () => {
    const scene = buildNightCardScene(
      night({
        results: [
          {
            name: 'Ana',
            profit: 45,
            titles: [{ id: 'shark', label: 'Shark of the Night', emoji: '🦈' }] as any,
          },
          { name: 'Dave', profit: -45, titles: [] },
        ],
      })
    );

    expect(texts(scene).join(' ')).toContain('🦈');
  });

  it('includes the settle-up transfers', () => {
    const t = texts(buildNightCardScene(night())).join(' | ');

    expect(t).toContain('SETTLE UP');
    expect(t).toContain('Dave  →  Ana');
  });

  it('omits the settle-up section when the night squared itself', () => {
    const t = texts(buildNightCardScene(night({ settlements: [] }))).join(' | ');
    expect(t).not.toContain('SETTLE UP');
  });

  it('includes the belt line when there is one', () => {
    const t = texts(
      buildNightCardScene(night({ belt: { line: 'Ana takes the belt from Dave' } }))
    ).join(' | ');

    expect(t).toContain('🥇 Ana takes the belt from Dave');
  });

  it('omits the belt line when there is none', () => {
    expect(texts(buildNightCardScene(night())).join(' | ')).not.toContain('🥇');
  });

  it('grows taller as more players are added', () => {
    const two = buildNightCardScene(night({ settlements: [] }));
    const six = buildNightCardScene(
      night({
        settlements: [],
        results: Array.from({ length: 6 }, (_, i) => ({
          name: `P${i}`,
          profit: i - 3,
          titles: [],
        })),
      })
    );

    expect(six.height).toBeGreaterThan(two.height);
  });

  it('keeps every element inside the card', () => {
    const scene = buildNightCardScene(
      night({
        results: Array.from({ length: 10 }, (_, i) => ({
          name: `Player ${i}`,
          profit: i * 5 - 25,
          titles: [],
        })),
        belt: { line: 'Ana holds' },
      })
    );

    expect(withinBounds(scene)).toBe(true);
  });

  it('right-aligns amounts against the far edge', () => {
    const scene = buildNightCardScene(night());
    const amount = textItem(scene, '+$45');

    expect(amount.align).toBe('right');
    expect(amount.x).toBe(scene.width - 72);
  });

  it('uses the group currency symbol', () => {
    const t = texts(buildNightCardScene(night({ currency: '€' }))).join(' | ');
    expect(t).toContain('+€45');
  });

  it('always signs the footer', () => {
    expect(texts(buildNightCardScene(night()))).toContain('Poker Tracker Pro');
  });
});

describe('buildBeltCardScene', () => {
  it('leads with the new holder', () => {
    const scene = buildBeltCardScene({
      holderName: 'Ana',
      takenFromName: 'Dave',
      nightsHeld: 3,
      defenses: 2,
    });

    expect(textItem(scene, 'Ana').size).toBeGreaterThan(60);
    expect(texts(scene).join(' | ')).toContain('Taken from Dave');
  });

  it('does not claim a forfeited belt was taken at the table', () => {
    const t = texts(
      buildBeltCardScene({
        holderName: 'Ana',
        takenFromName: 'Dave',
        wonByForfeit: true,
        nightsHeld: 1,
        defenses: 0,
      })
    ).join(' | ');

    expect(t).toContain('Claimed after Dave missed three nights');
    expect(t).not.toContain('Taken from');
  });

  it('reads as a reign when nobody was dethroned', () => {
    const t = texts(
      buildBeltCardScene({ holderName: 'Ana', takenFromName: null, nightsHeld: 1, defenses: 0 })
    ).join(' | ');

    expect(t).toContain('Reigning champion');
    expect(t).not.toContain('Taken from');
  });

  it('reports nights held and defenses, pluralised', () => {
    const many = texts(
      buildBeltCardScene({ holderName: 'Ana', takenFromName: 'Dave', nightsHeld: 6, defenses: 4 })
    ).join(' | ');
    expect(many).toContain('6 nights held \u00b7 4 defenses');

    const one = texts(
      buildBeltCardScene({ holderName: 'Ana', takenFromName: null, nightsHeld: 1, defenses: 1 })
    ).join(' | ');
    expect(one).toContain('1 night held \u00b7 1 defense');
  });

  it('centres the hero block rather than mixing alignments', () => {
    const scene = buildBeltCardScene({
      holderName: 'Ana',
      takenFromName: 'Dave',
      nightsHeld: 6,
      defenses: 4,
    });

    expect(textItem(scene, 'Ana').align).toBe('center');
    expect(textItem(scene, 'nights held').align).toBe('center');
  });

  it('keeps every element inside the card', () => {
    expect(
      withinBounds(
        buildBeltCardScene({ holderName: 'Ana', takenFromName: 'Dave', nightsHeld: 3, defenses: 2 })
      )
    ).toBe(true);
  });

  it('shrinks the hero so a long name and nickname still fit the width', () => {
    const short = buildBeltCardScene({
      holderName: 'Ana',
      takenFromName: null,
      nightsHeld: 1,
      defenses: 0,
    });
    const long = buildBeltCardScene({
      holderName: 'Maximiliano "The Human Calculator"',
      takenFromName: null,
      nightsHeld: 1,
      defenses: 0,
    });

    expect(textItem(long, 'Maximiliano').size).toBeLessThan(textItem(short, 'Ana').size);
  });

  it('never lets the hero text exceed the card width', () => {
    for (const name of ['Al', 'Ana "The Closer"', 'Maximiliano "The Human Calculator"']) {
      // Same approximation the sizer uses; the point is it stays bounded.
      expect(name.length * heroSize(name) * 0.55).toBeLessThanOrEqual(1080 - 72 * 2);
    }
  });
});

describe('buildSeasonCardScene', () => {
  const season = {
    period: '2026',
    currency: '$',
    totalSessions: 23,
    totalPot: 730,
    champion: { playerName: 'Bruno', value: 86 },
    attendanceKing: { playerName: 'Ines', value: 21 },
    biggestMover: { playerName: 'Teo', positionsGained: 3 },
    bestSingleNight: { playerName: 'Bruno', value: 45 },
    mostRebuys: { playerName: 'Ines', value: 6 },
  };

  it('headlines the period and the scale of the year', () => {
    const t = texts(buildSeasonCardScene(season)).join(' | ');

    expect(t).toContain('2026 Wrapped');
    expect(t).toContain('23 nights');
    expect(t).toContain('$730');
  });

  it('lists every superlative that has a winner', () => {
    const t = texts(buildSeasonCardScene(season)).join(' | ');

    expect(t).toContain('Champion');
    expect(t).toContain('Bruno');
    expect(t).toContain('Best night');
    expect(t).toContain('Most nights');
    expect(t).toContain('Biggest mover');
    expect(t).toContain('Most rebuys');
  });

  it('skips superlatives with no winner rather than printing blanks', () => {
    const t = texts(
      buildSeasonCardScene({
        ...season,
        biggestMover: null,
        mostRebuys: null,
      })
    ).join(' | ');

    expect(t).not.toContain('Biggest mover');
    expect(t).not.toContain('Most rebuys');
    expect(t).toContain('Champion');
  });

  it('prints a points champion in points and leaves the money to the best night', () => {
    const t = texts(buildSeasonCardScene({ ...season, scoring: 'POINTS' }));

    expect(t).toContain('Bruno  86 pts');
    expect(t).toContain('Bruno  +$45');
    expect(texts(buildSeasonCardScene(season))).toContain('Bruno  +$86');
  });

  it('is shorter when there is less to say', () => {
    const full = buildSeasonCardScene(season);
    const sparse = buildSeasonCardScene({
      ...season,
      attendanceKing: null,
      biggestMover: null,
      bestSingleNight: null,
      mostRebuys: null,
    });

    expect(sparse.height).toBeLessThan(full.height);
  });

  it('keeps every element inside the card', () => {
    expect(withinBounds(buildSeasonCardScene(season))).toBe(true);
  });
});

describe('buildPersonalCardScene', () => {
  const card = {
    name: 'Ana', period: '2026', groupName: 'Friday', currency: '$', persona: 'The Rock',
    rank: '2nd of 8', nights: '9 of 11', profit: -12,
  };

  it('puts the points beside the place they earned, only when points decide', () => {
    expect(texts(buildPersonalCardScene({ ...card, points: 30.5 }))).toContain('30.5 pts');
    expect(texts(buildPersonalCardScene(card)).join(' ')).not.toMatch(/pts|Points/);
  });
});

describe('fitLine', () => {
  const LONG = 'Bartholomewmaximilianusthebold';

  it('leaves a line that fits exactly as it was', () => {
    expect(fitLine([{ name: 'Bruno' }, '  +$86'], 40, 600)).toEqual({ text: 'Bruno  +$86', size: 40 });
  });

  it('shrinks before it cuts anything', () => {
    const fitted = fitLine([{ name: LONG }, '  34 pts'], 40, 700, true);
    expect(fitted.text).toBe(`${LONG}  34 pts`);
    expect(fitted.size).toBeLessThan(40);
    expect(fitted.size).toBeGreaterThanOrEqual(28);
  });

  it('then cuts the name and never the figure', () => {
    const fitted = fitLine([{ name: LONG }, '  34 pts'], 40, 400, true);
    expect(fitted.size).toBe(28);
    expect(fitted.text).toMatch(/^Barth\w*…  34 pts$/);
    expect(textWidth(fitted.text, fitted.size, true)).toBeLessThanOrEqual(400);
  });

  it('keeps both names of a transfer recognisable', () => {
    const { text } = fitLine([{ name: LONG }, '  →  ', { name: 'Ana' }], 40, 400);
    expect(text).toMatch(/^Barth\w*…  →  Ana$/);
    const both = fitLine([{ name: LONG }, '  →  ', { name: LONG }], 40, 600).text;
    expect(both).toMatch(/^Barth\w*…  →  Barth\w*…$/);
  });
});

describe('long names on a card', () => {
  const LONG = 'Bartholomewmaximilianusthebold';
  const WIDE = 'W'.repeat(30);

  /** Every line inside the margins, and no two on one baseline touching. */
  const expectNoCollisions = (scene: Scene) => {
    const boxes = scene.items.flatMap((i) => {
      if (i.kind !== 'text' || i.align === 'center') return [];
      const width = textWidth(i.text, i.size, i.weight === 'bold');
      const left = i.align === 'right' ? i.x - width : i.x;
      return [{ y: i.y, left, right: left + width, text: i.text }];
    });
    for (const box of boxes) {
      expect(box.left, box.text).toBeGreaterThanOrEqual(72);
      expect(box.right, box.text).toBeLessThanOrEqual(1080 - 72);
      for (const other of boxes) {
        if (other === box || other.y !== box.y || other.left < box.left) continue;
        expect(other.left - box.right, `${box.text} | ${other.text}`).toBeGreaterThan(20);
      }
    }
  };

  it.each([LONG, WIDE])('fits the season card: %s', (playerName) => {
    const scene = buildSeasonCardScene({
      period: `Season of ${playerName}`, currency: '$', totalSessions: 23, totalPot: 730, scoring: 'POINTS',
      champion: { playerName, value: 134.5 },
      bestSingleNight: { playerName, value: 1250 },
      attendanceKing: { playerName, value: 21 },
      biggestMover: { playerName, positionsGained: 3 },
      mostRebuys: { playerName, value: 60 },
    });
    expectNoCollisions(scene);
    const t = texts(scene).join('|');
    for (const kept of ['👑  Champion', '  134.5 pts', '  +$1250', '📈  Biggest mover', ' Wrapped']) {
      expect(t).toContain(kept);
    }
  });

  it.each([LONG, WIDE])('fits the personal card: %s', (name) => {
    const scene = buildPersonalCardScene({
      name, period: '2026', groupName: `${name} and friends`, currency: '$', persona: 'The Rock',
      rank: '2nd of 8', points: 30.5, nights: '9 of 11', profit: -12, nemesis: name,
    });
    expectNoCollisions(scene);
    expect(texts(scene)[0]).toMatch(/'s 2026$/);
    expect(texts(scene)).toContain('Nemesis');
  });

  it.each([LONG, WIDE])('fits the night card: %s', (name) => {
    const scene = buildNightCardScene(
      night({
        results: [{ name, profit: 1045, titles: [] }, { name: 'Dave', profit: -1045, titles: [] }],
        settlements: [{ from: 'Dave', to: name, amount: 1045 }],
      })
    );
    expectNoCollisions(scene);
    expect(texts(scene).join('|')).toContain('Dave  →  ');
  });

  it('leaves short names at full size', () => {
    const scene = buildPersonalCardScene({
      name: 'Ana', period: '2026', groupName: 'Friday', currency: '$', persona: 'The Rock',
      rank: '2nd of 8', nights: '9 of 11', profit: -12, nemesis: 'Maximiliano Lopez',
    });
    expect(textItem(scene, "Ana's 2026").size).toBe(60);
    expect(textItem(scene, 'Friday').size).toBe(32);
    expect(textItem(scene, 'Maximiliano Lopez').size).toBe(40);
  });
});
