import type { WrappedPlayer, WrappedRace, WrappedResponse } from '@/types';
import { firstName, plural, type Money } from './copy';
import { formatPoints } from '@/lib/seasonPoints';
import { parseLocalDate } from '@/lib/dateUtils';

/** Things the payload already knows but doesn't say out loud. All pure. */

const cents = (v: number): number => Math.round(v * 100) / 100;

/** "Ana", "Ana and Bo", "Ana, Bo and Caro". */
export const listOf = (names: string[]): string =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

export interface Place {
  place: number;
  ids: string[];
}

/** The podium, with ties standing on the same step. */
export function places(players: WrappedPlayer[]): Place[] {
  const out: Place[] = [];
  for (const p of players) {
    if (p.rank > 3) break;
    const step = out.find((o) => o.place === p.rank);
    if (step) step.ids.push(p.playerId);
    else out.push({ place: p.rank, ids: [p.playerId] });
  }
  return out;
}

/** Who finished alone at the top and the bottom of one night. */
function extremes(data: WrappedResponse, night: number): { top: string | null; bottom: string | null } {
  const seated = data.players
    .filter((p) => p.results[night] !== null && p.results[night] !== undefined)
    .sort((a, b) => b.results[night]! - a.results[night]!);
  if (seated.length < 2) return { top: null, bottom: null };
  const value = (i: number) => seated[i].results[night]!;
  const last = seated.length - 1;
  return {
    top: value(0) > value(1) ? seated[0].playerId : null,
    bottom: value(last) < value(last - 1) ? seated[last].playerId : null,
  };
}

/** How often each player finished a night alone at the top, and alone at the bottom. */
export function nightTally(data: WrappedResponse): Map<string, { tops: number; bottoms: number }> {
  const count = new Map(data.players.map((p) => [p.playerId, { tops: 0, bottoms: 0 }]));
  for (let i = 0; i < data.totals.nights; i++) {
    const { top, bottom } = extremes(data, i);
    if (top) count.get(top)!.tops += 1;
    if (bottom) count.get(bottom)!.bottoms += 1;
  }
  return count;
}

/** Somebody who tops the table a lot and props it up nearly as often. */
export function heroOrZero(
  data: WrappedResponse
): { playerId: string; tops: number; bottoms: number } | null {
  let best: { playerId: string; tops: number; bottoms: number } | null = null;
  for (const [playerId, c] of nightTally(data)) {
    const low = Math.min(c.tops, c.bottoms);
    if (low < 2 || low * 2 < Math.max(c.tops, c.bottoms)) continue;
    const beats = !best || low > Math.min(best.tops, best.bottoms);
    if (beats) best = { playerId, ...c };
  }
  return best;
}

/** What a player finished on, in whatever decided the season. */
export const finalFigure = (data: WrappedResponse, player: WrappedPlayer, money: Money): string =>
  data.scoring === 'POINTS' ? formatPoints(player.points ?? 0) : money(player.profit, true);

/** What the title was won with, and by how much. */
export function championLine(data: WrappedResponse, money: Money): string {
  const [champion] = data.players;
  const figure = finalFigure(data, champion, money);
  if (data.championIds.length > 1) return `Nothing between them: ${figure} each`;

  const byPoints = data.scoring === 'POINTS';
  const score = (p: WrappedPlayer) => (byPoints ? (p.points ?? 0) : p.profit);
  const rest = data.players.filter((p) => p.rank > 1);
  const clear = rest.length ? score(champion) - score(rest[0]) : 0;
  if (clear > 0) {
    return `${figure}, and ${byPoints ? formatPoints(clear) : money(clear)} clear of everybody else`;
  }
  // Level on points is not level: nights won, then money, split them.
  const level = byPoints ? rest.filter((p) => score(p) === score(champion)) : [];
  if (level.length) {
    return `${figure}, level with ${listOf(level.map((p) => firstName(p.name)))}, and it took a fucking tiebreak`;
  }
  return `${figure} over ${plural(champion.nights, 'night')}`;
}

/** Whoever won the most money, which in a points season need not be the champion. */
export function richest(data: WrappedResponse): string[] {
  const top = Math.max(0, ...data.players.map((p) => p.profit));
  return top > 0 ? data.players.filter((p) => p.profit === top).map((p) => p.playerId) : [];
}

const NAMED_LINES = 5;

/**
 * Whose lines carry a name in the race: the first five, plus anyone the words
 * beside it name, or only the player being followed.
 */
export const namedLines = (
  race: WrappedRace,
  { focus, also = [] }: { focus?: string; also?: string[] } = {}
): Set<string> =>
  new Set(focus ? [focus] : [...race.series.slice(0, NAMED_LINES).map((s) => s.playerId), ...also]);

