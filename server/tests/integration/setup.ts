import { networkInterfaces } from 'node:os';
import { beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { prisma } from '../../src/lib/prisma';

// Safety: never run the destructive cleanup against a non-test database.
const url = process.env.DATABASE_URL || '';
if (!/test/i.test(url)) {
  throw new Error(
    `Refusing to run integration tests: DATABASE_URL does not look like a test DB (${url})`
  );
}

// Supertest opens a fresh wildcard port per request and then calls 127.0.0.1. If another
// program already holds that port on 127.0.0.1, macOS allows both and that program answers
// (seen as a stray 404). Calling ::1 instead reaches our own server.
const hasIPv6Loopback = Object.values(networkInterfaces()).some((addresses) =>
  addresses?.some(({ address }) => address === '::1')
);
if (hasIPv6Loopback) {
  const proto = (
    request as unknown as { Test: { prototype: { serverAddress(...args: unknown[]): string } } }
  ).Test.prototype;
  const original = proto.serverAddress;
  proto.serverAddress = function (...args) {
    return original.apply(this, args).replace('//127.0.0.1:', '//[::1]:');
  };
}

// Reset all tables before each test for deterministic state.
beforeEach(async () => {
  // Order respects FK constraints (children first).
  await prisma.savedHand.deleteMany();
  await prisma.rebuyEvent.deleteMany();
  await prisma.sessionEntry.deleteMany();
  await prisma.playerNote.deleteMany();
  await prisma.sessionTemplate.deleteMany();
  await prisma.session.deleteMany();
  await prisma.player.deleteMany();
  await prisma.prizePool.deleteMany();
  await prisma.group.deleteMany();
});

afterAll(async () => {
  await prisma.$disconnect();
});
