import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { liveSessionService } from '../../src/services/liveSessionService';

/**
 * The annual prize pool stores only its settings: every figure is recounted from
 * saved nights, and no profit, settlement or statistic ever changes because of it.
 */

async function seedGroup() {
  const group = await prisma.group.create({ data: { name: 'Pool Group', defaultBuyIn: 5 } });
  const ana = await prisma.player.create({ data: { groupId: group.id, name: 'Ana' } });
  const luis = await prisma.player.create({ data: { groupId: group.id, name: 'Luis' } });
  return { group, ana, luis };
}

/** A completed night on a given date; each player breaks even unless `up` says otherwise. */
async function night(
  groupId: string,
  date: string,
  players: [string, string],
  buyIn = 5,
  up = 0
) {
  return prisma.session.create({
    data: {
      groupId,
      date: new Date(`${date}T12:00:00.000Z`),
      status: 'COMPLETED',
      entries: {
        create: [
          { playerId: players[0], buyIn, cashOut: buyIn + up },
          { playerId: players[1], buyIn, cashOut: buyIn - up },
        ],
      },
    },
    include: { entries: true },
  });
}

const makePool = (groupId: string, terms: Record<string, unknown> = {}) =>
  request(app)
    .post('/api/prize-pools')
    .send({ groupId, startDate: '2027-01-01', endDate: '2027-12-31', ...terms });

const standing = async (poolId: string) =>
  (await request(app).get(`/api/prize-pools/${poolId}/standing`)).body;

const contributions = (sessionId: string) =>
  request(app).get(`/api/prize-pools/sessions/${sessionId}`);

const today = () => new Date().toISOString().slice(0, 10);

const startNight = (groupId: string, players: [string, string]) =>
  liveSessionService.startSession({
    groupId,
    date: today(),
    startTime: '19:00',
    players: players.map((playerId) => ({ playerId, buyIn: 5 })),
  });

const endNight = (sessionId: string, winner: string, loser: string) =>
  liveSessionService.endSession(sessionId, {
    endTime: '23:00',
    cashOuts: [
      { playerId: winner, cashOut: 10 },
      { playerId: loser, cashOut: 0 },
    ],
  });

