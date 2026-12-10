import { format } from 'date-fns';
import { parseLocalDate } from '@/lib/dateUtils';
import type { PersonaId, WrappedPersona } from '@/types';

/** Every sentence Poker Wrapped says. The server sends facts, never prose (D-007). */

export type Money = (value: number, signed?: boolean) => string;

export const plural = (n: number, one: string, many = `${one}s`): string =>
  `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

export const ordinal = (n: number): string => {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
};

/** "January 4" */
export const dayOf = (iso: string): string => format(parseLocalDate(iso), 'MMMM d');
/** "Jan 2026" */
export const monthOf = (iso: string): string => format(parseLocalDate(iso), 'MMM yyyy');
/** "Jan", from "2026-01". */
export const monthName = (month: string, style: 'MMM' | 'MMMM' = 'MMM'): string =>
  format(parseLocalDate(`${month}-01`), style);

/** What a player is called in three-foot-high chips. */
export const firstName = (name: string): string => name.trim().split(/\s+/)[0].slice(0, 11);

export interface PersonaCopy {
  title: string;
  rank: string;
  suit: '♠' | '♥' | '♦' | '♣' | '★';
  line: string;
}

type Deal = Omit<PersonaCopy, 'line'> & {
  line: (p: WrappedPersona, money: Money) => string;
};

const PERSONAS: Record<PersonaId, Deal> = {
  boss: { title: 'The Boss', rank: 'K', suit: '♠', line: (p, m) => `Took home ${m(p.value)}` },
  atm: {
    title: 'The ATM',
    rank: '2',
    suit: '♦',
    line: (p) => `Bought back in ${plural(p.value, 'time')}`,
  },
  furniture: {
    title: 'The Furniture',
    rank: '10',
    suit: '♣',
    line: (p) => `Here for all ${plural(p.value, 'night')}`,
  },
  ghost: {
    title: 'The Ghost',
    rank: '?',
    suit: '★',
    line: (p) => `Sighted on ${p.value} of ${plural(p.value2 ?? 0, 'night')}`,
  },
  heater: { title: 'The Heater', rank: 'A', suit: '♥', line: (p) => `Won ${p.value} in a row` },
  'escape-artist': {
    title: 'The Escape Artist',
    rank: 'J',
    suit: '♠',
    line: (p) =>
      p.value === 1
        ? 'Rebought twice and still won'
        : `Rebought twice and still won, ${p.value} times`,
  },
  sniper: {
    title: 'The Sniper',
    rank: 'A',
    suit: '♠',
    line: (p) => `Won ${p.value} of ${plural(p.value2 ?? 0, 'night')}`,
  },
  rollercoaster: {
    title: 'The Rollercoaster',
    rank: 'J',
    suit: '♥',
    line: (p, m) => `From ${m(p.value, true)} to ${m(p.value2 ?? 0, true)}`,
  },
  sponsor: {
    title: 'The Sponsor',
    rank: 'Q',
    suit: '♦',
    line: (p, m) => `Donated ${m(Math.abs(p.value))} to the cause`,
  },
  rock: {
    title: 'The Rock',
    rank: '8',
    suit: '♣',
    line: (p, m) => `About ${m(p.value)} either way, every night`,
  },
  'late-bloomer': {
    title: 'The Late Bloomer',
    rank: '9',
    suit: '♥',
    line: (p, m) => `${m(p.value)} better in the second half`,
  },
  regular: {
    title: 'The Regular',
    rank: '7',
    suit: '♣',
    line: (p) => `${plural(p.value, 'night')} in the same chair`,
  },
};

export const personaCopy = (persona: WrappedPersona, money: Money): PersonaCopy => {
  const { title, rank, suit, line } = PERSONAS[persona.id];
  return { title, rank, suit, line: line(persona, money) };
};

/** "2nd of 8", or "tied for 2nd of 8". */
export const standing = (rank: number, players: { rank: number }[]): string =>
  `${players.filter((p) => p.rank === rank).length > 1 ? 'tied for ' : ''}${ordinal(rank)} of ${players.length}`;
