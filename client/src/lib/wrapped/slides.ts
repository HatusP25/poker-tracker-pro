import type { WrappedPlayer, WrappedResponse } from '@/types';
import { firstName, type Money } from './copy';
import { credits, missedWinners, places } from './facts';
import { roasts } from './roast';
import {
  BAR, FELT, GOLD, IVORY, ROSE, SMOKE,
  type Cue, type Formation, type MusicCue, type RowCell, type Scene,
} from './scenes';

/**
 * The running order: which slides a show has, how long each holds, and what the
 * chips do while it does. A slide with nothing to say is left out.
 */

export type GroupSlideId =
  | 'intro' | 'nights' | 'year' | 'pot' | 'rebuys' | 'best' | 'point' | 'worst'
  | 'rivalry' | 'belt' | 'champion' | 'flashback' | 'shot' | 'charges' | 'roast' | 'take' | 'deck' | 'credits' | 'finale';

export type PersonalSlideId =
  | 'you-intro' | 'you-nights' | 'you-money' | 'you-extremes' | 'you-rivals' | 'you-roast' | 'you-card';

export interface Slide {
  id: GroupSlideId | PersonalSlideId;
  /** Seconds before it moves on. Null waits for the viewer. */
  seconds: number | null;
  cues: Cue[];
  /** The slide wants clicks for itself, so they don't turn the page. */
  interactive?: boolean;
  /** Who it's about, for a slide that plays once per person. */
  playerId?: string;
}

export interface ShowContext {
  data: WrappedResponse;
  color: (playerId: string) => string;
  money: Money;
  /** A big screen with a pointer: worth throwing chips at, and worth scanning. */
  big?: boolean;
  /** Where the closing QR code points. */
  seatsUrl?: string;
  /** For knowing whether "January" is still ahead. */
  thisYear?: number;
}

const TALLEST = 24;

const scene = (felt: string, camera: Scene['camera'], formation: Formation): Scene => ({
  felt,
  camera,
  formation,
});

const at = (seconds: number, s: Scene, music?: MusicCue): Cue =>
  music ? { at: seconds, scene: s, music } : { at: seconds, scene: s };

export const playerOf = (data: WrappedResponse, id: string): WrappedPlayer =>
  data.players.find((p) => p.playerId === id)!;

/**
 * Turn values into stacks that fill the frame. Small whole numbers get several
 * chips each, so three nights is a tower rather than a smudge.
 */
export function stackHeights(values: number[], tallest = TALLEST): { chips: number[]; unit: number } {
  const max = Math.max(0, ...values);
  if (max === 0) return { chips: values.map(() => 0), unit: 1 };
  const whole = values.every(Number.isInteger);
  const unit = Math.floor(tallest / max);
  if (whole && unit >= 2) {
    return { chips: values.map((v) => v * unit), unit };
  }
  return {
    chips: values.map((v) => (v > 0 ? Math.max(1, Math.round((v / max) * tallest)) : 0)),
    unit: 1,
  };
}

/** A label short enough to spell out in chips. */
export const chipLabel = (label: string): string => (label.length <= 8 ? label.toUpperCase() : 'WRAPPED');

/** The drum break: how fast the light crosses the year, and how many times. */
export function gridTiming(nights: number): { step: number; stepsPerBar: number; loops: number; seconds: number } {
  const stepsPerBar = nights >= 26 ? 16 : nights >= 8 ? 8 : 4;
  const step = BAR / stepsPerBar;
  const loops = Math.min(4, Math.max(1, Math.round((BAR * 4) / (nights * step))));
  return { step, stepsPerBar, loops, seconds: nights * step * loops };
}

/** Who plays what: the most present first, and the rarest on the triangle. */
export function band(data: WrappedResponse, chips: number): WrappedPlayer[] {
  const room = Math.max(1, Math.floor(chips / Math.max(1, data.totals.nights)));
  const cast = [...data.players].sort((a, b) => b.nights - a.nights);
  const max = Math.min(8, room);
  return cast.length <= max ? cast : [...cast.slice(0, max - 1), cast[cast.length - 1]];
}

export interface PodiumBeat {
  place: number;
  ids: string[];
  /** When the caption appears, the counting starts, and the name lands. */
  at: number;
  countAt: number;
  chips: number;
  countFor: number;
  nameAt: number;
}

/** The reveal, in the dark: third, second, and a count for first that won't stop. */
export function podiumBeats(data: WrappedResponse): PodiumBeat[] {
  const steps = places(data.players).sort((a, b) => b.place - a.place);
  let t = 2.5;
  return steps.map(({ place, ids }) => {
    const first = place === 1;
    const chips = first ? 36 : place === 2 ? 10 : 5;
    const countFor = first ? 3.6 : chips * 0.17;
    const beat = { place, ids, at: t, countAt: t + 0.8, chips, countFor, nameAt: t + 0.8 + countFor + 0.25 };
    t = beat.nameAt + 1.9 + (ids.length - 1) * 0.3;
    return beat;
  });
}