describe('prize pool settings', () => {
  it('creates with defaults', async () => {
    const { group } = await seedGroup();
    const res = await makePool(group.id);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      groupId: group.id,
      startDate: '2027-01-01T00:00:00.000Z',
      endDate: '2027-12-31T23:59:59.999Z',
      contribution: 0.5,
      baseBuyIn: 5,
      trophyCost: 0,
      firstPct: 50,
      secondPct: 30,
      thirdPct: 20,
    });
  });

  it('keeps its base buy-in when the group default changes', async () => {
    const { group, ana, luis } = await seedGroup();
    await night(group.id, '2027-02-01', [ana.id, luis.id], 10);
    const pool = await makePool(group.id);
    const before = (await standing(pool.body.id)).total;

    await prisma.group.update({ where: { id: group.id }, data: { defaultBuyIn: 10 } });

    expect(before).toBe(2);
    expect((await standing(pool.body.id)).total).toBe(before);
  });

  it.each<[string, Record<string, unknown>]>([
    ['a split over 100', { firstPct: 50, secondPct: 30, thirdPct: 30 }],
    ['a zero contribution', { contribution: 0 }],
    ['a negative contribution', { contribution: -0.5 }],
    ['a textual contribution', { contribution: '0.5' }],
    ['a null contribution', { contribution: null }],
    ['a negative trophy cost', { trophyCost: -1 }],
    ['a zero base buy-in', { baseBuyIn: 0 }],
    ['reversed dates', { startDate: '2027-12-31', endDate: '2027-01-01' }],
    ['a null date', { startDate: null }],
    ['a fractional percentage', { firstPct: 50.5, secondPct: 29.5 }],
    ['a negative percentage', { firstPct: 110, secondPct: -10, thirdPct: 0 }],
  ])('rejects %s', async (_label, terms) => {
    const { group } = await seedGroup();
    const res = await makePool(group.id, terms);

    expect(res.status).toBe(400);
    expect(await prisma.prizePool.count()).toBe(0);
  });

  it('rejects a number too large to be finite', async () => {
    const { group } = await seedGroup();
    const res = await request(app)
      .post('/api/prize-pools')
      .set('Content-Type', 'application/json')
      .send(
        `{"groupId":"${group.id}","startDate":"2027-01-01","endDate":"2027-12-31","trophyCost":1e999}`
      );

    expect(res.status).toBe(400);
  });

  it.each<[string, Record<string, unknown>]>([
    ['a contribution below one cent', { contribution: 0.004 }],
    ['a contribution with half a cent', { contribution: 0.505 }],
    ['a trophy cost with a fraction of a cent', { trophyCost: 10.001 }],
    ['a base buy-in with a fraction of a cent', { baseBuyIn: 5.005 }],
  ])('rejects %s on create and on edit', async (_label, terms) => {
    const { group } = await seedGroup();
    const res = await makePool(group.id, terms);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/cent/i);

    const pool = await makePool(group.id);
    const edit = await request(app).patch(`/api/prize-pools/${pool.body.id}`).send(terms);
    expect(edit.status).toBe(400);
    expect(edit.body.message).toMatch(/cent/i);
  });

  it('accepts whole cents that floating point cannot hold exactly', async () => {
    const { group } = await seedGroup();
    const res = await makePool(group.id, { contribution: 0.29, trophyCost: 1.1, baseBuyIn: 0.01 });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ contribution: 0.29, trophyCost: 1.1, baseBuyIn: 0.01 });
  });

  it.each<[string, Record<string, unknown>]>([
    ['an unreadable start date', { startDate: 'nope' }],
    ['an unreadable end date', { endDate: 'nope' }],
    ['reversed dates', { startDate: '2027-12-31', endDate: '2027-01-01' }],
  ])('names the prize pool, not a season, for %s', async (_label, dates) => {
    const { group } = await seedGroup();
    const res = await makePool(group.id, dates);
    expect(res.body.message).toMatch(/prize pool/i);
    expect(res.body.message).not.toMatch(/season/i);

    const pool = await makePool(group.id);
    const edit = await request(app).patch(`/api/prize-pools/${pool.body.id}`).send(dates);
    expect(edit.body.message).toMatch(/prize pool/i);
    expect(edit.body.message).not.toMatch(/season/i);
  });

  it('rejects a missing or unknown group', async () => {
    expect((await makePool('nope')).status).toBe(400);
    const missing = await request(app)
      .post('/api/prize-pools')
      .send({ startDate: '2027-01-01', endDate: '2027-12-31' });
    expect(missing.status).toBe(400);
  });

  it('rejects an overlap of a single day, but allows back-to-back and other groups', async () => {
    const { group } = await seedGroup();
    const other = await seedGroup();
    await makePool(group.id);

    const clash = await makePool(group.id, { startDate: '2027-12-31', endDate: '2028-12-31' });
    expect(clash.status).toBe(400);
    expect(clash.body.message).toMatch(/overlaps/i);

    const next = await makePool(group.id, { startDate: '2028-01-01', endDate: '2028-12-31' });
    expect(next.status).toBe(201);
    expect((await makePool(other.group.id)).status).toBe(201);
  });

  it('lists a group’s pools newest first', async () => {
    const { group } = await seedGroup();
    await makePool(group.id);
    await makePool(group.id, { startDate: '2028-01-01', endDate: '2028-12-31' });

    const res = await request(app).get(`/api/prize-pools/groups/${group.id}`);

    expect(res.status).toBe(200);
    expect(res.body.map((p: any) => p.startDate.slice(0, 4))).toEqual(['2028', '2027']);
  });

  it('edits a pool without tripping its own overlap check, and keeps its group', async () => {
    const { group } = await seedGroup();
    const other = await seedGroup();
    const pool = await makePool(group.id);

    const res = await request(app)
      .patch(`/api/prize-pools/${pool.body.id}`)
      .send({ trophyCost: 15, groupId: other.group.id });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ trophyCost: 15, groupId: group.id, contribution: 0.5 });
  });

  it('validates an edit against the merged result', async () => {
    const { group } = await seedGroup();
    const pool = await makePool(group.id);
    await makePool(group.id, { startDate: '2028-01-01', endDate: '2028-12-31' });
    const patch = (body: Record<string, unknown>) =>
      request(app).patch(`/api/prize-pools/${pool.body.id}`).send(body);

    expect((await patch({ firstPct: 60 })).status).toBe(400);
    expect((await patch({ endDate: '2028-01-01' })).status).toBe(400);
    expect((await patch({ endDate: '2026-01-01' })).status).toBe(400);
    expect((await patch({ contribution: null })).status).toBe(400);
  });

  it('deletes a pool without touching the nights', async () => {
    const { group, ana, luis } = await seedGroup();
    await night(group.id, '2027-02-01', [ana.id, luis.id]);
    const pool = await makePool(group.id);

    const res = await request(app).delete(`/api/prize-pools/${pool.body.id}`);

    expect(res.status).toBe(204);
    expect(await prisma.prizePool.count()).toBe(0);
    expect(await prisma.sessionEntry.count()).toBe(2);
  });

  it('answers 400 for an unknown pool or night', async () => {
    expect((await request(app).patch('/api/prize-pools/nope').send({})).status).toBe(400);
    expect((await request(app).delete('/api/prize-pools/nope')).status).toBe(400);
    expect((await request(app).get('/api/prize-pools/nope/standing')).status).toBe(400);
    expect((await contributions('nope')).status).toBe(400);
  });
});

