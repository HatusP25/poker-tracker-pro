import { prisma } from '../lib/prisma';
import { coerceBackupRow, type BackedUpModel } from './backupRows';

/**
 * Backup / restore.
 *
 * Format v2 (2026-07-30) exists because v1 was lossy in a way that destroyed data:
 * it exported only groups/players/sessions/entries, so an export -> replace-restore
 * round trip permanently dropped every rebuy event, player note and template, threw
 * away each session's status/settlements/completedAt, and — worst — dropped
 * `deletedAt`, resurrecting soft-deleted sessions into the live statistics.
 *
 * v2 covers every model in BACKED_UP_MODELS (backupRows.ts) and every field needed to
 * reconstruct a group exactly.
 * v1 files are still readable, but are refused in `replace` mode: a replace deletes
 * rows that a v1 file provably cannot restore.
 *
 * 2.1.0 (2026-12-27) added saved hands. A 2.0.0 file is still complete for its time,
 * so it stays valid; only a `replace` that would lose hands is refused.
 *
 * `prizePools` (2026-12-28) is optional in every version: 2.0.0 and 2.1.0 files were
 * both written without it. A `replace` from one removes the pools, with a warning.
 */

export const BACKUP_VERSION = '2.1.0';

export interface BackupData {
  version: string;
  exportDate: string;
  /** Groups this backup covers. Absent on v1 files. */
  scope?: { groupIds: string[] };
  data: {
    groups: any[];
    players: any[];
    sessions: any[];
    entries: any[];
    // v2 only — absent on legacy files.
    rebuyEvents?: any[];
    playerNotes?: any[];
    templates?: any[];
    seasons?: any[];
    // 2.1.0 onwards.
    savedHands?: any[];
    // Absent on any file written before prize pools, 2.1.0 ones included.
    prizePools?: any[];
  };
}

export interface ImportOptions {
  mode: 'merge' | 'replace';
  skipDuplicates: boolean;
}

export interface ImportReport {
  success: boolean;
  imported: {
    groups: number;
    players: number;
    sessions: number;
    entries: number;
    rebuyEvents: number;
    savedHands: number;
    playerNotes: number;
    templates: number;
    seasons: number;
    prizePools: number;
  };
  skipped: {
    groups: number;
    players: number;
    sessions: number;
    entries: number;
    rebuyEvents: number;
    savedHands: number;
    playerNotes: number;
    templates: number;
    seasons: number;
    prizePools: number;
  };
  errors: string[];
}

const emptyTally = (): ImportReport['imported'] => ({
  groups: 0,
  players: 0,
  sessions: 0,
  entries: 0,
  rebuyEvents: 0,
  savedHands: 0,
  playerNotes: 0,
  templates: 0,
  seasons: 0,
  prizePools: 0,
});

/** Arrays every backup must carry, in every version. */
const CORE_ARRAYS = ['groups', 'players', 'sessions', 'entries'] as const;
/** Arrays added in v2. Their absence is exactly what made v1 lossy. */
const V2_ARRAYS = ['rebuyEvents', 'playerNotes', 'templates', 'seasons'] as const;

/** Written before hands could be saved, so having none in the file is not an error. */
const predatesSavedHands = (version: string | undefined): boolean =>
  isLegacyBackup(version) || version === '2.0.0';

/**
 * True for backups written by the pre-2026-07-30 exporter (version 1.x).
 * A missing version is not "legacy" — it's invalid, and validateBackup says so.
 */
export function isLegacyBackup(version: string | undefined): boolean {
  return typeof version === 'string' && version.startsWith('1.');
}

/** Everything a v1 file cannot bring back, spelled out for the operator. */
export const LEGACY_LOSS_WARNING =
  'This is a version 1 backup. It does not contain rebuy events, player notes, ' +
  'session templates, seasons, settlement records, session status, or which ' +
  'sessions were deleted. Restoring it will not recreate any of those, and any session it ' +
  'restores will come back as a completed, non-deleted session.';

const MISSING_PRIZE_POOLS_WARNING =
  'This backup does not contain prize pools. Restoring it in replace mode will remove ' +
  "this group's prize pool settings.";

const MISSING_SCORING_WARNING =
  'This backup has seasons from before they could be decided by points. Restoring it in ' +
  'replace mode will leave those seasons decided by money.';

/**
 * Group ids a backup covers — the blast radius of a `replace` restore.
 *
 * Folds in `scope.groupIds` as well as the ids of the groups actually present, so
 * a backup taken of a group that has since been emptied still scopes its own delete
 * rather than silently widening to the whole database.
 */
