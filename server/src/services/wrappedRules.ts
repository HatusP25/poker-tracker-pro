import { calculateProfit, round } from '../utils/calculations';
import type { SessionRow } from './insightsService';
import { comparePoints, type SeasonPoints } from './seasonPointsRules';
import type { BeltLineage } from '../types/banter';
import type {
  PersonaId,
  WrappedBelt,
  WrappedData,
  WrappedMatchup,
  WrappedNightFact,
  WrappedPeriod,
  WrappedPersona,
  WrappedPlayer,
  WrappedRace,
  WrappedRivalry,
  WrappedStreak,
} from '../types/wrapped';

/**
 * Poker Wrapped, computed. Pure functions over rows that have already been
 * fetched, narrowed to the active roster and cut to the period.
 *
 * `belt` is the group's whole lineage up to the period's end: the belt does not
 * reset in January, so its holder is a career fact even in a one-year show.
 */

export const MIN_STREAK = 3;
export const MIN_SHARED_NIGHTS = 3;

export type WrappedSessionRow = SessionRow & { createdAt: string };

export interface WrappedInput {
  sessions: WrappedSessionRow[];
  belt: BeltLineage;
  period: WrappedPeriod;
  nicknames: ReadonlyMap<string, string | null>;
  /** Everything won minus everything lost, before anyone was filtered out. */
  take: number;
  /** Only when points decide the period. Counted over every player, before the roster filter. */
  points?: SeasonPoints | null;
}

interface PlayerNight {
  sessionId: string;
  date: string;
  profit: number;
  rebuys: number;
}

const inOrder = (rows: WrappedSessionRow[]): WrappedSessionRow[] =>
  [...rows].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.createdAt.localeCompare(b.createdAt) ||
      a.id.localeCompare(b.id)
  );

const potOf = (s: WrappedSessionRow): number =>
  s.nightPot ?? s.entries.reduce((sum, e) => sum + e.buyIn, 0);

const seatsOf = (s: WrappedSessionRow): number => s.nightPlayerCount ?? s.entries.length;

const sum = (values: number[]): number => values.reduce((total, v) => total + v, 0);

