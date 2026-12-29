import { format } from 'date-fns';
import { parseLocalDate } from './dateUtils';
import { CHART } from '@/components/insights/charts/chartTheme';
import { formatPoints } from './seasonPoints';
import type { NightMessageResult } from './nightMessage';
import type { SeasonScoring } from '@/types';

/**
 * Layout for shareable result images.
 *
 * "Copy for WhatsApp" landed, but text gets skimmed in a group chat — images get
 * forwarded. This builds a declarative scene (positions + colours, no canvas), so
 * the layout maths is pure and testable; `renderShareCard` turns a scene into a
 * PNG. Every input already exists in the app — no new data, no schema.
 */

export type SceneItem =
  | {
      kind: 'text';
      text: string;
      x: number;
      y: number;
      size: number;
      color: string;
      weight?: 'normal' | 'bold';
      align?: 'left' | 'center' | 'right';
    }
  | { kind: 'rect'; x: number; y: number; w: number; h: number; color: string; radius?: number }
  | { kind: 'line'; x: number; y: number; w: number; color: string };

export interface Scene {
  width: number;
  height: number;
  background: string;
  items: SceneItem[];
}

// Square-ish and 1080 wide: reads well inline in every chat client.
const W = 1080;
const PAD = 72;
const BG = '#0B1220';
const FG = '#F8FAFC';
const MUTED = '#94A3B8';
const ACCENT = '#22C55E';

const ROW_H = 76;
const SECTION_GAP = 48;

const signed = (amount: number, currency: string) =>
  `${amount >= 0 ? '+' : '-'}${currency}${Math.abs(amount).toFixed(0)}`;

const plain = (amount: number, currency: string) =>
  `${currency}${Math.abs(amount).toFixed(0)}`;

/** Colour by sign, matching the charts and the rest of the UI. */
const profitColor = (amount: number) =>
  amount > 0 ? CHART.positive : amount < 0 ? CHART.negative : MUTED;

/** A name somebody typed: the one part of a line that may be cut short. */
interface Name {
  name: string;
}

type Line = string | ReadonlyArray<string | Name>;

/** How far a line shrinks before its names are cut. */
const FLOOR = 0.7;

/** Clear space between the two sides of a row. */
const ROW_GAP = 32;