export function collectBackupGroupIds(backup: BackupData): string[] {
  const ids = new Set<string>();

  for (const g of backup?.data?.groups ?? []) {
    if (g && typeof g.id === 'string') ids.add(g.id);
  }
  for (const id of backup?.scope?.groupIds ?? []) {
    if (typeof id === 'string') ids.add(id);
  }

  return [...ids];
}

/**
 * Finds a hand by id or by its cards. The cards only count when the row has them all:
 * Prisma ignores undefined, so a damaged row would otherwise match every hand there is.
 */
const sameHand = (id: string, { sessionId, board, seats }: Record<string, any>) => ({
  OR: [{ id }, ...(sessionId && board && seats ? [{ sessionId, board, seats }] : [])],
});

export class BackupService {
  /**
   * Export a single group, or the whole database when no groupId is given.
   *
   * Every model is included. Sessions carry status/settlements/completedAt/deletedAt
   * so a restore reproduces the group exactly, including which sessions were deleted.
   */
  async exportDatabase(groupId?: string): Promise<BackupData> {
    const groupScope = groupId ? { id: groupId } : {};
    const byGroup = groupId ? { groupId } : {};
    const viaSession = groupId ? { session: { groupId } } : {};
    const viaPlayer = groupId ? { player: { groupId } } : {};

    const [
      groups,
      players,
      sessions,
      entries,
      rebuyEvents,
      savedHands,
      playerNotes,
      templates,
      seasons,
      prizePools,
    ] = await Promise.all([
      prisma.group.findMany({ where: groupScope }),
      prisma.player.findMany({ where: byGroup }),
      // deletedAt is NOT filtered: a backup must preserve deletion state, not
      // silently drop or resurrect soft-deleted sessions.
      prisma.session.findMany({ where: byGroup }),
      prisma.sessionEntry.findMany({ where: viaSession }),
      prisma.rebuyEvent.findMany({ where: viaSession }),
      prisma.savedHand.findMany({ where: viaSession }),
      prisma.playerNote.findMany({ where: viaPlayer }),
      prisma.sessionTemplate.findMany({ where: byGroup }),
      prisma.season.findMany({ where: byGroup }),
      prisma.prizePool.findMany({ where: byGroup }),
    ]);

    return {
      version: BACKUP_VERSION,
      exportDate: new Date().toISOString(),
      scope: { groupIds: groups.map((g) => g.id) },
      data: {
        groups,
        players,
        sessions,
        entries,
        rebuyEvents,
        playerNotes,
        templates,
        seasons,
        savedHands,
        prizePools,
      },
    };
  }

  /**
   * Validate backup structure. Pure — no DB access.
   */
  validateBackup(backup: any): { valid: boolean; errors: string[]; warnings: string[] } {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!backup?.version) {
      errors.push('Missing backup version');
    }

    if (!backup?.exportDate) {
      warnings.push('Missing export date');
    }

    if (!backup?.data) {
      errors.push('Missing data object');
      return { valid: false, errors, warnings };
    }

    const legacy = isLegacyBackup(backup.version);

    for (const key of CORE_ARRAYS) {
      if (!Array.isArray(backup.data[key])) {
        errors.push(`Missing or invalid ${key} array`);
      }
    }

    if (legacy) {
      warnings.push(LEGACY_LOSS_WARNING);
    } else {
      // A current-version file must be complete; a missing array here means the
      // file is truncated or hand-edited, not merely old.
      for (const key of V2_ARRAYS) {
        if (!Array.isArray(backup.data[key])) {
          errors.push(`Missing or invalid ${key} array`);
        }
      }
      if (!predatesSavedHands(backup.version) && !Array.isArray(backup.data.savedHands)) {
        errors.push('Missing or invalid savedHands array');
      }
      // Not in V2_ARRAYS: absent is fine, but it has to be said before a replace.
      if (backup.data.prizePools === undefined) {
        warnings.push(MISSING_PRIZE_POOLS_WARNING);
      } else if (!Array.isArray(backup.data.prizePools)) {
        errors.push('Missing or invalid prizePools array');
      }
      if (
        Array.isArray(backup.data.seasons) &&
        backup.data.seasons.some((season: any) => season && !season.scoring)
      ) {
        warnings.push(MISSING_SCORING_WARNING);
      }
    }

    if (Array.isArray(backup.data.groups) && backup.data.groups.length === 0) {
      warnings.push('No groups found in backup');
    }
    if (Array.isArray(backup.data.players) && backup.data.players.length === 0) {
      warnings.push('No players found in backup');
    }
    if (Array.isArray(backup.data.sessions) && backup.data.sessions.length === 0) {
      warnings.push('No sessions found in backup');
    }