describe('prize pool figures', () => {
  it('counts only its own nights', async () => {
    const { group, ana, luis } = await seedGroup();
    await night(group.id, '2026-12-31', [ana.id, luis.id]);
    await night(group.id, '2027-01-01', [ana.id, luis.id], 5, 3);
    const pool = await makePool(group.id);

    const body = await standing(pool.body.id);

    expect(body).toMatchObject({ nights: 1, total: 1 });
    expect(body.ranked.map((r: any) => [r.playerName, r.balance, r.prize])).toEqual([
      ['Ana', 3, 0.5],
      ['Luis', -3, 0.3],
    ]);
  });

  it('follows corrections', async () => {
    const { group, ana, luis } = await seedGroup();
    const pool = await makePool(group.id, { startDate: today(), endDate: today() });
    const total = async () => (await standing(pool.body.id)).total;
    const live = await startNight(group.id, [ana.id, luis.id]);
    await endNight(live.id, ana.id, luis.id);
    expect(await total()).toBe(1);

    const entry = await prisma.sessionEntry.findFirstOrThrow({
      where: { sessionId: live.id, playerId: ana.id },
    });
    const edit = await request(app)
      .patch(`/api/sessions/entries/${entry.id}`)
      .send({ buyIn: 15 });
    expect(edit.status).toBe(200);
    expect(await total()).toBe(2);

    await request(app).delete(`/api/sessions/${live.id}`);
    expect(await total()).toBe(0);
    await request(app).patch(`/api/sessions/${live.id}/restore`);
    expect(await total()).toBe(2);

    const reopened = await request(app).post(`/api/live-sessions/${live.id}/reopen`);
    expect(reopened.status).toBe(200);
    expect(await total()).toBe(0);
  });

  it('shows a live night but does not bank it', async () => {
    const { group, ana, luis } = await seedGroup();
    const pool = await makePool(group.id, { startDate: today(), endDate: today() });
    const live = await startNight(group.id, [ana.id, luis.id]);
    await liveSessionService.addRebuy(live.id, ana.id, 5);

    const res = await contributions(live.id);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      total: 1.5,
      players: [
        { playerId: ana.id, playerName: 'Ana', buyIns: 2, amount: 1 },
        { playerId: luis.id, playerName: 'Luis', buyIns: 1, amount: 0.5 },
      ],
    });
    expect((await standing(pool.body.id)).total).toBe(0);
  });

  it('charges a live night by each total, not by the rebuy', async () => {
    const { group, ana, luis } = await seedGroup();
    await makePool(group.id, { startDate: today(), endDate: today(), baseBuyIn: 10 });
    const live = await startNight(group.id, [ana.id, luis.id]);
    await liveSessionService.addRebuy(live.id, ana.id, 5);
    await liveSessionService.addRebuy(live.id, ana.id, 5);

    const res = await contributions(live.id);

    // $15 is one ten and part of another.
    expect(res.body.players[0]).toEqual({ playerId: ana.id, playerName: 'Ana', buyIns: 2, amount: 1 });
  });

  it('returns null outside every pool, and for a deleted night', async () => {
    const { group, ana, luis } = await seedGroup();
    const outside = await night(group.id, '2026-12-31', [ana.id, luis.id]);
    const deleted = await night(group.id, '2027-02-01', [ana.id, luis.id]);
    await prisma.session.update({ where: { id: deleted.id }, data: { deletedAt: new Date() } });
    await makePool(group.id);

    for (const id of [outside.id, deleted.id]) {
      const res = await contributions(id);
      expect(res.status).toBe(200);
      expect(res.body).toBeNull();
    }
  });

  it('leaves the money alone', async () => {
    const { group, ana, luis } = await seedGroup();
    const playNight = async () => {
      const live = await startNight(group.id, [ana.id, luis.id]);
      const { settlements } = await endNight(live.id, ana.id, luis.id);
      return { id: live.id, settlements };
    };
    const read = async (sessionId: string) => {
      const session = (await request(app).get(`/api/sessions/${sessionId}`)).body;
      return {
        settlements: session.settlements,
        entries: session.entries,
        leaderboard: (await request(app).get(`/api/stats/groups/${group.id}/leaderboard`)).body,
      };
    };

    const without = await playNight();
    const before = await read(without.id);
    const pool = await makePool(group.id, { startDate: today(), endDate: today() });
    expect(pool.status).toBe(201);
    expect(await read(without.id)).toEqual(before);

    const withPool = await playNight();
    expect(without.settlements).toEqual([{ from: 'Luis', to: 'Ana', amount: 5 }]);
    expect(withPool.settlements).toEqual(without.settlements);
    expect((await standing(pool.body.id)).total).toBe(2);
  });
});
