import { afterAll, beforeAll, describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import app from '../../src/app';
import { prisma } from '../../src/lib/prisma';

/**
 * A season decided by points: every surface that names a leader reads the same
 * table, nothing is stored, and a money season answers exactly as it always did.
 */

const LEAGUE = { startDate: '2027-01-01', endDate: '2027-12-31' };

// The league is over, or it would have no Wrapped to compare (D-021).
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2028-01-05') });
});
afterAll(() => {
  vi.useRealTimers();
});

type Ids = Record<'ana' | 'bo' | 'cleo', string>;

async function seedGroup() {
  const group = await prisma.group.create({ data: { name: 'League Group', defaultBuyIn: 20 } });
  const ids = {} as Ids;
  for (const name of ['Ana', 'Bo', 'Cleo']) {
    const player = await prisma.player.create({ data: { groupId: group.id, name } });
    ids[name.toLowerCase() as keyof Ids] = player.id;
  }
  return { group, ids };
}

const night = (
  groupId: string,
  date: string,
  results: Record<string, number>,
  over: { createdAt?: Date; status?: string; deletedAt?: Date } = {}
) =>
  prisma.session.create({
    data: {
      groupId,
      date: new Date(date),
      status: 'COMPLETED',
      ...over,
      entries: {
        create: Object.entries(results).map(([playerId, profit]) => ({
          playerId,
          buyIn: 100,
          cashOut: 100 + profit,
        })),
      },
    },
    include: { entries: true },
  });

const makeSeason = (groupId: string, over: Record<string, unknown> = {}) =>
  request(app)
    .post('/api/seasons')
    .send({ groupId, name: 'League', ...LEAGUE, ...over });

const setScoring = (seasonId: string, scoring: unknown) =>
  request(app).patch(`/api/seasons/${seasonId}`).send({ scoring });

const points = async (seasonId: string) =>
  (await request(app).get(`/api/stats/seasons/${seasonId}/points`)).body;

const tableOf = async (seasonId: string) =>
  (await points(seasonId)).table.map((r: any) => [r.playerName, r.points]);

/** Bo makes the most money on one huge night; Ana finishes above him on the other two. */
async function anaByPoints(scoring = 'POINTS') {
  const { group, ids } = await seedGroup();
  const nights = [
    await night(group.id, '2027-01-08', { [ids.ana]: 5, [ids.bo]: 0, [ids.cleo]: -5 }),
    await night(group.id, '2027-01-15', { [ids.ana]: 5, [ids.bo]: 0, [ids.cleo]: -5 }),
    await night(group.id, '2027-01-22', { [ids.ana]: -40, [ids.bo]: 100, [ids.cleo]: -60 }),
  ];
  const season = (await makeSeason(group.id, { scoring })).body;
  const pool = (
    await request(app).post('/api/prize-pools').send({ groupId: group.id, ...LEAGUE })
  ).body;
  return { group, ids, nights, season, pool };
}

type Scene = Awaited<ReturnType<typeof anaByPoints>>;

const readAll = async ({ group, nights, season, pool }: Scene) => {
  const get = async (url: string) => (await request(app).get(url)).body;
  return {
    pool: await get(`/api/prize-pools/${pool.id}/standing`),
    summary: await get(`/api/stats/sessions/${nights[2].id}/summary?groupId=${group.id}`),
    recap: await get(`/api/stats/groups/${group.id}/season?seasonId=${season.id}`),
    wrapped: await get(`/api/stats/groups/${group.id}/wrapped?seasonId=${season.id}`),
  };
};

const champions = ({ pool, summary, recap, wrapped }: Awaited<ReturnType<typeof readAll>>) => [
  pool.ranked[0].playerId,
  summary.rankingChanges.find((c: any) => c.newRank === 1).playerId,
  recap.champion.playerId,
  wrapped.championId,
  wrapped.race.leaders[wrapped.race.leaders.length - 1],
];

