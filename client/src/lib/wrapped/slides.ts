import type { WrappedPlayer, WrappedResponse } from '@/types';
import { firstName, monthName, type Money } from './copy';
import { FELT, GOLD, IVORY, ROSE, SKY, SMOKE, type ChipStack, type Cue, type Formation, type Scene } from './scenes';

/**
 * The running order: which slides a show has, how long each holds, and what the
 * chips do while it does. A slide with nothing to say is left out.
 */

export type GroupSlideId =
  | 'intro' | 'nights' | 'pot' | 'rebuys' | 'race' | 'best' | 'worst'
  | 'streaks' | 'rivalry' | 'belt' | 'deck' | 'champion' | 'finale';

export type PersonalSlideId =
  | 'you-intro' | 'you-nights' | 'you-money' | 'you-extremes' | 'you-rivals' | 'you-card';

export interface Slide {
  id: GroupSlideId | PersonalSlideId;
  /** Seconds before it moves on. Null waits for the viewer. */
  seconds: number | null;
  cues: Cue[];
}

export interface ShowContext {
  data: WrappedResponse;
  color: (playerId: string) => string;
  money: Money;
}

export const MIN_RACE_NIGHTS = 4;

/**
 * How many nights of the race to show. It stops short on purpose: the champion
 * slide is still to come, and a finished race would give it away.
 */
export const raceCut = (nights: number): number => nights - Math.max(1, Math.round(nights * 0.15));

const TALLEST = 24;

const scene = (felt: string, camera: Scene['camera'], formation: Formation): Scene => ({
  felt,
  camera,
  formation,
});

const at = (seconds: number, s: Scene): Cue => ({ at: seconds, scene: s });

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

export function groupSlides({ data, color, money }: ShowContext): Slide[] {
  const slides: Slide[] = [];
  const name = (id: string) => firstName(playerOf(data, id).name);
  const add = (id: GroupSlideId, seconds: number | null, cues: Cue[]) =>
    slides.push({ id, seconds, cues });

  add('intro', null, [
    at(0, scene(FELT.green, 'table', { kind: 'pour' })),
    at(
      3.6,
      scene(FELT.green, 'front', { kind: 'text', text: chipLabel(data.period.label), color: GOLD })
    ),
  ]);

  // ---- The year in numbers ----
  const months = stackHeights(data.months.map((m) => m.nights));
  add('nights', data.months.length > 1 ? 10 : 6, [
    at(
      0,
      scene(FELT.royal, 'front', { kind: 'text', text: String(data.totals.nights), color: GOLD })
    ),
    ...(data.months.length > 1
      ? [
          at(
            4.2,
            scene(FELT.royal, 'low', {
              kind: 'stacks',
              stacks: data.months.map(
                (m, i): ChipStack => ({
                  chips: months.chips[i],
                  unit: months.unit,
                  color: m.nights === Math.max(...data.months.map((x) => x.nights)) ? GOLD : SKY,
                  top: m.nights > 0 ? String(m.nights) : undefined,
                  bottom: monthName(m.month),
                })
              ),
            })
          ),
        ]
      : []),
  ]);

  if (data.totals.pot > 0) {
    add('pot', 9, [
      at(
        0,
        scene(FELT.green, 'front', { kind: 'text', text: money(data.totals.pot), color: GOLD })
      ),
      { at: 4.4, release: { kick: 1.6, camera: 'table' } },
    ]);
  }

  if (data.rebuyKing && data.totals.rebuys >= 2) {
    const buyers = [...data.players]
      .filter((p) => p.rebuys > 0)
      .sort((a, b) => b.rebuys - a.rebuys)
      .slice(0, 6);
    const heights = stackHeights(buyers.map((p) => p.rebuys));
    add('rebuys', 8, [
      at(
        0,
        scene(FELT.oxblood, 'front', {
          kind: 'text',
          text: String(data.totals.rebuys),
          color: ROSE,
        })
      ),
      at(
        3.4,
        scene(FELT.oxblood, 'low', {
          kind: 'stacks',
          stacks: buyers.map((p, i) => ({
            chips: heights.chips[i],
            unit: heights.unit,
            color: color(p.playerId),
            top: String(p.rebuys),
            bottom: firstName(p.name),
          })),
        })
      ),
    ]);
  }

  // ---- The stories ----
  if (data.bestNight) {
    add('best', 8, [
      at(0, scene(FELT.orange, 'front', { kind: 'fountain', color: color(data.bestNight.playerId) })),
    ]);
  }

  if (data.worstNight) {
    add('worst', 9, [
      at(
        0,
        scene(FELT.ash, 'low', {
          kind: 'stacks',
          stacks: [{ chips: 44, unit: 4, color: color(data.worstNight.playerId) }],
        })
      ),
      { at: 3.2, release: { kick: 5 } },
    ]);
  }

  if (data.hotStreak || data.coldStreak) {
    add('streaks', 9, [
      at(
        0,
        scene(FELT.teal, 'front', {
          kind: 'rows',
          rows: [
            ...(data.hotStreak ? [Array(data.hotStreak.count).fill(GOLD)] : []),
            ...(data.coldStreak ? [Array(data.coldStreak.count).fill(SMOKE)] : []),
          ],
        })
      ),
    ]);
  }

  if (data.rivalry) {
    const { aId, bId, aAhead, bAhead } = data.rivalry;
    const heights = stackHeights([aAhead, bAhead]);
    add('rivalry', 9, [
      at(
        0,
        scene(FELT.plum, 'low', {
          kind: 'stacks',
          stacks: [
            { chips: heights.chips[0], unit: heights.unit, color: color(aId), top: String(aAhead), bottom: name(aId) },
            { chips: heights.chips[1], unit: heights.unit, color: color(bId), top: String(bAhead), bottom: name(bId) },
          ],
        })
      ),
    ]);
  }

  if (data.belt && data.players.some((p) => p.playerId === data.belt!.holderId)) {
    add('belt', 8, [at(0, scene(FELT.midnight, 'front', { kind: 'ring', color: GOLD }))]);
  }

  // ---- The reveal ----
  if (data.totals.nights >= MIN_RACE_NIGHTS && data.players.length >= 2) {
    add('race', 14, [at(0, scene(FELT.ink, 'table', { kind: 'swept' }))]);
  }

  if (data.championId) {
    const podium = data.players.slice(0, 3);
    // Dealt third, second, first. Seated second, first, third, as podiums are.
    const seat: Record<number, number> = podium.length === 3 ? { 1: 1, 2: 0, 3: 2 } : { 1: 1, 2: 0 };
    const heights: Record<number, number> = { 1: 24, 2: 15, 3: 8 };
    const podiumScene = (upTo: number): Scene => ({
      ...scene(FELT.midnight, 'low', {
        kind: 'stacks',
        tallest: heights[1],
        stacks: [...podium].reverse().map((p) => {
          const out = p.rank >= upTo;
          return {
            seat: podium.length > 1 ? seat[p.rank] : 0,
            chips: out ? heights[p.rank] : 0,
            unit: 1,
            color: p.rank === 1 ? GOLD : color(p.playerId),
            // The gold stack stays anonymous until the reveal.
            top: out && p.rank > 1 ? money(p.profit, true) : undefined,
            bottom: out && p.rank > 1 ? firstName(p.name) : undefined,
          };
        }),
      }),
      keep: upTo < podium.length,
    });
    const reveals = podium.length >= 2 ? podium.slice(1).reverse() : [];
    const reveal = 0.4 + reveals.length * 2.2 + 2.6;
    add('champion', reveal + 8, [
      ...reveals.map((p, i) => at(0.4 + i * 2.2, podiumScene(p.rank))),
      at(reveals.length ? 0.4 + reveals.length * 2.2 : 0, podiumScene(1)),
      {
        at: reveal,
        sound: 'fanfare',
        scene: scene(FELT.midnight, 'front', {
          kind: 'text',
          text: name(data.championId).toUpperCase(),
          color: GOLD,
          rain: true,
        }),
      },
    ]);
  }

  // Afterwards, because a card that says The Boss is a spoiler.
  if (data.players.length >= 2) {
    add('deck', 12, [at(0, scene(FELT.green, 'table', { kind: 'swept' }))]);
  }

  add('finale', null, [at(0, scene(FELT.green, 'table', { kind: 'swept' }))]);
  return slides;
}

