import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../../src/app';
import { prisma } from '../../src/lib/prisma';

async function startNight() {
  const group = await prisma.group.create({ data: { name: 'Hands', defaultBuyIn: 20 } });
  const [ana, beto] = await Promise.all(
    ['Ana', 'Beto'].map((name) =>
      prisma.player.create({ data: { groupId: group.id, name, nickname: name === 'Ana' ? 'La Jefa' : null } })
    )
  );
  const res = await request(app)
    .post('/api/live-sessions/start')
    .send({
      groupId: group.id,
      date: '2026-12-27',
      startTime: '20:00',
      players: [ana, beto].map((p) => ({ playerId: p.id, buyIn: 20 })),
    });
  const sessionId = res.body.id as string;
  const hand = {
    board: '2s7d3c9hKs',
    seats: [
      { playerId: ana.id, cards: 'AsAh' },
      { playerId: beto.id, cards: 'KdKc' },
    ],
    allInStreet: 'preflop',
    pot: 40,
  };
  return { group, ana, beto, sessionId, hand, url: `/api/sessions/${sessionId}/hands` };
}

/** Everything about the night that involves money. */
const money = async (sessionId: string) => ({
  session: await prisma.session.findUnique({ where: { id: sessionId } }),
  entries: await prisma.sessionEntry.findMany({ where: { sessionId }, orderBy: { id: 'asc' } }),
  rebuys: await prisma.rebuyEvent.findMany({ where: { sessionId }, orderBy: { id: 'asc' } }),
});

describe('saved hands', () => {
  it('saves a hand and lists it with names, newest first', async () => {
    const { url, hand } = await startNight();

    const saved = await request(app).post(url).send(hand);
    expect(saved.status).toBe(201);
    expect(saved.body).toMatchObject({ allInStreet: 'preflop', pot: 40 });
    await request(app).post(url).send({ ...hand, board: '2s7d3c9hJs', pot: null, allInStreet: null });

    const { body } = await request(app).get(url);
    expect(body).toHaveLength(2);
    expect(body[1].id).toBe(saved.body.id);
    expect(body[0]).toMatchObject({ pot: null, allInStreet: null });
    expect(body[1].seats).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'Ana', nickname: 'La Jefa', cards: 'AsAh' }),
        expect.objectContaining({ name: 'Beto', nickname: null }),
      ])
    );
  });

  it('keeps one row when the same hand arrives twice, even at once, and the first details win', async () => {
    const { url, hand } = await startNight();
    const again = { ...hand, seats: [...hand.seats].reverse(), pot: 99 };

    const first = await request(app).post(url).send(hand);
    const results = await Promise.all([again, again, again].map((h) => request(app).post(url).send(h)));

    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(results.every((r) => r.body.id === first.body.id && r.body.pot === 40)).toBe(true);
    expect(await prisma.savedHand.count()).toBe(1);

    const race = { ...hand, board: '2s7d3c9hJs' };
    const raced = await Promise.all([race, race, race].map((h) => request(app).post(url).send(h)));
    expect(raced.map((r) => r.status).sort()).toEqual([200, 200, 201]);
  });

  it('never touches the money', async () => {
    const { url, hand, sessionId } = await startNight();
    const before = await money(sessionId);

    const { body } = await request(app).post(url).send(hand);
    await request(app).delete(`${url}/${body.id}`);

    expect(await money(sessionId)).toEqual(before);
  });

  it('takes a player who has already left', async () => {
    const { url, hand, sessionId, beto } = await startNight();
    await prisma.sessionEntry.updateMany({
      where: { sessionId, playerId: beto.id },
      data: { cashedOutAt: new Date() },
    });
    expect((await request(app).post(url).send(hand)).status).toBe(201);
  });

  it('rejects a bad hand', async () => {
    const { url, hand } = await startNight();
    const res = await request(app).post(url).send({ ...hand, board: '2s7d3c9hAs' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/twice/);
  });

  it('only saves while the night is live, but can delete afterwards', async () => {
    const { url, hand, sessionId } = await startNight();
    const { body } = await request(app).post(url).send(hand);
    await prisma.session.update({ where: { id: sessionId }, data: { status: 'COMPLETED' } });

    const late = await request(app).post(url).send({ ...hand, board: '2s7d3c9hJs' });
    expect(late.status).toBe(400);
    expect((await request(app).delete(`${url}/${body.id}`)).status).toBe(204);
    expect((await request(app).get(url)).body).toEqual([]);
  });

  it('leaves a trashed night alone', async () => {
    const { url, hand, sessionId } = await startNight();
    const { body } = await request(app).post(url).send(hand);
    await prisma.session.update({ where: { id: sessionId }, data: { deletedAt: new Date() } });

    expect((await request(app).post(url).send(hand)).status).toBe(400);
    expect((await request(app).delete(`${url}/${body.id}`)).status).toBe(400);
    expect(await prisma.savedHand.count()).toBe(1);
  });

  it('answers 404 for a hand from another night, and for a night that is not there', async () => {
    const a = await startNight();
    const { body } = await request(app).post(a.url).send(a.hand);
    const b = await startNight();

    expect((await request(app).delete(`${b.url}/${body.id}`)).status).toBe(404);
    expect(await prisma.savedHand.count()).toBe(1);
    expect((await request(app).get('/api/sessions/nope/hands')).status).toBe(404);
  });
});
