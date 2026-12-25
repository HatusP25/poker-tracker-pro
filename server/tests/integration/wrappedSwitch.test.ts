import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../../src/app';
import { prisma } from '../../src/lib/prisma';

/** Poker Wrapped stays hidden until someone releases it to the group (D-016). */

const makeGroup = (name = 'Switch Group') =>
  prisma.group.create({ data: { name, defaultBuyIn: 5 } });

describe('the Poker Wrapped switch', () => {
  it('is off for every group until somebody turns it on', async () => {
    const created = await request(app).post('/api/groups').send({ name: 'Brand New' });
    expect(created.body.wrappedEnabled).toBe(false);

    const res = await request(app).get(`/api/groups/${created.body.id}`);
    expect(res.body.wrappedEnabled).toBe(false);
  });

  it('turns on, and off again, without touching anything else', async () => {
    const group = await makeGroup();
    const other = await makeGroup('Other Group');

    const on = await request(app).patch(`/api/groups/${group.id}`).send({ wrappedEnabled: true });
    expect(on.status).toBe(200);
    expect(on.body).toMatchObject({ wrappedEnabled: true, name: 'Switch Group', defaultBuyIn: 5 });
    expect((await request(app).get(`/api/groups/${other.id}`)).body.wrappedEnabled).toBe(false);

    const off = await request(app).patch(`/api/groups/${group.id}`).send({ wrappedEnabled: false });
    expect(off.body.wrappedEnabled).toBe(false);
  });

  it('survives an ordinary settings change', async () => {
    const group = await makeGroup();
    await request(app).patch(`/api/groups/${group.id}`).send({ wrappedEnabled: true });
    const res = await request(app).patch(`/api/groups/${group.id}`).send({ name: 'Renamed' });
    expect(res.body).toMatchObject({ name: 'Renamed', wrappedEnabled: true });
  });

  it('refuses anything that is not true or false', async () => {
    const group = await makeGroup();
    const res = await request(app).patch(`/api/groups/${group.id}`).send({ wrappedEnabled: 'yes' });
    expect(res.status).toBe(400);
  });
});