/**
 * The single night which, erased, would have handed the year to somebody else.
 * It reasons from money, so it has nothing to say when points decide.
 */
export function whatIf(data: WrappedResponse): { date: string; championId: string } | null {
  if (data.scoring === 'POINTS' || data.championIds.length !== 1) return null;
  const champion = data.players[0];
  let best: { date: string; championId: string; worth: number } | null = null;
  data.race.dates.forEach((date, i) => {
    const without = (p: WrappedPlayer) => cents(p.profit - (p.results[i] ?? 0));
    const rival = [...data.players].sort((a, b) => without(b) - without(a))[0];
    if (rival.playerId === champion.playerId || without(rival) <= without(champion)) return;
    const worth = champion.results[i] ?? 0;
    if (!best || worth > best.worth) best = { date, championId: rival.playerId, worth };
  });
  return best && { date: (best as any).date, championId: (best as any).championId };
}

/** The night the champion took the lead for good. */
export function leadSince(data: WrappedResponse): { index: number; date: string } | null {
  const { leaders, dates } = data.race;
  if (!dates.length || !data.championId || leaders[leaders.length - 1] !== data.championId) return null;
  let index = leaders.length - 1;
  while (index > 0 && leaders[index - 1] === data.championId) index -= 1;
  return { index, date: dates[index] };
}

/** The longest anyone stayed away and then came back. */
export function absence(data: WrappedResponse): { playerId: string; days: number } | null {
  let best: { playerId: string; days: number } | null = null;
  for (const p of data.players) {
    let last: Date | null = null;
    p.results.forEach((r, i) => {
      if (r === null) return;
      const day = parseLocalDate(data.race.dates[i]);
      const days = last ? Math.round((day.getTime() - last.getTime()) / 86_400_000) : 0;
      if (days > (best?.days ?? 0)) best = { playerId: p.playerId, days };
      last = day;
    });
  }
  return best;
}

/** For each night they missed, who won it, and who did best out of it. */
export function missedWinners(
  data: WrappedResponse,
  playerId: string
): { byNight: (string | null)[]; top: { playerId: string; nights: number } | null } {
  const me = data.players.find((p) => p.playerId === playerId)!;
  const tally = new Map<string, number>();
  const byNight = me.results.map((r, i) => {
    if (r !== null) return null;
    const { top } = extremes(data, i);
    if (top) tally.set(top, (tally.get(top) ?? 0) + 1);
    return top;
  });
  const top = [...tally].sort((a, b) => b[1] - a[1])[0];
  return { byNight, top: top ? { playerId: top[0], nights: top[1] } : null };
}

/** How the whole table played it, in three words. */
export function tableType(data: WrappedResponse): string {
  const { players, race, totals } = data;
  const losers = players.filter((p) => p.profit < 0);
  const lost = losers.reduce((t, p) => t - p.profit, 0);
  const worst = Math.max(0, ...losers.map((p) => -p.profit));
  if (race.leadChanges >= Math.max(4, totals.nights * 0.15)) return 'A Knife Fight';
  if (players.length >= 4 && lost > 0 && worst / lost >= 0.55) return 'A Charity';
  if (totals.rebuys >= totals.seats * 0.5) return 'A Very Slow Robbery';
  if (race.leadChanges === 0 && totals.nights >= 6) return 'A Monarchy';
  return 'A Den of Thieves';
}

export interface Credit {
  role: string;
  name: string;
}

/** The end titles. Only roles somebody earned. */
export function credits(data: WrappedResponse): Credit[] {
  const name = (id: string) => data.players.find((p) => p.playerId === id)!.name;
  const out: Credit[] = [];
  const add = (role: string, who: string) => out.push({ role, name: who });

  if (data.championIds.length) add('Produced by', listOf(data.championIds.map(name)));
  if (data.rebuyKing && data.rebuyKing.value >= 2) add('Financing', name(data.rebuyKing.playerId));
  if (data.worstNight) add('Stunts', name(data.worstNight.playerId));
  const always = data.players.filter((p) => p.nights === data.totals.nights);
  if (always.length > 0 && always.length < data.players.length && data.totals.nights >= 4) {
    add('Never missed a night', listOf(always.map((p) => firstName(p.name))));
  }
  const rare = [...data.players].sort((a, b) => a.nights - b.nights)[0];
  if (rare && data.totals.nights >= 4 && rare.nights / data.totals.nights <= 0.4) {
    add('Special appearance by', rare.name);
  }
  const gone = absence(data);
  if (gone && gone.days >= 45) add(`Missing for ${plural(gone.days, 'day')}`, name(gone.playerId));
  if (data.players.length >= 3) add('A film about', tableType(data));
  return out;
}