describe('a season’s scoring', () => {
  it('is money unless said otherwise', async () => {
    const { group } = await seedGroup();
    const res = await makeSeason(group.id);

    expect(res.status).toBe(201);
    expect(res.body.scoring).toBe('MONEY');
  });

  it('is copied from the season that starts latest, not the one added last', async () => {
    const { group } = await seedGroup();
    await makeSeason(group.id, { scoring: 'POINTS' });
    const older = { name: 'Older', startDate: '2026-01-01', endDate: '2026-12-31' };
    await makeSeason(group.id, { ...older, scoring: 'MONEY' });

    const next = await makeSeason(group.id, {
      name: 'Next',
      startDate: '2028-01-01',
      endDate: '2028-12-31',
    });
    expect(next.body.scoring).toBe('POINTS');

    const other = await seedGroup();
    expect((await makeSeason(other.group.id)).body.scoring).toBe('MONEY');
  });

  it('changes on its own, and survives other edits', async () => {
    const { group } = await seedGroup();
    const season = (await makeSeason(group.id)).body;

    const switched = await setScoring(season.id, 'POINTS');
    expect(switched.status).toBe(200);
    expect(switched.body).toMatchObject({ scoring: 'POINTS', name: 'League' });

    const renamed = await request(app).patch(`/api/seasons/${season.id}`).send({ name: 'Renamed' });
    expect(renamed.body.scoring).toBe('POINTS');
  });

  it.each(['points', '', null, 1])('rejects %j', async (scoring) => {
    const { group } = await seedGroup();
    expect((await makeSeason(group.id, { scoring })).status).toBe(400);
    expect(await prisma.season.count()).toBe(0);

    const season = (await makeSeason(group.id)).body;
    expect((await setScoring(season.id, scoring)).status).toBe(400);
    expect((await prisma.season.findUniqueOrThrow({ where: { id: season.id } })).scoring).toBe('MONEY');
  });
});