/** A glyph's width in ems, rounded up: the real font differs from phone to phone. */
const glyphWidth = (char: string): number => {
  if (/[\p{M}\u200d\ufe0f]/u.test(char)) return 0;
  if (/[\u2000-\u206f]/.test(char)) return 1;
  if (char > '\u20ff') return 1.3;
  if (/[iljtfrI\s.,:;!|'’"“”()·-]/.test(char)) return 0.4;
  if (/[WM@%mw]/.test(char)) return 1;
  return /\p{Lu}/u.test(char) ? 0.76 : 0.64;
};

/** Never less than what the text takes up on the card, for any common font. */
export const textWidth = (text: string, size: number, bold = false): number => {
  const ems = [...text.normalize('NFD')].reduce((sum, char) => sum + glyphWidth(char), 0);
  return ems * size * (bold ? 1 : 0.94);
};

/**
 * A line that fits its space: as it is if it can be, then smaller, and at the
 * smallest size with its longest name cut. Labels and figures are never cut.
 */
export function fitLine(
  line: Line,
  size: number,
  maxWidth: number,
  bold = false
): { text: string; size: number } {
  const parts = typeof line === 'string' ? [line] : [...line];
  const text = () => parts.map((part) => (typeof part === 'string' ? part : part.name)).join('');
  const fits = () => textWidth(text(), size, bold) <= maxWidth;

  const floor = Math.round(size * FLOOR);
  while (!fits() && size > floor) size = Math.max(floor, size - 2);

  while (!fits()) {
    const names = parts.flatMap((part, at) =>
      typeof part === 'string' ? [] : [{ at, chars: [...part.name.replace(/…$/, '')] }]
    );
    const longest = names.sort((a, b) => b.chars.length - a.chars.length)[0];
    if (!longest || longest.chars.length < 2) break;
    parts[longest.at] = { name: `${longest.chars.slice(0, -1).join('').trimEnd()}…` };
  }
  return { text: text(), size };
}

interface Builder {
  items: SceneItem[];
  y: number;
}

const heading = (b: Builder, text: string) => {
  b.items.push({ kind: 'text', text, x: PAD, y: b.y, size: 30, color: MUTED, weight: 'bold' });
  b.y += 52;
};

const divider = (b: Builder) => {
  b.items.push({ kind: 'line', x: PAD, y: b.y, w: W - PAD * 2, color: '#1E293B' });
  b.y += SECTION_GAP;
};

/** Two sides on one baseline. The side with a name in it makes room for the other. */
const row = (b: Builder, left: Line, right: Line, rightColor: string) => {
  const space = W - PAD * 2 - ROW_GAP;
  const size = 40;
  let l = { text: '', size };
  let r = { text: '', size };
  if (typeof left === 'string') {
    l = { text: left, size };
    r = fitLine(right, size, space - textWidth(left, size), true);
  } else {
    r = fitLine(right, size, space, true);
    l = fitLine(left, size, space - textWidth(r.text, r.size, true));
  }
  b.items.push({ kind: 'text', text: l.text, x: PAD, y: b.y, size: l.size, color: FG });
  b.items.push({
    kind: 'text',
    text: r.text,
    x: W - PAD,
    y: b.y,
    size: r.size,
    color: rightColor,
    weight: 'bold',
    align: 'right',
  });
  b.y += ROW_H;
};

const footer = (b: Builder): Scene => {
  b.y += 8;
  b.items.push({
    kind: 'text',
    text: 'Poker Tracker Pro',
    x: W / 2,
    y: b.y,
    size: 26,
    color: '#475569',
    align: 'center',
  });
  b.y += PAD;
  return { width: W, height: Math.round(b.y), background: BG, items: b.items };
};

const start = (title: Line, subtitle: Line): Builder => {
  const b: Builder = { items: [], y: PAD + 56 };
  const head = fitLine(title, 60, W - PAD * 2, true);
  b.items.push({ kind: 'text', ...head, x: PAD, y: b.y, color: FG, weight: 'bold' });
  b.y += 56;
  b.items.push({ kind: 'text', ...fitLine(subtitle, 32, W - PAD * 2), x: PAD, y: b.y, color: ACCENT });
  // Header needs real air before the first row, or the card reads as cramped.
  b.y += SECTION_GAP + 44;
  return b;
};

/**
 * Font size for the belt hero, stepped down so a long name plus a nickname still
 * fits the card width. Approximates at ~0.55em average glyph width.
 */
export function heroSize(text: string): number {
  const usable = W - PAD * 2;
  for (const size of [104, 88, 72, 60, 48]) {
    if (text.length * size * 0.55 <= usable) return size;
  }
  return 40;
}

/** One centred line — used where a card has a single subject rather than a list. */
const centered = (b: Builder, text: string, size: number, color: string, bold = false) => {
  b.items.push({
    kind: 'text',
    text,
    x: W / 2,
    y: b.y,
    size,
    color,
    align: 'center',
    ...(bold ? { weight: 'bold' as const } : {}),
  });
  b.y += size + 24;
};

export interface NightCardInput {
  date: string;
  currency: string;
  results: NightMessageResult[];
  settlements: Array<{ from: string; to: string; amount: number }>;
  belt?: { line: string };
}

/** The night's results, transfers and belt line — the image twin of the WhatsApp text. */
export function buildNightCardScene(input: NightCardInput): Scene {
  const { date, currency, results, settlements, belt } = input;

  const b = start('Poker Night', format(parseLocalDate(date), 'EEEE, MMMM d'));

  // Same ordering as the text message so the two never disagree.
  const sorted = [...results].sort((a, b2) => b2.profit - a.profit || a.name.localeCompare(b2.name));

  for (const r of sorted) {
    // Titles earned that night ride along with the name, as they do in the text.
    const badges = r.titles.map((t) => t.emoji).join(' ');
    row(b, [badges ? `${badges}  ` : '', { name: r.name }], signed(r.profit, currency), profitColor(r.profit));
  }

  if (settlements.length > 0) {
    divider(b);
    heading(b, 'SETTLE UP');
    for (const s of settlements) {
      row(b, [{ name: s.from }, '  →  ', { name: s.to }], plain(s.amount, currency), FG);
    }
  }

  if (belt) {
    divider(b);
    b.items.push({ kind: 'text', text: `🥇 ${belt.line}`, x: PAD, y: b.y, size: 34, color: FG });
    b.y += 60;
  }

  return footer(b);
}

export interface BeltCardInput {
  holderName: string;
  takenFromName?: string | null;
  wonByForfeit?: boolean;
  nightsHeld: number;
  defenses: number;
}

/** A belt change — the single most forwardable moment in the group's story. */
export function buildBeltCardScene(input: BeltCardInput): Scene {
  const { holderName, takenFromName, wonByForfeit, nightsHeld, defenses } = input;

  const subtitle = !takenFromName
    ? 'Reigning champion'
    : wonByForfeit
      ? ['Claimed after ', { name: takenFromName }, ' missed three nights']
      : ['Taken from ', { name: takenFromName }];
  const b = start('🥇 The Belt', subtitle);

  // A hero layout rather than a list: this card has one subject, and centring the
  // whole block keeps the name from floating above left-aligned rows.
  b.y += 40;
  // A long name plus a nickname would run off a fixed-size hero, and this image
  // gets posted — so step the size down as the name grows.
  centered(b, holderName, heroSize(holderName), ACCENT, true);
  b.y += 16;
  centered(
    b,
    `${nightsHeld} ${nightsHeld === 1 ? 'night' : 'nights'} held · ` +
      `${defenses} ${defenses === 1 ? 'defense' : 'defenses'}`,
    36,
    MUTED
  );
  b.y += 24;

  return footer(b);
}

export interface SeasonCardInput {
  period: string;
  currency: string;
  totalSessions: number;
  totalPot: number;
  /** What the champion's value is counted in. Money unless told otherwise. */
  scoring?: SeasonScoring;
  champion?: { playerName: string; value: number } | null;
  attendanceKing?: { playerName: string; value: number } | null;
  biggestMover?: { playerName: string; positionsGained: number } | null;
  bestSingleNight?: { playerName: string; value: number } | null;
  mostRebuys?: { playerName: string; value: number } | null;
}

/** Season Wrapped, as a card people actually post. */
export function buildSeasonCardScene(input: SeasonCardInput): Scene {
  const b = start([{ name: input.period }, ' Wrapped'], `${input.totalSessions} nights · ${plain(input.totalPot, input.currency)} across the table`);

  if (input.champion) {
    const { playerName, value } = input.champion;
    const figure = input.scoring === 'POINTS' ? formatPoints(value) : signed(value, input.currency);
    row(b, '👑  Champion', [{ name: playerName }, `  ${figure}`], ACCENT);
  }
  if (input.bestSingleNight) {
    row(b, '🔥  Best night', [{ name: input.bestSingleNight.playerName }, `  ${signed(input.bestSingleNight.value, input.currency)}`], FG);
  }
  if (input.attendanceKing) {
    row(b, '📅  Most nights', [{ name: input.attendanceKing.playerName }, `  ${input.attendanceKing.value}`], FG);
  }
  if (input.biggestMover) {
    row(b, '📈  Biggest mover', [{ name: input.biggestMover.playerName }, `  +${input.biggestMover.positionsGained}`], FG);
  }
  if (input.mostRebuys) {
    row(b, '🏧  Most rebuys', [{ name: input.mostRebuys.playerName }, `  ${input.mostRebuys.value}`], FG);
  }

  return footer(b);
}

export interface PersonalCardInput {
  name: string;
  period: string;
  groupName: string;
  currency: string;
  persona: string;
  rank: string;
  /** Set when points decided the rank. */
  points?: number | null;
  nights: string;
  profit: number;
  bestNight?: number | null;
  nemesis?: string | null;
}

/** One player's Wrapped, for the group chat. */
export function buildPersonalCardScene(input: PersonalCardInput): Scene {
  const b = start(
    [{ name: input.name }, "'s ", { name: input.period }],
    [{ name: input.groupName }]
  );
  row(b, 'Card dealt', input.persona, ACCENT);
  row(b, 'Finished', input.rank, FG);
  if (input.points != null) row(b, 'Points', formatPoints(input.points), FG);
  row(b, 'The damage', signed(input.profit, input.currency), profitColor(input.profit));
  row(b, 'Showed up', input.nights, FG);
  if (input.bestNight) row(b, 'Best night', signed(input.bestNight, input.currency), FG);
  if (input.nemesis) row(b, 'Nemesis', [{ name: input.nemesis }], FG);
  return footer(b);
}
