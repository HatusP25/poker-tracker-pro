import type { AllInStreet } from '@/types';
import type { Street, StreetOdds } from './equity';
import { fromAllIn } from './savedHand';

/** One decimal, with 0% and 100% kept for hands that are actually over. */
export function formatShare(share: number): string {
  if (share === 0) return '0%';
  if (share === 1) return '100%';
  if (share < 0.001) return '<0.1%';
  if (share > 0.999) return '>99.9%';
  return `${(share * 100).toFixed(1)}%`;
}

/** Whole percent for prose, never rounding a live hand to 0 or 100. */
const roughly = (share: number): string =>
  share === 0 || share === 1 ? formatShare(share) : `${Math.min(99, Math.max(1, Math.round(share * 100)))}%`;

const list = (names: string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

const ON_STREET: Record<Street, string> = {
  preflop: 'before the flop',
  flop: 'on the flop',
  turn: 'on the turn',
  river: 'on the river',
};

/** A loser this far in front at any point has earned the right to complain. */
const BAD_BEAT = 0.8;
const COIN_FLIP_GAP = 0.12;

/** Above this, "to win" would be wrong: part of the leader's share comes from splits. */
const MATERIAL_TIE = 0.02;
/** Shares are sums of fractions, so equal hands can differ in the last bit. */
const EPSILON = 1e-9;

/** `partial` when the streets start at the all-in, so nothing can be said about earlier ones. */
const finalLine = (streets: StreetOdds[], names: string[], partial = false): string => {
  const river = streets[streets.length - 1].players;
  const winners = river.flatMap((p, i) => (p.share > 0 ? [i] : []));
  if (winners.length > 1) {
    return `Split pot between ${list(winners.map((i) => names[i]))}. All that screaming for fuck all.`;
  }

  const [winner] = winners;
  const earlier = streets.slice(0, -1);
  if (earlier.length === 0) {
    return `The money went in with every card out, and ${names[winner]} had it. That’s just a bad call.`;
  }

  // The most painful moment: the highest any loser got before it went wrong.
  let peak = { share: 0, loser: -1, street: 'preflop' as Street };
  for (const { street, players } of earlier) {
    players.forEach((p, i) => {
      if (i !== winner && p.share >= peak.share) peak = { share: p.share, loser: i, street };
    });
  }
  if (peak.share >= BAD_BEAT) {
    return `Bad beat! ${names[peak.loser]} was ${roughly(peak.share)} ${ON_STREET[peak.street]} and got absolutely fucked by ${names[winner]}.`;
  }

  const neverBehind = earlier.every(
    ({ players }) => players[winner].share >= Math.max(...players.map((p) => p.share)) - EPSILON
  );
  return neverBehind
    ? partial
      ? `${names[winner]} was never behind once the money was in. No miracle, no excuses.`
      : `${names[winner]} was never behind and got there. No miracle, no excuses.`
    : `${names[winner]} came from behind and took it. Lucky bastard.`;
};

/** The line for a finished hand, judged only from when the money went in. */
export const savedVerdict = (streets: StreetOdds[], allIn: AllInStreet | null, names: string[]): string =>
  finalLine(fromAllIn(streets, allIn), names, allIn !== null && allIn !== 'preflop');

/** The one line above the odds. `names` is in the same order as the players. */
export function verdict(streets: StreetOdds[], names: string[]): string {
  const current = streets[streets.length - 1];
  if (current.street === 'river') return finalLine(streets, names);

  const shares = current.players.map((p) => p.share);
  const order = shares.map((_, i) => i).sort((a, b) => shares[b] - shares[a]);
  const [first, second] = order;
  const lead =
    current.players[first].tie > MATERIAL_TIE
      ? `${names[first]} is good for ${roughly(shares[first])} of the pot`
      : `${names[first]} is ${roughly(shares[first])} to win`;

  const dead = order.filter((i) => shares[i] === 0);
  if (dead.length > 0) {
    return `${list(dead.map((i) => names[i]))} ${dead.length === 1 ? 'is' : 'are'} drawing dead. Go get the beers.`;
  }
  if (shares[first] - shares[order[order.length - 1]] <= COIN_FLIP_GAP) {
    return current.players.every((p) => p.tie > 0.5)
      ? 'Same damn hand. Most likely a split.'
      : shares.length === 2
        ? 'Coin flip. Hold on to your ass.'
        : 'Anybody’s pot. Hold on to your ass.';
  }
  const level = order.filter((i) => shares[i] >= shares[first] - EPSILON);
  if (level.length > 1) {
    return `${list(level.map((i) => names[i]))} are neck and neck at ${roughly(shares[first])} each.`;
  }
  if (shares[first] >= 0.9) return `${lead}. ${names[second]} needs a fucking miracle.`;
  if (shares[first] >= 0.7) return `${lead}. ${names[second]} is in deep shit.`;
  return `${lead}, but this shit isn’t over.`;
}