/** "Last one." Enough rebuys for the joke to land. */
export const LAST_ONES = ['Last one.', 'Okay, last one.', 'LAST one.', 'This is the last one.', 'One more.'];
const LAST_ONE_EVERY = BAR / 2;
export const lastOneTime = (i: number): number => 0.6 + i * LAST_ONE_EVERY;

/** The most people read their charges in one sitting. */
export const MAX_ROASTS = 8;
/** When the stamp comes down. The last one is made to wait. */
export const stampAt = (last: boolean): number => (last ? 3.6 : 2.7);

/** Somebody's name in chips, just long enough to be smashed. */
const roastCues = (name: string, hex: string, felt: string, last: boolean): Cue[] => [
  {
    at: 0,
    music: last ? 'tension' : 'groove',
    scene: { ...scene(felt, 'front', { kind: 'text', text: name, color: hex }), pace: 0.5 },
  },
  {
    at: stampAt(last),
    sound: 'stamp',
    release: { kick: last ? 7 : 4, hush: true },
    ...(last && { music: 'hit' as const }),
  },
];

export const REWIND_AT = 1.5;
const REWIND_EVERY = 0.36;

export function groupSlides(ctx: ShowContext): Slide[] {
  const { data, color, money, big, seatsUrl, thisYear } = ctx;
  const slides: Slide[] = [];
  const name = (id: string) => firstName(playerOf(data, id).name);
  const add = (id: GroupSlideId, seconds: number | null, cues: Cue[], more: Partial<Slide> = {}) =>
    slides.push({ id, seconds, cues, ...more });

  // ---- The job ----
  add('intro', null, [
    at(0, scene(FELT.green, 'table', { kind: 'pour' }), 'sneak'),
    at(3.6, scene(FELT.green, 'front', { kind: 'text', text: chipLabel(data.period.label), color: GOLD })),
  ]);

  add('nights', 6, [
    at(0, scene(FELT.royal, 'front', { kind: 'text', text: String(data.totals.nights), color: GOLD }), 'groove'),
  ]);

  if (data.totals.nights >= 4 && data.players.length >= 2) {
    const rows = band(data, big ? 470 : 340).map((p) => ({
      label: firstName(p.name),
      color: color(p.playerId),
      nights: p.results.map((r) => r !== null),
    }));
    add('year', 2.4 + BAR + gridTiming(data.totals.nights).seconds + 1.6, [
      at(0, scene(FELT.midnight, 'front', { kind: 'grid', rows }), 'sneak'),
    ]);
  }

  if (data.totals.pot > 0) {
    add('pot', 8, [
      at(0, scene(FELT.green, 'front', { kind: 'text', text: money(data.totals.pot), color: GOLD }), 'groove'),
      { at: 3.9, release: { kick: 1.6, camera: 'table' } },
    ]);
  }

  if (data.rebuyKing && data.totals.rebuys >= 2) {
    const king = data.rebuyKing;
    const buyers = [...data.players]
      .filter((p) => p.rebuys > 0)
      .sort((a, b) => b.rebuys - a.rebuys)
      .slice(0, 6);
    const heights = stackHeights(buyers.map((p) => p.rebuys));
    const everyone = scene(FELT.oxblood, 'low', {
      kind: 'stacks',
      stacks: buyers.map((p, i) => ({
        chips: heights.chips[i],
        unit: heights.unit,
        color: color(p.playerId),
        top: String(p.rebuys),
        bottom: firstName(p.name),
      })),
    });
    if (king.value >= LAST_ONES.length) {
      const tower = (level: number): Scene => ({
        ...scene(FELT.oxblood, 'low', {
          kind: 'stacks',
          tallest: LAST_ONES.length * 8,
          stacks: [{ chips: (level + 1) * 8, unit: 8, color: color(king.playerId) }],
        }),
        keep: level > 0,
        pace: 0.45,
      });
      const quiet = lastOneTime(LAST_ONES.length);
      add('rebuys', quiet + 7.6, [
        ...LAST_ONES.map((_, i) => at(i === 0 ? 0 : lastOneTime(i) - 0.3, tower(i), i === 0 ? 'groove' : undefined)),
        { at: quiet, music: 'hush' },
        at(quiet + 3.2, everyone, 'groove'),
      ]);
    } else {
      add('rebuys', 8, [
        at(0, scene(FELT.oxblood, 'front', { kind: 'text', text: String(data.totals.rebuys), color: ROSE }), 'groove'),
        at(3.4, everyone),
      ]);
    }
  }

  // ---- The getaways ----
  if (data.bestNight) {
    add('best', 7.5, [
      at(0, scene(FELT.orange, 'front', { kind: 'fountain', color: color(data.bestNight.playerId) }), 'full'),
    ]);
  }

  if (data.worstNight) {
    if (data.players.length >= 3) {
      const digit = (text: string): Scene => ({
        ...scene(FELT.ink, 'front', { kind: 'text', text, color: GOLD }),
        pace: 0.45,
      });
      add('point', 9, [
        at(0, scene(FELT.ink, 'table', { kind: 'swept' }), 'tension'),
        at(3.5, digit('3')),
        at(4.6, digit('2')),
        at(5.7, digit('1')),
        { at: 6.8, music: 'hush' },
      ]);
    }
    add('worst', 12.2, [
      at(
        0,
        scene(FELT.ash, 'low', {
          kind: 'stacks',
          stacks: [{ chips: 44, unit: 4, color: color(data.worstNight.playerId) }],
        }),
        'hush'
      ),
      { at: 3, release: { kick: 4.5, hush: true } },
      { at: 3.42, freeze: true, orbit: { angle: 1.15, seconds: 4 } },
      { at: 7.6, freeze: false, sound: 'crash', music: 'groove' },
    ]);
  }

  if (data.rivalry) {
    const { aId, bId, aAhead, bAhead } = data.rivalry;
    const heights = stackHeights([aAhead, bAhead]);
    add('rivalry', 8, [
      at(
        0,
        scene(FELT.plum, 'low', {
          kind: 'stacks',
          stacks: [
            { chips: heights.chips[0], unit: heights.unit, color: color(aId), top: String(aAhead), bottom: name(aId) },
            { chips: heights.chips[1], unit: heights.unit, color: color(bId), top: String(bAhead), bottom: name(bId) },
          ],
        }),
        'groove'
      ),
    ]);
  }

  if (data.belt && data.players.some((p) => p.playerId === data.belt!.holderId)) {
    add('belt', 7, [at(0, scene(FELT.midnight, 'front', { kind: 'ring', color: GOLD }), 'sneak')]);
  }

  // ---- Who did it ----
  if (data.championId) {
    const solo = data.championIds.length === 1;
    const goldName = (rain: boolean) =>
      scene(FELT.midnight, 'front', {
        kind: 'text',
        text: solo ? name(data.championId!).toUpperCase() : 'A TIE',
        color: GOLD,
        rain,
      });

    const beats = podiumBeats(data);
    const reveal = beats[beats.length - 1].nameAt;
    const tape = slides
      .filter((s) => s.id !== 'intro')
      .flatMap((s) => s.cues.filter((c) => c.scene && !['fountain', 'pour', 'swept'].includes(c.scene.formation.kind)).slice(-1))
      .map((c) => c.scene!)
      .reverse()
      .slice(0, 6);

    add('champion', reveal + 8, [
      { ...at(0, scene('#05060E', 'front', { kind: 'swept' }), 'hush'), light: 0 },
      ...beats.map((b): Cue => ({
        at: b.countAt,
        count: { chips: b.chips, seconds: b.countFor, endless: b.place === 1 },
      })),
      { ...at(reveal, goldName(true), 'hit'), light: 1, sound: 'lights' },
    ]);

    if (solo && data.totals.nights >= 4 && data.players.length >= 2) {
      const race = REWIND_AT + tape.length * REWIND_EVERY + 0.5;
      add('flashback', race + 12.5, [
        { at: 0, music: 'hush' },
        ...tape.map((s, i): Cue => ({
          at: REWIND_AT + i * REWIND_EVERY,
          scene: { ...s, keep: false, pace: 0.3 },
          ...(i === 0 && { sound: 'rewind' as const }),
        })),
        at(race, scene(FELT.ink, 'table', { kind: 'swept' }), 'full'),
      ]);
    }

    // Whoever came last gets to do something about it.
    if (big && solo && data.players.length >= 3) {
      add('shot', null, [at(0, goldName(false), 'groove')], { interactive: true });
    }
  }

  // ---- The charges ----
  if (data.players.length >= 2) {
    const guilty = roasts(data, money).slice(-MAX_ROASTS);
    const felts = [FELT.oxblood, FELT.ink, FELT.plum, FELT.teal];
    add('charges', 4.2, [at(0, scene(FELT.ash, 'table', { kind: 'swept' }), 'sneak')]);
    guilty.forEach((c, i) => {
      const last = i === guilty.length - 1;
      add(
        'roast',
        last ? 8 : 5,
        roastCues(name(c.playerId).toUpperCase(), color(c.playerId), last ? FELT.ash : felts[i % felts.length], last),
        { playerId: c.playerId }
      );
    });
  }

  // ---- And what it all came to ----
  if (data.players.length >= 2) {
    const whole = Math.abs(data.totals.take) < 1;
    add('take', 10.5, [
      at(0, scene(FELT.green, 'front', { kind: 'clash', left: GOLD, right: SMOKE }), 'tension'),
      {
        ...at(2.25, scene(FELT.green, 'front', {
          kind: 'text',
          text: whole ? 'ZERO' : money(data.totals.take, true),
          color: IVORY,
        }), 'hush'),
        sound: 'crash',
      },
      { at: 4.2, music: 'groove' },
    ]);
    add('deck', 9.5, [at(0, scene(FELT.green, 'table', { kind: 'swept' }), 'groove')]);

    const january = data.period.kind === 'year' && data.period.id === String(thisYear);
    const roll = creditsRoll(data);
    add('credits', roll + (january ? 6.5 : 0.8), [
      { ...at(0, scene(FELT.midnight, 'table', { kind: 'swept' }), 'sneak'), light: 0.35 },
      ...(january
        ? [
            {
              ...at(
                roll,
                scene(FELT.green, 'low', {
                  kind: 'stacks' as const,
                  tallest: 14,
                  stacks: data.players.slice(0, 10).map((p) => ({
                    chips: 5,
                    color: color(p.playerId),
                    bottom: firstName(p.name),
                  })),
                }),
                'full'
              ),
              light: 1,
            },
          ]
        : []),
    ]);
  }

  add('finale', null, [
    at(
      0,
      big && seatsUrl
        ? scene(FELT.green, 'above', { kind: 'qr', url: seatsUrl })
        : scene(FELT.green, 'table', { kind: 'swept' }),
      'groove'
    ),
  ]);
  return slides;
}

