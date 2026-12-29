import { describe, it, expect, onTestFinished, vi } from 'vitest';
import request from 'supertest';
import app from '../../src/app';
import { prisma } from '../../src/lib/prisma';

async function seed() {
  const group = await prisma.group.create({ data: { name: 'Wrapped Group', defaultBuyIn: 20 } });
  const [ana, beto, cami] = await Promise.all(
    ['Ana', 'Beto', 'Cami'].map((name) =>
      prisma.player.create({ data: { groupId: group.id, name } })
    )
  );
  return { group, ana, beto, cami };
}

const night = (
  groupId: string,
  date: string,
  results: Record<string, number>,
  status = 'COMPLETED'
) =>
  prisma.session.create({
    data: {
      groupId,
      date: new Date(date),
      status,
      entries: {
        create: Object.entries(results).map(([playerId, profit]) => ({
          playerId,
          buyIn: 20,
          cashOut: 20 + profit,
        })),
      },
    },
  });

const wrapped = (groupId: string, query = {}) =>
  request(app).get(`/api/stats/groups/${groupId}/wrapped`).query(query);

describe('GET /stats/groups/:groupId/wrapped', () => {
  it('defaults to the latest year anyone played', async () => {
    const { group, ana, beto } = await seed();
    await night(group.id, '2024-03-01', { [ana.id]: 10, [beto.id]: -10 });
    await night(group.id, '2025-03-01', { [ana.id]: -5, [beto.id]: 5 });

    const res = await wrapped(group.id);
    expect(res.status).toBe(200);
    expect(res.body.group).toEqual({ id: group.id, name: 'Wrapped Group', currency: 'USD' });
    expect(res.body.period).toEqual({ kind: 'year', id: '2025', label: '2025' });
    expect(res.body.championId).toBe(beto.id);
    expect(res.body.periods.map((p: { id: string }) => p.id)).toEqual(['2025', '2024']);
  });

  it('keeps a New Year’s Eve night in its own year', async () => {
    const { group, ana, beto } = await seed();
    await night(group.id, '2025-12-31', { [ana.id]: 10, [beto.id]: -10 });
    await night(group.id, '2026-01-01', { [ana.id]: 10, [beto.id]: -10 });

    expect((await wrapped(group.id, { year: 2025 })).body.totals.nights).toBe(1);
    expect((await wrapped(group.id, { year: 2026 })).body.totals.nights).toBe(1);
  });

  it('wraps a season, and refuses another group’s', async () => {
    const { group, ana, beto } = await seed();
    await night(group.id, '2026-04-15', { [ana.id]: 10, [beto.id]: -10 });
    await night(group.id, '2026-08-15', { [ana.id]: 10, [beto.id]: -10 });
    const season = await prisma.season.create({
      data: {
        groupId: group.id,
        name: 'Spring',
        startDate: new Date('2026-03-01'),
        endDate: new Date('2026-05-31T23:59:59.999Z'),
      },
    });

    const res = await wrapped(group.id, { seasonId: season.id });
    expect(res.body.period.label).toBe('Spring');
    expect(res.body.totals.nights).toBe(1);

    const other = await prisma.group.create({ data: { name: 'Other' } });
    expect((await wrapped(other.id, { seasonId: season.id })).status).toBe(400);
  });

  it('keeps a season that starts before New Year out of the old year', async () => {
    const { group, ana, beto } = await seed();
    const last = new Date().getUTCFullYear();
    const next = last + 1;
    await night(group.id, `${last}-06-01`, { [ana.id]: 10, [beto.id]: -10 });
    await night(group.id, `${last}-12-28`, { [ana.id]: -20, [beto.id]: 20 });
    const season = await prisma.season.create({
      data: {
        groupId: group.id,
        name: 'Early',
        startDate: new Date(`${last}-12-28`),
        endDate: new Date(`${next}-12-31T23:59:59.999Z`),
      },
    });

    // No period given: still last year's show while last year is running.
    for (const query of [{}, { year: last }]) {
      const { body } = await wrapped(group.id, query);
      expect(body.period.id).toBe(String(last));
      expect(body.totals.nights).toBe(1);
      expect(body.championId).toBe(ana.id);
      expect(body.periods.map((p: { id: string }) => p.id)).toEqual([String(last)]);
    }

    // Every night of the next year is in the season, so that year is the season,
    // and neither has a Wrapped until the season's last day is over (D-021).
    await night(group.id, `${next}-02-01`, { [ana.id]: 5, [beto.id]: -5 });
    for (const query of [{ year: next }, { seasonId: season.id }]) {
      const res = await wrapped(group.id, query);
      expect(res.status).toBe(400);
      expect(res.body.message).toContain('Early isn’t over');
    }

    vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${next + 1}-01-01T00:00:01Z`) });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    expect((await wrapped(group.id)).body.period.id).toBe(season.id);
    const { body } = await wrapped(group.id, { year: next });
    expect(body.period).toEqual({ kind: 'season', id: season.id, label: 'Early' });
    expect(body.totals.nights).toBe(2);
    expect(body.periods).toHaveLength(2);
  });

  it('ignores a live night and leaves deactivated players out of the cast (D-006, D-010)', async () => {
    const { group, ana, beto, cami } = await seed();
    await night(group.id, '2026-01-01', { [ana.id]: 10, [beto.id]: 10, [cami.id]: -20 });
    await night(group.id, '2026-02-01', { [ana.id]: -20, [beto.id]: -20 }, 'IN_PROGRESS');
    await prisma.player.update({ where: { id: cami.id }, data: { isActive: false } });

    const { body } = await wrapped(group.id, { year: 2026 });
    expect(body.totals).toMatchObject({ nights: 1, pot: 60, seats: 3, players: 2 });
    expect(body.players.map((p: { name: string }) => p.name)).toEqual(['Ana', 'Beto']);
    expect(body.worstNight).toBeNull();
    // Ana and Beto are up $20 between them, but the table as a whole made nothing:
    // the take is the night's, so it counts the player who left (D-010).
    expect(body.totals.take).toBe(0);
  });

  it('answers an empty group and refuses nonsense', async () => {
    const { group } = await seed();
    const empty = await wrapped(group.id);
    expect(empty.status).toBe(200);
    expect(empty.body.totals.nights).toBe(0);
    expect((await wrapped('nope')).status).toBe(400);
    expect((await wrapped(group.id, { year: 'abc' })).status).toBe(400);
  });
});