/** When the champion's name lands, so the DOM copy can land with it. */
export const revealTime = (slide: Slide): number => slide.cues[slide.cues.length - 1].at;

export function personalSlides({ data, color }: ShowContext, playerId: string): Slide[] {
  const me = playerOf(data, playerId);
  const mine = color(playerId);
  const slides: Slide[] = [];
  const add = (id: PersonalSlideId, seconds: number | null, cues: Cue[]) =>
    slides.push({ id, seconds, cues });

  add('you-intro', 6.5, [
    at(
      0.2,
      scene(FELT.royal, 'front', { kind: 'text', text: firstName(me.name).toUpperCase(), color: mine, rain: true })
    ),
  ]);

  // One chip per night of the year: won, lost, even or missed.
  const nights = me.results.map((r) =>
    r === null ? null : r > 0 ? mine : r < 0 ? SMOKE : IVORY
  );
  const perRow = Math.max(6, Math.ceil(Math.sqrt(nights.length * 3.4)));
  const rows: (string | null)[][] = [];
  for (let i = 0; i < nights.length; i += perRow) rows.push(nights.slice(i, i + perRow));
  add('you-nights', 8.5, [at(0, scene(FELT.teal, 'front', { kind: 'rows', rows }))]);

  if (me.nights >= 2) {
    add('you-money', 10, [at(0, scene(FELT.ink, 'table', { kind: 'swept' }))]);
  }

  if (me.bestNight || me.worstNight) {
    add('you-extremes', 8, [
      at(0, scene(FELT.orange, 'front', { kind: 'fountain', color: mine })),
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
        })
      ),
    ]);
  }

  add('you-card', null, [at(0, scene(FELT.green, 'table', { kind: 'swept' }))]);
  return slides;
}