/** The run of `YYYY-MM` months from the first night to the last, gaps included. */
function monthsBetween(sessions: WrappedSessionRow[]): WrappedData['months'] {
  if (sessions.length === 0) return [];
  const counts = new Map<string, number>();
  for (const s of sessions) {
    const key = s.date.slice(0, 7);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const last = sessions[sessions.length - 1].date.slice(0, 7);
  let [year, month] = sessions[0].date.split('-').map(Number);
  const out: WrappedData['months'] = [];
  for (;;) {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    out.push({ month: key, nights: counts.get(key) ?? 0 });
    if (key >= last) return out;
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
}

function computeRace(
  sessions: WrappedSessionRow[],
  playerIds: string[],
  points: SeasonPoints | null
): WrappedRace {
  const orderAfter = new Map(points?.nights.map((n) => [n.sessionId, n.order]));
  const running = new Map(playerIds.map((id) => [id, 0]));
  const totals = new Map<string, number[]>(playerIds.map((id) => [id, []]));
  const seated = new Set<string>();
  const leaders: (string | null)[] = [];
  let leader: string | null = null;
  let leadChanges = 0;

  for (const s of sessions) {
    for (const e of s.entries) {
      running.set(e.playerId, (running.get(e.playerId) ?? 0) + calculateProfit(e.cashOut, e.buyIn));
      seated.add(e.playerId);
    }
    for (const id of playerIds) totals.get(id)!.push(round(running.get(id)!));

    // The holder keeps a tie, so a draw at the top is not a change of hands.
    let next: string | null = leader;
    if (points) {
      next = orderAfter.get(s.id)?.find((id) => running.has(id)) ?? null;
    } else {
      for (const id of playerIds) {
        if (!seated.has(id)) continue;
        if (next === null || round(running.get(id)!) > round(running.get(next)!)) next = id;
      }
    }
    if (leader !== null && next !== leader) leadChanges += 1;
    leader = next;
    leaders.push(leader);
  }

  return {
    dates: sessions.map((s) => s.date),
    series: playerIds.map((playerId) => ({ playerId, totals: totals.get(playerId)! })),
    leaders,
    leadChanges,
  };
}

const longestRun = (nights: PlayerNight[], counts: (profit: number) => boolean): number => {
  let best = 0;
  let run = 0;
  for (const n of nights) {
    run = counts(n.profit) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
};

/** `matchups.get(a).get(b)`: a's record against b over the nights both played. */
function computeMatchups(sessions: WrappedSessionRow[]): Map<string, Map<string, WrappedMatchup>> {
  const table = new Map<string, Map<string, WrappedMatchup>>();
  for (const s of sessions) {
    for (const me of s.entries) {
      for (const them of s.entries) {
        if (me.playerId === them.playerId) continue;
        const row = table.get(me.playerId) ?? new Map<string, WrappedMatchup>();
        table.set(me.playerId, row);
        const m = row.get(them.playerId) ?? {
          opponentId: them.playerId,
          ahead: 0,
          behind: 0,
          shared: 0,
        };
        const diff = round(
          calculateProfit(me.cashOut, me.buyIn) - calculateProfit(them.cashOut, them.buyIn)
        );
        m.shared += 1;
        if (diff > 0) m.ahead += 1;
        if (diff < 0) m.behind += 1;
        row.set(them.playerId, m);
      }
    }
  }
  return table;
}

/** The pair that met often and settled least: many nights, small gap. */
function pickRivalry(
  matchups: Map<string, Map<string, WrappedMatchup>>,
  order: string[]
): WrappedRivalry | null {
  let best: (WrappedRivalry & { score: number }) | null = null;
  order.forEach((aId, i) => {
    for (const bId of order.slice(i + 1)) {
      const m = matchups.get(aId)?.get(bId);
      if (!m || m.shared < MIN_SHARED_NIGHTS || m.ahead + m.behind === 0) continue;
      const score = m.shared - 1.5 * Math.abs(m.ahead - m.behind);
      if (!best || score > best.score) {
        best = { aId, bId, aAhead: m.ahead, bAhead: m.behind, shared: m.shared, score };
      }
    }
  });
  if (!best) return null;
  const { score: _score, ...rivalry } = best as WrappedRivalry & { score: number };
  return rivalry;
}

/** The opponent with the widest margin in one direction, or null if nobody has one. */
function pickOpponent(
  row: Map<string, WrappedMatchup> | undefined,
  margin: (m: WrappedMatchup) => number
): WrappedMatchup | null {
  let best: WrappedMatchup | null = null;
  for (const m of row?.values() ?? []) {
    if (m.shared < MIN_SHARED_NIGHTS || margin(m) <= 0) continue;
    if (
      !best ||
      margin(m) > margin(best) ||
      (margin(m) === margin(best) && m.shared > best.shared)
    ) {
      best = m;
    }
  }
  return best;
}

export interface PersonaInput {
  playerId: string;
  rank: number;
  nights: number;
  wins: number;
  losses: number;
  profit: number;
  rebuys: number;
  longestWinStreak: number;
  best: number;
  worst: number;
  /** Mean size of a night's result, ignoring its sign. */
  avgSwing: number;
  /** Nights won after two or more rebuys. */
  escapes: number;
  /** Second-half profit minus first-half profit. */
  bloom: number;
}

/**
 * Deal every player one persona card. Candidates are scored and dealt greedily,
 * and a card goes out once, so two people never compare identical cards. Only
 * `regular` repeats: it is the guarantee that nobody is left without one.
 */
export function assignPersonas(
  players: PersonaInput[],
  groupNights: number
): Map<string, WrappedPersona> {
  const max = (pick: (p: PersonaInput) => number) => Math.max(...players.map(pick));
  const min = (pick: (p: PersonaInput) => number) => Math.min(...players.map(pick));
  const lastRank = max((p) => p.rank);

  type Candidate = { playerId: string; score: number; persona: WrappedPersona };
  const candidates: Candidate[] = [];

  for (const p of players) {
    const add = (id: PersonaId, score: number, value: number, value2?: number) =>
      candidates.push({
        playerId: p.playerId,
        score,
        persona: value2 === undefined ? { id, value } : { id, value, value2 },
      });
    const established = p.nights >= 3;

    if (p.rank === 1 && p.profit > 0) add('boss', 100, p.profit);
    if (p.rebuys >= 3 && p.rebuys === max((o) => o.rebuys)) add('atm', 85, p.rebuys);
    if (groupNights >= 4 && p.nights / groupNights <= 0.4 && p.nights === min((o) => o.nights))
      add('ghost', 80, p.nights, groupNights);
    if (p.rank === lastRank && p.profit < 0) add('sponsor', 78, p.profit);
    if (p.longestWinStreak >= MIN_STREAK && p.longestWinStreak === max((o) => o.longestWinStreak))
      add('heater', 75, p.longestWinStreak);
    if (p.escapes > 0 && p.escapes === max((o) => o.escapes)) add('escape-artist', 72, p.escapes);
    if (established && p.wins / p.nights >= 0.6) add('sniper', 68, p.wins, p.nights);
    if (groupNights >= 4 && p.nights === groupNights) add('furniture', 64, p.nights);
    if (
      established &&
      p.best > 0 &&
      p.worst < 0 &&
      p.best - p.worst === max((o) => o.best - o.worst)
    )
      add('rollercoaster', 62, p.best, p.worst);
    if (p.nights >= 4 && p.bloom > 0 && p.bloom === max((o) => o.bloom))
      add('late-bloomer', 58, p.bloom);
    if (established && p.avgSwing === min((o) => (o.nights >= 3 ? o.avgSwing : Infinity)))
      add('rock', 55, p.avgSwing);
  }

  candidates.sort((a, b) => b.score - a.score || a.playerId.localeCompare(b.playerId));

  const dealt = new Map<string, WrappedPersona>();
  const used = new Set<PersonaId>();
  for (const c of candidates) {
    if (dealt.has(c.playerId) || used.has(c.persona.id)) continue;
    dealt.set(c.playerId, c.persona);
    used.add(c.persona.id);
  }
  for (const p of players) {
    if (!dealt.has(p.playerId)) dealt.set(p.playerId, { id: 'regular', value: p.nights });
  }
  return dealt;
}

const extreme = (
  facts: WrappedNightFact[],
  better: (a: number, b: number) => boolean
): WrappedNightFact | null =>
  facts.reduce<WrappedNightFact | null>(
    (best, f) => (!best || better(f.value, best.value) ? f : best),
    null
  );

export function computeWrapped({
  sessions,
  belt,
  period,
  nicknames,
  take,
  points = null,
}: WrappedInput): WrappedData {
  const ordered = inOrder(sessions);

  // ---- One row per player, nights in order ----
  const nightsBy = new Map<string, PlayerNight[]>();
  const names = new Map<string, string>();
  const facts: WrappedNightFact[] = [];
  for (const s of ordered) {
    for (const e of s.entries) {
      const profit = round(calculateProfit(e.cashOut, e.buyIn));
      names.set(e.playerId, e.playerName);
      const list = nightsBy.get(e.playerId) ?? [];
      list.push({ sessionId: s.id, date: s.date, profit, rebuys: e.rebuyCount });
      nightsBy.set(e.playerId, list);
      facts.push({
        playerId: e.playerId,
        sessionId: s.id,
        date: s.date,
        value: profit,
        buyIn: e.buyIn,
        rebuys: e.rebuyCount,
      });
    }
  }

  const totals = [...nightsBy].map(([playerId, nights]) => ({
    playerId,
    name: names.get(playerId)!,
    nights,
    profit: round(sum(nights.map((n) => n.profit))),
    rebuys: sum(nights.map((n) => n.rebuys)),
  }));
  const pointsOf = new Map(points?.table.map((row) => [row.playerId, row]));
  const compare = (a: (typeof totals)[number], b: (typeof totals)[number]): number =>
    points
      ? comparePoints(pointsOf.get(a.playerId)!, pointsOf.get(b.playerId)!)
      : b.profit - a.profit;
  totals.sort((a, b) => compare(a, b) || a.name.localeCompare(b.name));

  const order = totals.map((t) => t.playerId);
  // First place among equals: everyone level shares the better rank.
  const rankOf = (i: number) => totals.findIndex((t) => compare(t, totals[i]) === 0) + 1;
  const matchups = computeMatchups(ordered);

  const best = (own: WrappedNightFact[]) =>
    extreme(own.filter((f) => f.value > 0), (a, b) => a > b);
  const worst = (own: WrappedNightFact[]) =>
    extreme(own.filter((f) => f.value < 0), (a, b) => a < b);

  // ---- Personas ----
  const personas = assignPersonas(
    totals.map((t, i) => {
      const profits = t.nights.map((n) => n.profit);
      const half = Math.floor(profits.length / 2);
      return {
        playerId: t.playerId,
        rank: rankOf(i),
        nights: profits.length,
        wins: profits.filter((p) => p > 0).length,
        losses: profits.filter((p) => p < 0).length,
        profit: t.profit,
        rebuys: t.rebuys,
        longestWinStreak: longestRun(t.nights, (p) => p > 0),
        best: Math.max(...profits),
        worst: Math.min(...profits),
        avgSwing: round(sum(profits.map(Math.abs)) / profits.length),
        escapes: t.nights.filter((n) => n.profit > 0 && n.rebuys >= 2).length,
        bloom: round(sum(profits.slice(half)) - sum(profits.slice(0, half))),
      };
    }),
    ordered.length
  );

  const players: WrappedPlayer[] = totals.map((t, i) => {
    const own = facts.filter((f) => f.playerId === t.playerId);
    return {
      playerId: t.playerId,
      name: t.name,
      nickname: nicknames.get(t.playerId) ?? null,
      rank: rankOf(i),
      nights: t.nights.length,
      wins: t.nights.filter((n) => n.profit > 0).length,
      losses: t.nights.filter((n) => n.profit < 0).length,
      profit: t.profit,
      points: pointsOf.get(t.playerId)?.points ?? null,
      rebuys: t.rebuys,
      longestWinStreak: longestRun(t.nights, (p) => p > 0),
      longestLossStreak: longestRun(t.nights, (p) => p < 0),
      results: ordered.map(
        (night) => own.find((f) => f.sessionId === night.id)?.value ?? null
      ),
      bestNight: best(own),
      worstNight: worst(own),
      nemesis: pickOpponent(matchups.get(t.playerId), (m) => m.behind - m.ahead),
      favourite: pickOpponent(matchups.get(t.playerId), (m) => m.ahead - m.behind),
      persona: personas.get(t.playerId)!,
    };
  });

  // ---- Group-wide superlatives ----
  const streak = (pick: (p: WrappedPlayer) => number): WrappedStreak | null => {
    const top = [...players].sort((a, b) => pick(b) - pick(a))[0];
    return top && pick(top) >= MIN_STREAK ? { playerId: top.playerId, count: pick(top) } : null;
  };

  const topRebuyer = [...players].sort((a, b) => b.rebuys - a.rebuys)[0];
  const potNight = ordered.reduce<WrappedSessionRow | null>(
    (top, s) => (potOf(s) > 0 && (!top || potOf(s) > potOf(top)) ? s : top),
    null
  );

  const worstNight = worst(facts);
  const first = ordered[0]?.date ?? null;
  const last = ordered[ordered.length - 1]?.date ?? null;

  const beltFact: WrappedBelt | null =
    belt.current && first && last
      ? {
          holderId: belt.current.playerId,
          nightsHeld: belt.current.nightsHeld,
          defenses: belt.current.defenses,
          titleChanges: belt.history.filter(
            (r) => r.toDate !== null && r.toDate >= first && r.toDate <= last
          ).length,
        }
      : null;

  return {
    period,
    scoring: points ? 'POINTS' : 'MONEY',
    totals: {
      nights: ordered.length,
      pot: round(sum(ordered.map(potOf))),
      rebuys: sum(players.map((p) => p.rebuys)),
      seats: sum(ordered.map(seatsOf)),
      players: players.length,
      take: round(take),
    },
    firstNight: first,
    lastNight: last,
    months: monthsBetween(ordered),
    biggestPot: potNight
      ? {
          sessionId: potNight.id,
          date: potNight.date,
          value: round(potOf(potNight)),
          players: seatsOf(potNight),
        }
      : null,
    rebuyKing:
      topRebuyer && topRebuyer.rebuys > 0
        ? { playerId: topRebuyer.playerId, value: topRebuyer.rebuys }
        : null,
    race: computeRace(ordered, order, points),
    bestNight: best(facts),
    worstNight,
    worstTies: facts.filter(
      (f, i) =>
        f.value === worstNight?.value &&
        f.playerId !== worstNight.playerId &&
        facts.findIndex((o) => o.playerId === f.playerId && o.value === f.value) === i
    ),
    hotStreak: streak((p) => p.longestWinStreak),
    coldStreak: streak((p) => p.longestLossStreak),
    rivalry: pickRivalry(matchups, order),
    belt: beltFact,
    championId: players[0]?.playerId ?? null,
    championIds: players.filter((p) => p.rank === 1).map((p) => p.playerId),
    players,
  };
}
