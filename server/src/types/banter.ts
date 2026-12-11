// Banter Pack — shared type contract.
// Mirrored EXACTLY in client/src/types/index.ts (see docs/superpowers/plans/2026-07-12-banter-pack.md).

// ---- Night Titles ----
export type NightTitleId = 'shark' | 'donation' | 'atm' | 'houdini';

export interface NightTitle {
  id: NightTitleId;
  label: string;
  emoji: string;
  playerId: string;
  playerName: string;
}

// ---- The Belt ----
export interface BeltReign {
  playerId: string;
  playerName: string;
  fromDate: string; // ISO date of the session where the reign began
  toDate: string | null; // ISO date reign ended (session lost or forfeited), null = current
  nightsHeld: number; // nights the holder played, from the one they won it through the one they lost it
  defenses: number; // nights the holder played and retained
  takenFromPlayerName: string | null; // null for the first champion
  wonByForfeit: boolean; // the previous holder lost it by missing three nights in a row, not at the table
  missedInARow: number; // nights in a row the holder has missed; 0 once they play
}

export interface BeltLineage {
  current: BeltReign | null;
  history: BeltReign[];
  totalTitleChanges: number;
}

// ---- Achievements ----
export type AchievementId =
  | 'hat-trick'
  | 'comeback-kid'
  | 'phoenix'
  | 'giant-slayer'
  | 'iron-man'
  | 'regular'
  | 'veteran'
  | 'rebuy-royalty'
  | 'double-up'
  | 'untouchable';

export interface EarnedAchievement {
  id: AchievementId;
  name: string;
  emoji: string;
  description: string;
  earnedAt: string;
  sessionId: string;
}

export interface PlayerAchievements {
  playerId: string;
  playerName: string;
  earned: EarnedAchievement[];
}

export interface AchievementsResponse {
  players: PlayerAchievements[];
  recentUnlocks: (EarnedAchievement & { playerId: string; playerName: string })[]; // newest first, cap 10
  catalog: { id: AchievementId; name: string; emoji: string; description: string }[]; // all 10, for greyed silhouettes
}
