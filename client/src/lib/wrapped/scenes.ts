/**
 * What the chips can be asked to do.
 *
 * Plain data, no three.js: the running order is built and tested without a
 * renderer, and the stage only ever receives one of these.
 */

export interface ChipStack {
  chips: number;
  color: string;
  /** Alternate shade every `unit` chips, so a stack can be counted. */
  unit?: number;
  top?: string;
  bottom?: string;
  /** Which place along the table, if not the order given. */
  seat?: number;
}

export type Formation =
  /** Lying about on the felt, out of the way. */
  | { kind: 'scatter' }
  /** Raked off the table, leaving clean felt for something else to sit on. */
  | { kind: 'swept' }
  /** Poured from above with real physics. */
  | { kind: 'pour' }
  /** Standing up to spell something. `rain` sends the spare chips up as a gold fountain. */
  | { kind: 'text'; text: string; color: string; rain?: boolean }
  /** `tallest` fixes the scale, so stacks added later don't shrink the first ones. */
  | { kind: 'stacks'; stacks: ChipStack[]; tallest?: number }
  /** A turning ring, with room in the middle for a name. */
  | { kind: 'ring'; color: string }
  | { kind: 'fountain'; color: string }
  /** Big chips facing the camera, in rows. A null leaves a ghost in its place. */
  | { kind: 'rows'; rows: (string | null)[][] };

export type CameraShot = 'front' | 'table' | 'low';

export interface Scene {
  felt: string;
  camera: CameraShot;
  formation: Formation;
  /** Same chips, a few more of them: whatever is already standing stays put. */
  keep?: boolean;
}

/** Something that happens `at` seconds into a slide. */
export interface Cue {
  at: number;
  scene?: Scene;
  /** Let go: hand every chip to the physics engine, with this much of a kick. */
  release?: { kick: number; camera?: CameraShot };
  sound?: 'fanfare';
}

export const GOLD = '#FFAE12';
export const IVORY = '#FFF1D0';
export const SKY = '#7FA8FF';
export const ROSE = '#FF8A9B';
export const SMOKE = '#5B6478';

/** One felt per slide, so each reveal changes the room. */
export const FELT = {
  green: '#0B6B45',
  royal: '#2243B6',
  oxblood: '#8E1B38',
  ink: '#1A2350',
  orange: '#C2500E',
  ash: '#4A1526',
  teal: '#0A6A78',
  plum: '#5A2187',
  midnight: '#1B1747',
} as const;