/** How long the end titles take to go by. */
export const creditsRoll = (data: WrappedResponse): number => 3.4 + credits(data).length * 1.05;

export function personalSlides({ data, color }: ShowContext, playerId: string): Slide[] {
  const me = playerOf(data, playerId);
  const mine = color(playerId);
  const slides: Slide[] = [];
  const add = (id: PersonalSlideId, seconds: number | null, cues: Cue[]) =>
    slides.push({ id, seconds, cues });

  add('you-intro', 6.5, [
    at(
      0,
      scene(FELT.royal, 'front', { kind: 'text', text: firstName(me.name).toUpperCase(), color: mine, rain: true }),
      'hit'
    ),
  ]);

  // One chip per night of the year: won, lost, even, or whoever won it without them.
  const { byNight } = missedWinners(data, playerId);
  const nights = me.results.map((r, i): RowCell => {
    if (r !== null) return r > 0 ? mine : r < 0 ? SMOKE : IVORY;
    const winner = byNight[i];
    return winner ? { ghost: color(winner) } : null;
  });
  const perRow = Math.max(6, Math.ceil(Math.sqrt(nights.length * 3.4)));
  const rows: RowCell[][] = [];
  for (let i = 0; i < nights.length; i += perRow) rows.push(nights.slice(i, i + perRow));
  add('you-nights', 10, [at(0, scene(FELT.teal, 'front', { kind: 'rows', rows }), 'groove')]);

  if (me.nights >= 2) {
    add('you-money', 10.5, [at(0, scene(FELT.ink, 'table', { kind: 'swept' }), 'groove')]);
  }

  if (me.bestNight || me.worstNight) {
    add('you-extremes', 8, [
      at(0, scene(FELT.orange, 'front', { kind: 'fountain', color: mine }), 'full'),
    ]);
  }

  if (me.nemesis || me.favourite) {
    const foe = me.nemesis ?? me.favourite!;
    const heights = stackHeights([foe.ahead, foe.behind]);
    add('you-rivals', 9, [
      at(
        0,
        scene(FELT.plum, 'low', {
          kind: 'stacks',
          stacks: [
            { chips: heights.chips[0], unit: heights.unit, color: mine, top: String(foe.ahead), bottom: firstName(me.name) },
            {
              chips: heights.chips[1],
              unit: heights.unit,
              color: color(foe.opponentId),
              top: String(foe.behind),
              bottom: firstName(playerOf(data, foe.opponentId).name),
            },
          ],
        }),
        'sneak'
      ),
    ]);
  }

  add('you-roast', 8, roastCues(firstName(me.name).toUpperCase(), mine, FELT.ash, true));

  add('you-card', null, [at(0, scene(FELT.green, 'table', { kind: 'swept' }), 'groove')]);
  return slides;
}