describe('GET /stats/seasons/:seasonId/points', () => {
  it('answers with the nights, the table and who is hunted', async () => {
    const { ids, nights, season } = await anaByPoints();
    const body = await points(season.id);

    expect(Object.keys(body).sort()).toEqual(['hunted', 'nights', 'seasonId', 'table']);
    expect(body.seasonId).toBe(season.id);
    expect(body.nights.map((n: any) => n.sessionId)).toEqual(nights.map((n) => n.id));
    expect(body.nights[2]).toEqual({
      sessionId: nights[2].id,
      huntedId: null,
      players: [
        { playerId: ids.bo, placePoints: 3, huntPoints: 0, points: 3 },
        { playerId: ids.ana, placePoints: 2, huntPoints: 0, points: 2 },
        { playerId: ids.cleo, placePoints: 1, huntPoints: 0, points: 1 },
      ],
      order: [ids.ana, ids.bo, ids.cleo],
    });
    expect(body.table[0]).toEqual({
      playerId: ids.ana,
      playerName: 'Ana',
      points: 8,
      huntPoints: 0,
      nightsWon: 2,
      balance: -30,
      nights: 3,
      isActive: true,
    });
    expect(body.hunted).toBeNull();
  });

  it('names who is hunted once ten nights are counted', async () => {
    const { group, ids } = await seedGroup();
    const season = (await makeSeason(group.id, { scoring: 'POINTS' })).body;
    for (let day = 1; day <= 10; day++) {
      const date = `2027-02-${String(day).padStart(2, '0')}`;
      await night(group.id, date, { [ids.ana]: 5, [ids.bo]: -5 });
    }

    expect((await points(season.id)).hunted).toEqual({
      playerId: ids.ana,
      playerName: 'Ana',
      points: 20,
    });

    const hunt = await night(group.id, '2027-02-11', { [ids.ana]: -5, [ids.bo]: 5 });
    const summary = (
      await request(app).get(`/api/stats/sessions/${hunt.id}/summary?groupId=${group.id}`)
    ).body;
    expect(summary.points).toEqual({
      huntedId: ids.ana,
      players: [
        { playerId: ids.bo, placePoints: 2, huntPoints: 1, points: 3 },
        { playerId: ids.ana, placePoints: 1, huntPoints: 0, points: 1 },
      ],
    });
  });

  it('counts only completed nights of the season that are not deleted', async () => {
    const { group, ids } = await seedGroup();
    const season = (await makeSeason(group.id, { scoring: 'POINTS' })).body;
    const win = { [ids.ana]: 5, [ids.bo]: -5 };
    await night(group.id, '2026-12-31', win);
    await night(group.id, '2027-01-01', win);
    await night(group.id, '2027-12-31T23:00:00.000Z', win);
    await night(group.id, '2027-06-01', win, { status: 'IN_PROGRESS' });
    await night(group.id, '2027-06-02', win, { deletedAt: new Date() });
    await night(group.id, '2028-01-01', win);

    expect(await tableOf(season.id)).toEqual([['Ana', 4], ['Bo', 2]]);
  });

  it('answers for a money season too, and with empty lists before the first night', async () => {
    const { season } = await anaByPoints('MONEY');
    expect((await tableOf(season.id))[0]).toEqual(['Ana', 8]);

    const { group } = await seedGroup();
    const empty = (await makeSeason(group.id)).body;
    expect(await points(empty.id)).toEqual({
      seasonId: empty.id,
      nights: [],
      table: [],
      hunted: null,
    });
  });

  it('refuses an unknown season like the other season endpoints', async () => {
    const res = await request(app).get('/api/stats/seasons/nope/points');
    const other = await request(app).patch('/api/seasons/nope').send({});

    expect(res.status).toBe(400);
    expect(res.body).toEqual(other.body);
  });

  it('recounts when an old night is corrected, deleted or restored', async () => {
    const { ids, nights, season } = await anaByPoints();
    expect(await tableOf(season.id)).toEqual([['Ana', 8], ['Bo', 7], ['Cleo', 3]]);

    const entry = nights[0].entries.find((e) => e.playerId === ids.cleo)!;
    const edit = await request(app)
      .patch(`/api/sessions/entries/${entry.id}`)
      .send({ cashOut: 150 });
    expect(edit.status).toBe(200);
    expect(await tableOf(season.id)).toEqual([['Ana', 7], ['Bo', 6], ['Cleo', 5]]);

    await request(app).delete(`/api/sessions/${nights[0].id}`);
    expect(await tableOf(season.id)).toEqual([['Bo', 5], ['Ana', 5], ['Cleo', 2]]);

    await request(app).patch(`/api/sessions/${nights[0].id}/restore`);
    expect((await tableOf(season.id))[0]).toEqual(['Ana', 7]);
  });
});

