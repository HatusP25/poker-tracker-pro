/**
 * A demo group with two full years of nights, for working on Poker Wrapped.
 *
 *   cd server && npx tsx scripts/seed-wrapped-demo.ts
 *
 * Only ever adds. Unlike prisma/seed.ts, which empties the database first, this
 * creates one clearly labelled group of its own and touches nothing else. It
 * refuses to run anywhere but a local development database, and if the demo
 * group already exists it stops.
 *
 * Every night is zero-sum and the numbers are the same on every run.
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const GROUP = 'Full House (demo)';
const BUY_IN = 10;

const url = new URL(process.env.DATABASE_URL ?? 'postgresql://missing/none');
if (!['localhost', '127.0.0.1', '::1'].includes(url.hostname) || !/_dev$/.test(url.pathname)) {
  console.error(`Refusing: ${url.hostname}${url.pathname} is not a local *_dev database.`);
  process.exit(1);
}

const prisma = new PrismaClient();

// Park–Miller, so the demo is the same every time it is built.
let state = 20261210;
const rnd = () => (state = (state * 16807) % 2147483647) / 2147483647;
const gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
const pick = <T>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)];

/**
 * A cast with some character: `edge` is skill in buy-ins a night, `swing` is how
 * wild, `shows` is how often they turn up, `loose` is how readily they rebuy.
 */
interface Seat {
  name: string;
  nickname?: string;
  edge: number;
  swing: number;
  shows: number;
  loose: number;
  /** Shift in edge across the year: positive finishes strong. */
  trend?: number;
  /** Months (1-12) they were away. */
  away?: number[];
  luckyVenue?: string;
}

const CAST: Seat[] = [
  { name: 'Lucho', edge: 0.35, swing: 1.3, shows: 0.92, loose: 0.3, trend: -0.9 },
  { name: 'Hatus', edge: 0.1, swing: 1.6, shows: 0.95, loose: 0.55, trend: 1.1 },
  { name: 'Muel', nickname: 'The Garage', edge: -0.25, swing: 1.5, shows: 0.85, loose: 0.6, luckyVenue: 'Garage' },
  { name: 'Rauw', edge: 0.0, swing: 0.5, shows: 0.8, loose: 0.1 },
  { name: 'Divino', edge: 0.4, swing: 2.2, shows: 0.3, loose: 0.4 },
  { name: 'Nico', nickname: 'Houdini', edge: 0.05, swing: 1.7, shows: 0.6, loose: 0.8, away: [6, 7] },
  { name: 'Caro', edge: 0.15, swing: 0.9, shows: 0.65, loose: 0.2, trend: 0.3 },
  { name: 'Tomi', edge: -0.45, swing: 1.2, shows: 0.7, loose: 0.7 },
];

const VENUES = ['Home', 'Home', 'Home', 'Garage', 'Garage', 'Rooftop'];

/** Most Fridays, some Saturdays, the odd Thursday, and never two weeks off twice running. */
function datesIn(year: number, last: Date): Date[] {
  const out: Date[] = [];
  const day = new Date(Date.UTC(year, 0, 2));
  while (day.getUTCDay() !== 5) day.setUTCDate(day.getUTCDate() + 1);
  let skipped = false;
  for (; day.getUTCFullYear() === year; day.setUTCDate(day.getUTCDate() + 7)) {
    if (!skipped && rnd() < 0.14) {
      skipped = true;
      continue;
    }
    skipped = false;
    const roll = rnd();
    const night = new Date(day);
    night.setUTCDate(night.getUTCDate() + (roll < 0.18 ? 1 : roll < 0.28 ? -1 : 0));
    if (night <= last) out.push(night);
  }
  return out;
}

function playNight(date: Date) {
  const month = date.getUTCMonth() + 1;
  const through = (month - 0.5) / 12 - 0.5;
  const location = month >= 6 && month <= 9 && rnd() < 0.4 ? 'Rooftop' : pick(VENUES);

  let seats = CAST.filter((s) => !s.away?.includes(month) && rnd() < s.shows);
  while (seats.length < 3) seats = CAST.filter((s) => seats.includes(s) || rnd() < 0.4);

  const rows = seats.map((s) => {
    let rebuys = 0;
    while (rebuys < 4 && rnd() < s.loose * 0.55) rebuys += 1;
    const buyIn = BUY_IN * (1 + rebuys);
    const home = s.luckyVenue === location ? 1.1 : 0;
    const strength = s.edge + (s.trend ?? 0) * through + home + gauss() * s.swing;
    // What share of the pot they leave with. Going deep in rebuys is usually, not always, fatal.
    return { seat: s, buyIn, rebuys, weight: Math.max(0, 1.5 + strength - rebuys * 0.15) };
  });

  const pot = rows.reduce((t, r) => t + r.buyIn, 0);
  const total = rows.reduce((t, r) => t + r.weight, 0) || 1;
  const cash = rows.map((r) => Math.floor((pot * r.weight) / total));
  // Whole chips only; the odd ones go to the biggest stack, so it always balances.
  const top = cash.indexOf(Math.max(...cash));
  cash[top] += pot - cash.reduce((a, b) => a + b, 0);

  const startHour = 19 + Math.floor(rnd() * 3);
  const minutes = Math.round((150 + rnd() * 210) / 5) * 5;
  const end = startHour * 60 + pick([0, 30]) + minutes;
  const clock = (m: number) =>
    `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

  return { date, location, rows, cash, start: clock(end - minutes), end: clock(end) };
}

async function main() {
  const existing = await prisma.group.findFirst({ where: { name: GROUP } });
  if (existing) {
    console.log(`"${GROUP}" is already here: /wrapped/${existing.id}`);
    return;
  }

  const today = new Date();
  const year = today.getUTCFullYear();
  const nights = [...datesIn(year - 1, today), ...datesIn(year, today)].map(playNight);

  const group = await prisma.$transaction(
    async (tx) => {
      const g = await tx.group.create({ data: { name: GROUP, defaultBuyIn: BUY_IN, currency: 'USD' } });
      const ids = new Map<string, string>();
      for (const s of CAST) {
        const p = await tx.player.create({
          data: { groupId: g.id, name: s.name, nickname: s.nickname ?? null },
        });
        ids.set(s.name, p.id);
      }
      for (const n of nights) {
        const at = (hour: number) => new Date(n.date.getTime() + hour * 3_600_000);
        await tx.session.create({
          data: {
            groupId: g.id,
            date: n.date,
            createdAt: at(20),
            completedAt: at(26),
            status: 'COMPLETED',
            location: n.location,
            startTime: n.start,
            endTime: n.end,
            entries: {
              create: n.rows.map((r, i) => ({
                playerId: ids.get(r.seat.name)!,
                buyIn: r.buyIn,
                cashOut: n.cash[i],
              })),
            },
            rebuyEvents: {
              create: n.rows.flatMap((r) =>
                Array.from({ length: r.rebuys }, (_, k) => ({
                  playerId: ids.get(r.seat.name)!,
                  amount: BUY_IN,
                  createdAt: at(21 + k + rnd()),
                }))
              ),
            },
          },
        });
      }
      return g;
    },
    { timeout: 60_000 }
  );

  console.log(`Seeded "${GROUP}": ${nights.length} nights, ${CAST.length} players. /wrapped/${group.id}`);
}

main().finally(() => prisma.$disconnect());
