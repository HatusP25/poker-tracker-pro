import type { WrappedPlayer, WrappedResponse } from '@/types';
import { dayOf, firstName, plural, type Money } from './copy';
import { formatPoints } from '@/lib/seasonPoints';
import { absence, heroOrZero, nightTally } from './facts';

/**
 * The charges.
 *
 * Everyone in the room is guilty of something, and it has to be true: each
 * charge is earned by the numbers and quotes them. The language is the group's
 * own, at the group's own request. It goes after how people play poker and
 * nothing else.
 */

export type ChargeId =
  | 'fucked' | 'giveaway' | 'insufferable' | 'atm' | 'hit-and-run' | 'bottled' | 'dead-last'
  | 'hint' | 'chaos' | 'paying' | 'owned' | 'lucky' | 'one-night' | 'no-show' | 'vanished'
  | 'waste' | 'scared' | 'first-loser' | 'boring';

export interface Charge {
  playerId: string;
  id: ChargeId;
  title: string;
  line: string;
}

interface Candidate extends Charge {
  /** How much it stings. Decides who gets what, and the order they're read out. */
  heat: number;
}

const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

export function roasts(data: WrappedResponse, money: Money): Charge[] {
  const { players, totals, race } = data;
  const stake = totals.seats > 0 ? totals.pot / totals.seats : 1;
  const tally = nightTally(data);
  const hero = heroOrZero(data);
  const gone = absence(data);
  const lost = (p: WrappedPlayer) => Math.max(0, -p.profit);
  const worstLoss = Math.max(1, ...players.map(lost));
  const fewest = Math.min(...players.map((p) => p.nights));
  const mostLast = Math.max(0, ...players.map((p) => tally.get(p.playerId)!.bottoms));
  const meek = (p: WrappedPlayer) =>
    p.results.reduce<number>((t, r) => t + Math.abs(r ?? 0), 0) / Math.max(1, p.nights);
  const meekest = Math.min(...players.filter((p) => p.nights >= 4).map(meek));

  const candidates: Candidate[] = [];
  for (const p of players) {
    const accuse = (id: ChargeId, heat: number, title: string, line: string) =>
      candidates.push({ playerId: p.playerId, id, heat, title, line });
    const is = (id: string | undefined) => id === p.playerId;
    const { tops, bottoms } = tally.get(p.playerId)!;

    if (data.worstNight && is(data.worstNight.playerId)) {
      accuse('fucked', 100, 'Getting fucked up the worst',
        `${money(-data.worstNight.value)} gone in one night. ${dayOf(data.worstNight.date)}. The rest of us ate very well.`);
    }
    // Anyone down qualifies; the biggest loser still standing takes it.
    if (lost(p) > 0) {
      accuse('giveaway', 92 + (lost(p) / worstLoss) * 3, 'Giving money the fuck away',
        `${money(lost(p))}, no receipt. It isn’t even tax deductible.`);
    }
    const byPoints = data.scoring === 'POINTS';
    if (data.championIds.length === 1 && is(data.championIds[0]) && (byPoints || p.profit > 0)) {
      accuse('insufferable', 90, 'Being fucking insufferable',
        `${byPoints ? `Won it with ${formatPoints(p.points ?? 0)}` : `Up ${money(p.profit)}`}. We’re going to hear about it until we die.`);
    }
    if (data.rebuyKing && is(data.rebuyKing.playerId) && data.rebuyKing.value >= 3) {
      accuse('atm', 88, 'Refusing to go the fuck home',
        `${data.rebuyKing.value} rebuys. The first ${data.rebuyKing.value - 1} were a hint.`);
    }
    if (totals.nights >= 4 && p.nights === fewest && p.nights / totals.nights <= 0.4) {
      if (p.profit > 0) {
        accuse('hit-and-run', 84, 'Hit and run',
          `Showed up ${times(p.nights)}, took ${money(p.profit)} and fucked off.`);
      } else {
        accuse('no-show', 84, 'Barely fucking showing up',
          p.profit < 0
            ? `Came ${times(p.nights)} and still lost ${money(-p.profit)}. That takes talent.`
            : `Came ${times(p.nights)} and left with exactly what you brought. Why?`);
      }
    }

    const line = race.series.find((s) => is(s.playerId))?.totals ?? [];
    const peak = Math.max(0, ...line);
    const at = line.indexOf(peak);
    if (peak >= stake * 2 && p.profit <= peak * 0.5 && at >= 0 && at < line.length - 1) {
      accuse('bottled', 80 + Math.min(1, (peak - p.profit) / 1000), 'Shitting the bed',
        `Was up ${money(peak)} on ${dayOf(race.dates[at])}. Look at you now.`);
    }
    if (hero && is(hero.playerId)) {
      accuse('chaos', 79, 'Total fucking chaos',
        `Won ${plural(hero.tops, 'night')}, dead last on ${hero.bottoms}. Pick a lane.`);
    }
    if (bottoms >= 3 && bottoms === mostLast) {
      accuse('dead-last', 77, 'Being dead fucking last',
        `Bottom of the table ${times(bottoms)}. That’s not luck, that’s a lifestyle.`);
    }
    if (data.coldStreak && is(data.coldStreak.playerId)) {
      accuse('hint', 75, 'Not taking the fucking hint',
        `Lost ${data.coldStreak.count} nights in a row. On purpose?`);
    }
    if (totals.nights >= 4 && p.nights / totals.nights >= 0.7 && lost(p) > 0) {
      accuse('paying', 70, 'Paying to hang out with us',
        `${plural(p.nights, 'night')}, ${money(lost(p))} down. We’d have been your friends for free. Probably.`);
    }
    if (p.nemesis && p.nemesis.shared >= 5 && p.nemesis.behind / p.nemesis.shared >= 0.6) {
      const boss = players.find((o) => o.playerId === p.nemesis!.opponentId);
      if (boss) {
        accuse('owned', 66, `Letting ${firstName(boss.name)} own your ass`,
          `Behind on ${p.nemesis.behind} of ${plural(p.nemesis.shared, 'night')}. Legally, that’s your dad now.`);
      }
    }
    if (data.hotStreak && is(data.hotStreak.playerId)) {
      accuse('lucky', 60, 'Getting lucky as shit',
        `Won ${data.hotStreak.count} in a row. Nobody here is that good.`);
    }
    if (p.profit > 0 && p.bestNight && p.nights >= 3 && p.profit < p.bestNight.value) {
      accuse('one-night', 58, 'One lucky fucking night',
        `Erase ${dayOf(p.bestNight.date)} and you’re down ${money(p.bestNight.value - p.profit)} like the rest of these idiots.`);
    }
    if (gone && is(gone.playerId) && gone.days >= 45) {
      accuse('vanished', 52, 'Vanishing off the face of the fucking earth',
        `Gone for ${gone.days} days. We’d already split your chips.`);
    }
    if (p.nights >= 5 && Math.abs(p.profit) <= stake * 0.5) {
      accuse('waste', 48, 'Wasting everyone’s fucking time',
        p.profit === 0
          ? `${plural(p.nights, 'night')} to win exactly nothing.`
          : `${plural(p.nights, 'night')} to ${p.profit > 0 ? 'win' : 'lose'} ${money(Math.abs(p.profit))}. That’s a rounding error.`);
    }
    if (p.nights >= 4 && meek(p) === meekest && meek(p) <= stake * 0.8) {
      accuse('scared', 45, 'Playing scared as shit',
        `About ${money(meek(p))} a night, either way. Do something. Anything.`);
    }
    if (p.rank === 2) {
      accuse('first-loser', 40, 'Being the first fucking loser',
        'Second place. So close, and so completely useless.');
    }
    if (tops === 0 && p.nights >= 5) {
      accuse('boring', 20, 'Being furniture',
        `${plural(p.nights, 'night')} and never won a single fucking one.`);
    }
  }

  candidates.sort((a, b) => b.heat - a.heat || a.playerId.localeCompare(b.playerId));
  const dealt = new Map<string, Candidate>();
  const used = new Set<ChargeId>();
  for (const c of candidates) {
    if (dealt.has(c.playerId) || used.has(c.id)) continue;
    dealt.set(c.playerId, c);
    used.add(c.id);
  }

  // Nobody gets off. These are for the ones the numbers couldn't catch.
  const spare = [
    ['Being boring as shit', 'Nothing to report. Not even bad enough to make fun of.'],
    ['Flying under the fucking radar', 'We checked twice. You were here. Apparently.'],
    ['Suspiciously fucking normal', 'Nobody is this average by accident. We’re watching you.'],
  ];
  let next = 0;
  for (const p of players) {
    if (dealt.has(p.playerId)) continue;
    const [title, line] = spare[next++ % spare.length];
    dealt.set(p.playerId, { playerId: p.playerId, id: 'boring', heat: -next, title, line });
  }

  return [...dealt.values()]
    .sort((a, b) => a.heat - b.heat)
    .map(({ heat: _heat, ...charge }) => charge);
}