describe('one champion everywhere', () => {
  it('is the points leader in the pool, the summary, the recap and Wrapped', async () => {
    const scene = await anaByPoints();
    const { ids } = scene;
    const all = await readAll(scene);

    expect(champions(all)).toEqual(Array(5).fill(ids.ana));
    expect(all.recap).toMatchObject({ scoring: 'POINTS', champion: { value: 8 } });
    expect(all.pool.scoring).toBe('POINTS');
    expect(all.pool.ranked.map((r: any) => [r.playerName, r.points, r.balance])).toEqual([
      ['Ana', 8, -30],
      ['Bo', 7, 100],
      ['Cleo', 3, -70],
    ]);
    expect(all.wrapped.scoring).toBe('POINTS');
    expect(all.wrapped.players.map((p: any) => [p.playerId, p.rank, p.points])).toEqual([
      [ids.ana, 1, 8],
      [ids.bo, 2, 7],
      [ids.cleo, 3, 3],
    ]);
    expect(all.summary.points).toMatchObject({ huntedId: null, players: [{ playerId: ids.bo }, {}, {}] });
  });

  it('ranks the season before by its own points for the biggest mover', async () => {
    const { group, ids } = await seedGroup();
    // By money Cleo, Ana, Bo; by points Cleo, Bo, Ana.
    await night(group.id, '2026-01-08', { [ids.ana]: -15, [ids.bo]: 5, [ids.cleo]: 10 });
    await night(group.id, '2026-01-15', { [ids.ana]: -15, [ids.bo]: 5, [ids.cleo]: 10 });
    await night(group.id, '2026-01-22', { [ids.ana]: 30, [ids.bo]: -70, [ids.cleo]: 40 });
    await night(group.id, '2027-01-08', { [ids.ana]: 5, [ids.bo]: 0, [ids.cleo]: -5 });
    const before = { name: 'Before', startDate: '2026-01-01', endDate: '2026-12-31' };
    await makeSeason(group.id, { ...before, scoring: 'POINTS' });
    const season = (await makeSeason(group.id, { scoring: 'POINTS' })).body;

    const recap = await request(app).get(
      `/api/stats/groups/${group.id}/season?seasonId=${season.id}`
    );
    // From third to first. By money Ana was second, so it would be one place.
    expect(recap.body.biggestMover).toEqual({
      playerId: ids.ana,
      playerName: 'Ana',
      positionsGained: 2,
    });
  });

  it('fetches each season’s nights once for a recap', async () => {
    const { group, season } = await anaByPoints();
    const before = { name: 'Before', startDate: '2026-01-01', endDate: '2026-12-31' };
    await makeSeason(group.id, { ...before, scoring: 'POINTS' });

    // Put back by hand: `mockRestore` cannot, on a Prisma client.
    const { findMany } = prisma.session;
    const fetches = vi.fn(findMany);
    prisma.session.findMany = fetches as unknown as typeof findMany;
    try {
      await request(app).get(`/api/stats/groups/${group.id}/season?seasonId=${season.id}`);
      expect(fetches).toHaveBeenCalledTimes(2);
    } finally {
      prisma.session.findMany = findMany;
    }
  });

  it('names the same first three in the pool as in the season', async () => {
    const scene = await anaByPoints();
    const { ranked } = (await readAll(scene)).pool;

    expect(ranked.slice(0, 3).map((r: any) => [r.playerName, r.points])).toEqual(
      (await tableOf(scene.season.id)).slice(0, 3)
    );
  });

  it('is the money leader again after switching back, down to the last figure', async () => {
    const scene = await anaByPoints('MONEY');
    const before = await readAll(scene);
    expect(champions(before)).toEqual(Array(5).fill(scene.ids.bo));
    expect(before.summary.points).toBeNull();
    expect([before.pool, before.recap, before.wrapped].map((r) => r.scoring)).toEqual(
      Array(3).fill('MONEY')
    );

    await setScoring(scene.season.id, 'POINTS');
    expect(champions(await readAll(scene))).toEqual(Array(5).fill(scene.ids.ana));

    await setScoring(scene.season.id, 'MONEY');
    expect(await readAll(scene)).toEqual(before);
  });

  it('leaves everyone else’s points alone when a player is deactivated', async () => {
    const scene = await anaByPoints();
    const { ids, season } = scene;
    const before = await tableOf(season.id);
    await prisma.player.update({ where: { id: ids.ana }, data: { isActive: false } });

    expect(await tableOf(season.id)).toEqual(before);
    expect((await points(season.id)).table.map((r: any) => r.isActive)).toEqual([false, true, true]);

    const all = await readAll(scene);
    expect(champions(all)).toEqual(Array(5).fill(ids.bo));
    expect(all.recap.champion.value).toBe(7);
    expect(all.pool.ranked.map((r: any) => [r.playerName, r.points])).toEqual([['Bo', 7], ['Cleo', 3]]);
    expect(all.wrapped.players.map((p: any) => p.points)).toEqual([7, 3]);
    expect(all.summary.rankingChanges.map((c: any) => c.playerId)).toEqual([ids.bo, ids.cleo]);
  });

  it('takes the ranks before a night from the night before it, even on the same date', async () => {
    const { group, ids } = await seedGroup();
    await makeSeason(group.id, { scoring: 'POINTS' });
    const at = (hour: number) => ({ createdAt: new Date(Date.UTC(2027, 2, 1, hour)) });
    const first = await night(group.id, '2027-03-01', { [ids.ana]: 5, [ids.bo]: -5 }, at(18));
    const second = await night(group.id, '2027-03-01', { [ids.ana]: -9, [ids.bo]: 9 }, at(22));
    const changes = async (id: string) =>
      (
        await request(app).get(`/api/stats/sessions/${id}/summary?groupId=${group.id}`)
      ).body.rankingChanges.map((c: any) => [c.playerId, c.oldRank, c.newRank]);

    expect(await changes(first.id)).toEqual([[ids.ana, 0, 1], [ids.bo, 0, 2]]);
    expect(await changes(second.id)).toEqual([[ids.bo, 2, 1], [ids.ana, 1, 2]]);
  });

  it('gives no points to a night that is not finished', async () => {
    const { group, ids } = await anaByPoints();
    const live = await night(
      group.id,
      '2027-01-29',
      { [ids.ana]: -100, [ids.bo]: -100 },
      { status: 'IN_PROGRESS' }
    );
    const { body } = await request(app).get(
      `/api/stats/sessions/${live.id}/summary?groupId=${group.id}`
    );

    expect(body.points).toBeNull();
    expect(body.rankingChanges.map((c: any) => [c.playerId, c.oldRank, c.newRank])).toEqual([
      [ids.ana, 1, 1],
      [ids.bo, 2, 2],
    ]);
  });

  it('ranks a calendar year without a season by money', async () => {
    const { group, ids, nights, season } = await anaByPoints();
    await request(app).delete(`/api/seasons/${season.id}`);
    const get = async (url: string) => (await request(app).get(url)).body;

    const recap = await get(`/api/stats/groups/${group.id}/season?year=2027`);
    expect(recap).toMatchObject({ scoring: 'MONEY', champion: { playerId: ids.bo, value: 100 } });
    expect(await get(`/api/stats/groups/${group.id}/wrapped?year=2027`)).toMatchObject({
      scoring: 'MONEY',
      championId: ids.bo,
    });
    expect(
      (await get(`/api/stats/sessions/${nights[2].id}/summary?groupId=${group.id}`)).points
    ).toBeNull();
  });

  it('decides a pool by the season its first day falls in', async () => {
    const { group, ids } = await anaByPoints();
    await prisma.prizePool.deleteMany();
    const leader = async (startDate: string) => {
      const pool = await request(app)
        .post('/api/prize-pools')
        .send({ groupId: group.id, startDate, endDate: '2027-12-31' });
      const { body } = await request(app).get(`/api/prize-pools/${pool.body.id}/standing`);
      await prisma.prizePool.deleteMany();
      return [body.scoring, body.ranked[0].playerId];
    };

    expect(await leader('2026-12-31')).toEqual(['MONEY', ids.bo]);
    expect(await leader('2027-01-01')).toEqual(['POINTS', ids.ana]);
  });
});

describe('scoring in backups', () => {
  const restore = async (groupId: string, edit: (season: any) => void = () => {}) => {
    const { body: backup } = await request(app).get(`/api/backup/export/${groupId}`);
    edit(backup.data.seasons[0]);
    const res = await request(app)
      .post('/api/backup/import')
      .send({ backup, options: { mode: 'replace', skipDuplicates: false } });
    expect(res.status).toBe(200);
    return prisma.season.findFirstOrThrow();
  };

  it('round-trips', async () => {
    const { group } = await seedGroup();
    await makeSeason(group.id, { scoring: 'POINTS' });
    expect((await restore(group.id)).scoring).toBe('POINTS');
  });

  it('restores a season without it as money', async () => {
    const { group } = await seedGroup();
    await makeSeason(group.id, { scoring: 'POINTS' });
    const restored = await restore(group.id, (season) => {
      delete season.scoring;
    });
    expect(restored.scoring).toBe('MONEY');
  });
});