    if (Array.isArray(backup.data.players) && Array.isArray(backup.data.groups)) {
      const groupIds = new Set(backup.data.groups.map((g: any) => g.id));
      const orphaned = backup.data.players.filter((p: any) => !groupIds.has(p.groupId));
      if (orphaned.length > 0) {
        warnings.push(`Found ${orphaned.length} players with missing group references`);
      }
    }

    return { valid: errors.length === 0, errors, warnings };
  }

  /**
   * Import backup data.
   *
   * `replace` deletes only within the groups this backup covers — never the whole
   * database — and is refused for v1 files, which cannot restore what the delete
   * would remove.
   */
  async importDatabase(backup: BackupData, options: ImportOptions): Promise<ImportReport> {
    const report: ImportReport = {
      success: false,
      imported: emptyTally(),
      skipped: emptyTally(),
      errors: [],
    };

    const validation = this.validateBackup(backup);
    if (!validation.valid) {
      report.errors = validation.errors;
      return report;
    }

    const legacy = isLegacyBackup(backup.version);

    if (options.mode === 'replace' && legacy) {
      report.errors.push(
        'Refusing to run a "replace" restore from a version 1 backup: it would ' +
          'delete rebuy events, player notes, templates and settlements that this ' +
          'file cannot restore. Use "merge" instead. ' +
          LEGACY_LOSS_WARNING
      );
      return report;
    }

    const groupIds = collectBackupGroupIds(backup);

    if (options.mode === 'replace' && groupIds.length === 0) {
      report.errors.push(
        'Refusing to run a "replace" restore from a backup that names no groups — ' +
          'there is nothing to scope the deletion to.'
      );
      return report;
    }

    if (options.mode === 'replace' && !Array.isArray(backup.data.savedHands)) {
      const atRisk = await prisma.savedHand.count({ where: { session: { groupId: { in: groupIds } } } });
      if (atRisk > 0) {
        report.errors.push(
          `Refusing to run a "replace" restore: this backup is from before hands could be saved, ` +
            `so it would delete ${atRisk} saved hand(s) it cannot restore. Use "merge" instead.`
        );
        return report;
      }
    }

    const { skipDuplicates } = options;

    /**
     * Upsert one row. Returns 'imported' | 'skipped', and records errors per row so
     * one bad row doesn't abort a whole restore.
     */
    const upsert = async (
      kind: keyof ImportReport['imported'],
      label: string,
      find: () => Promise<unknown>,
      update: () => Promise<unknown>,
      create: () => Promise<unknown>
    ) => {
      try {
        const existing = await find();
        if (existing && skipDuplicates) {
          report.skipped[kind]++;
          return;
        }
        if (existing) await update();
        else await create();
        report.imported[kind]++;
      } catch (error: any) {
        report.errors.push(`${label}: ${error.message}`);
      }
    };

    try {
      await prisma.$transaction(
        async (tx) => {
          if (options.mode === 'replace') {
            // Scoped to this backup's groups only. Children first for FK order.
            // Any group NOT in this backup is left completely untouched.
            const inScope = { in: groupIds };
            await tx.savedHand.deleteMany({ where: { session: { groupId: inScope } } });
            await tx.rebuyEvent.deleteMany({ where: { session: { groupId: inScope } } });
            await tx.sessionEntry.deleteMany({ where: { session: { groupId: inScope } } });
            await tx.playerNote.deleteMany({ where: { player: { groupId: inScope } } });
            await tx.sessionTemplate.deleteMany({ where: { groupId: inScope } });
            await tx.season.deleteMany({ where: { groupId: inScope } });
            await tx.prizePool.deleteMany({ where: { groupId: inScope } });
            await tx.session.deleteMany({ where: { groupId: inScope } });
            await tx.player.deleteMany({ where: { groupId: inScope } });
            await tx.group.deleteMany({ where: { id: inScope } });
          }

          // Import order respects FK dependencies: parents before children.
          // Row shaping is schema-driven (see backupRows.ts) so a new column is
          // carried automatically instead of being silently dropped on restore.
          const IMPORT_ORDER: Array<{
            kind: keyof ImportReport['imported'];
            model: BackedUpModel;
            rows: any[];
            label: (row: any) => string;
            find: (id: string, row: any) => Promise<unknown>;
            update: (id: string, data: any) => Promise<unknown>;
            create: (data: any) => Promise<unknown>;
          }> = [
            {
              kind: 'groups',
              model: 'Group',
              rows: backup.data.groups ?? [],
              label: (r) => `Group ${r.name}`,
              find: (id) => tx.group.findUnique({ where: { id } }),
              update: (id, data) => tx.group.update({ where: { id }, data }),
              create: (data) => tx.group.create({ data }),
            },
            {
              kind: 'prizePools',
              model: 'PrizePool',
              rows: backup.data.prizePools ?? [],
              label: (r) => `Prize pool ${r.id}`,
              find: (id) => tx.prizePool.findUnique({ where: { id } }),
              update: (id, data) => tx.prizePool.update({ where: { id }, data }),
              create: (data) => tx.prizePool.create({ data }),
            },
            {
              kind: 'players',
              model: 'Player',
              rows: backup.data.players ?? [],
              label: (r) => `Player ${r.name}`,
              find: (id) => tx.player.findUnique({ where: { id } }),
              update: (id, data) => tx.player.update({ where: { id }, data }),
              create: (data) => tx.player.create({ data }),
            },
            {
              kind: 'sessions',
              model: 'Session',
              rows: backup.data.sessions ?? [],
              label: (r) => `Session ${r.id}`,
              find: (id) => tx.session.findUnique({ where: { id } }),
              update: (id, data) => tx.session.update({ where: { id }, data }),
              create: (data) => tx.session.create({ data }),
            },
            {
              kind: 'entries',
              model: 'SessionEntry',
              rows: backup.data.entries ?? [],
              label: (r) => `Entry ${r.id}`,
              find: (id) => tx.sessionEntry.findUnique({ where: { id } }),
              update: (id, data) => tx.sessionEntry.update({ where: { id }, data }),
              create: (data) => tx.sessionEntry.create({ data }),
            },
            {
              kind: 'rebuyEvents',
              model: 'RebuyEvent',
              rows: backup.data.rebuyEvents ?? [],
              label: (r) => `Rebuy ${r.id}`,
              find: (id) => tx.rebuyEvent.findUnique({ where: { id } }),
              update: (id, data) => tx.rebuyEvent.update({ where: { id }, data }),
              create: (data) => tx.rebuyEvent.create({ data }),
            },
            {
              kind: 'savedHands',
              model: 'SavedHand',
              rows: backup.data.savedHands ?? [],
              label: (r) => `Hand ${r.id}`,
              // A hand deleted and saved again has a new id but the same cards. Creating
              // it would break the unique index, which aborts the whole restore.
              find: (id, row) => tx.savedHand.findFirst({ where: sameHand(id, row) }),
              update: (id, data) => tx.savedHand.updateMany({ where: sameHand(id, data), data }),
              create: (data) => tx.savedHand.create({ data }),
            },
            {
              kind: 'playerNotes',
              model: 'PlayerNote',
              rows: backup.data.playerNotes ?? [],
              label: (r) => `Note ${r.id}`,
              find: (id) => tx.playerNote.findUnique({ where: { id } }),
              update: (id, data) => tx.playerNote.update({ where: { id }, data }),
              create: (data) => tx.playerNote.create({ data }),
            },
            {
              kind: 'seasons',
              model: 'Season',
              rows: backup.data.seasons ?? [],
              label: (r) => `Season ${r.name}`,
              find: (id) => tx.season.findUnique({ where: { id } }),
              update: (id, data) => tx.season.update({ where: { id }, data }),
              create: (data) => tx.season.create({ data }),
            },
            {
              kind: 'templates',
              model: 'SessionTemplate',
              rows: backup.data.templates ?? [],
              label: (r) => `Template ${r.name}`,
              find: (id) => tx.sessionTemplate.findUnique({ where: { id } }),
              update: (id, data) => tx.sessionTemplate.update({ where: { id }, data }),
              create: (data) => tx.sessionTemplate.create({ data }),
            },
          ];

          for (const step of IMPORT_ORDER) {
            for (const row of step.rows) {
              await upsert(
                step.kind,
                step.label(row),
                () => step.find(row.id, row),
                // Never rewrite a primary key on update.
                () => step.update(row.id, coerceBackupRow(step.model, row, { omitId: true })),
                () => step.create(coerceBackupRow(step.model, row))
              );
            }
          }
        },
        // A full-group restore does far more work than the default 5s interactive
        // transaction budget allows once a group has real history.
        { timeout: 120_000, maxWait: 10_000 }
      );

      report.success = report.errors.length === 0;
    } catch (error: any) {
      report.errors.push(`Transaction failed: ${error.message}`);
      report.success = false;
    }

    return report;
  }
}

export const backupService = new BackupService();

// Bound method exports so the pure helpers can be imported directly by tests and
// callers without instantiating the service.
export const validateBackup = (backup: any) => backupService.validateBackup(backup);
