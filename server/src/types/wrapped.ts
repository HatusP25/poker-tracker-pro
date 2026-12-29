import type { SeasonScoring } from '../services/seasonRules';

/** Poker Wrapped payload. Facts only: the client owns every word of copy (D-007). */

export interface WrappedPeriod {
  kind: 'year' | 'season';
  /** "2026" for a year, the season's id for a season. */
  id: string;
  label: string;
}

export interface WrappedPeriodOption extends WrappedPeriod {
  nights: number;
}

export interface WrappedNightFact {
  playerId: string;
  sessionId: string;
  date: string; // ISO string
  value: number;
  /** What they put in that night, and how many times they went back for more. */
  buyIn: number;
  rebuys: number;
}

export interface WrappedStreak {
  playerId: string;
  count: number;
}

export interface WrappedMatchup {
  opponentId: string;
  /** Nights the subject finished ahead of the opponent, and the reverse. */
  ahead: number;
  behind: number;
  shared: number;
}

export interface WrappedRivalry {
  aId: string;
  bId: string;
  aAhead: number;
  bAhead: number;
  shared: number;
}

export type PersonaId =
  | 'boss'
  | 'atm'
  | 'furniture'
  | 'ghost'
  | 'heater'
  | 'escape-artist'
  | 'sniper'
  | 'rollercoaster'
  | 'sponsor'
  | 'rock'
  | 'late-bloomer'
  | 'regular';

export interface WrappedPersona {
  id: PersonaId;
  /** What earned it. Meaning depends on the id; see `assignPersonas`. */
  value: number;
  value2?: number;
}

export interface WrappedPlayer {
  playerId: string;
  name: string;
  nickname: string | null;
  /** Standard competition ranking: two tied for second, and nobody third. */
  rank: number;
  nights: number;
  wins: number;
  losses: number;
  profit: number;
  /** Null when money decides the period. */
  points: number | null;
  rebuys: number;
  longestWinStreak: number;
  longestLossStreak: number;
  /** Night by night, aligned with `race.dates`. Null for a night they missed. */
  results: (number | null)[];
  bestNight: WrappedNightFact | null;
  worstNight: WrappedNightFact | null;
  /** The opponent who got the better of them most, and the reverse. */
  nemesis: WrappedMatchup | null;
  favourite: WrappedMatchup | null;
  persona: WrappedPersona;
}

export interface WrappedRace {
  dates: string[];
  /** Running money total after each night, one value per date, whatever decides the season. */
  series: { playerId: string; totals: number[] }[];
  /** Who led after each night, by whatever decides the season. */
  leaders: (string | null)[];
  leadChanges: number;
}

export interface WrappedBelt {
  holderId: string;
  nightsHeld: number;
  defenses: number;
  /** Times it changed hands inside this period. */
  titleChanges: number;
}

export interface WrappedData {
  period: WrappedPeriod;
  /** What decides the order of the players, and so the champion. */
  scoring: SeasonScoring;
  totals: { nights: number; pot: number; rebuys: number; seats: number; players: number;
    /** What the whole table made, put together. Zero, if everyone can count. */
    take: number;
  };
  firstNight: string | null;
  lastNight: string | null;
  /** Every month from the first night to the last, quiet ones included. */
  months: { month: string; nights: number }[];
  biggestPot: { sessionId: string; date: string; value: number; players: number } | null;
  rebuyKing: { playerId: string; value: number } | null;
  race: WrappedRace;
  bestNight: WrappedNightFact | null;
  worstNight: WrappedNightFact | null;
  /** Anyone else whose worst night was exactly as bad. */
  worstTies: WrappedNightFact[];
  hotStreak: WrappedStreak | null;
  coldStreak: WrappedStreak | null;
  rivalry: WrappedRivalry | null;
  belt: WrappedBelt | null;
  championId: string | null;
  /** More than one when the top is tied. */
  championIds: string[];
  players: WrappedPlayer[]; // by rank
}

export interface WrappedResponse extends WrappedData {
  group: { id: string; name: string; currency: string };
  periods: WrappedPeriodOption[];
}
