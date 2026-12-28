import { Prisma, type SavedHand } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { ValidationError } from '../utils/validators';
import { parseHandInput, type HandSeat } from './handRules';

/**
 * Hands saved from the live odds calculator (D-017).
 *
 * A row holds facts only: cards, when the money went in, and the pot if somebody
 * typed it. Odds and winners are worked out in the browser. Nothing here writes to
 * entries, rebuys or settlements.
 */
export class HandService {
  /** The night's hands, newest first. */
  async list(sessionId: string) {
    await this.findNight(sessionId);
    return this.withNames(await prisma.savedHand.findMany({ where: { sessionId }, orderBy: { createdAt: 'desc' } }));
  }

  /** Saving the same hand again returns the first one, with `created: false`. */
  async save(sessionId: string, body: unknown) {
    const night = await this.findNight(sessionId);
    if (night.deletedAt || night.status !== 'IN_PROGRESS') {
      throw new ValidationError('Hands can only be saved while the night is live');
    }

    const input = parseHandInput(body, night.entries.map((e) => e.playerId));
    const { hand, created } = await this.createOrFind(sessionId, input);
    const [named] = await this.withNames([hand]);
    return { hand: named, created };
  }

  async remove(sessionId: string, handId: string) {
    const night = await this.findNight(sessionId);
    if (night.deletedAt) {
      throw new ValidationError('Restore the session before deleting its hands');
    }
    const { count } = await prisma.savedHand.deleteMany({ where: { id: handId, sessionId } });
    if (count === 0) throw new Error('Hand not found');
  }

  private async findNight(sessionId: string) {
    const night = await prisma.session.findUnique({
      where: { id: sessionId },
      include: { entries: { select: { playerId: true } } },
    });
    if (!night) throw new Error('Session not found');
    return night;
  }

  private async createOrFind(sessionId: string, input: ReturnType<typeof parseHandInput>) {
    try {
      return { hand: await prisma.savedHand.create({ data: { sessionId, ...input } }), created: true };
    } catch (error) {
      // The unique index decides, so two phones saving at once can't both win.
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
      const { board, seats } = input;
      const hand = await prisma.savedHand.findUniqueOrThrow({
        where: { sessionId_board_seats: { sessionId, board, seats } },
      });
      return { hand, created: false };
    }
  }

  private async withNames(hands: SavedHand[]) {
    const parsed = hands.map((hand) => ({ ...hand, seats: JSON.parse(hand.seats) as HandSeat[] }));
    const players = await prisma.player.findMany({
      where: { id: { in: [...new Set(parsed.flatMap((h) => h.seats.map((s) => s.playerId)))] } },
      select: { id: true, name: true, nickname: true },
    });
    const byId = new Map(players.map((p) => [p.id, p]));
    return parsed.map((hand) => ({
      ...hand,
      seats: hand.seats.map((seat) => ({
        ...seat,
        name: byId.get(seat.playerId)?.name ?? 'Former player',
        nickname: byId.get(seat.playerId)?.nickname ?? null,
      })),
    }));
  }
}

export const handService = new HandService();
