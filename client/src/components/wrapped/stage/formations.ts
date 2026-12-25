import * as THREE from 'three';
import qrcode from 'qrcode-generator';
import { GOLD, type ChipStack, type Formation, type RowCell } from '@/lib/wrapped/scenes';
import { CHIP_HALF } from './chip';

/**
 * Where every chip goes.
 *
 * A layout answers one question, "where is chip i, t seconds in?", so a standing
 * arrangement and a moving one (a turning ring, a fountain) are the same thing
 * to the stage, which only blends from wherever the chip is now.
 */

export interface Pose {
  p: THREE.Vector3;
  q: THREE.Quaternion;
  s: number;
}

export interface LabelSpec {
  text: string;
  kind: 'top' | 'bottom' | 'row';
  at: THREE.Vector3;
}

export interface Layout {
  pose: (i: number, t: number, out: Pose) => void;
  colors: THREE.Color[];
  labels: LabelSpec[];
  /** Only a grid has one: the light that sweeps across and sets each chip off. */
  sweep?: Sweep;
  /** A card under the chips, for something that has to be read. */
  card?: { x: number; z: number; size: number };
}

export interface Sweep {
  /** Seconds into the scene. */
  at: number;
  /** Seconds per column. */
  step: number;
  loops: number;
}

export interface LayoutOptions {
  n: number;
  /** World units across that are safely on screen at the subject's depth. */
  width: number;
  /** Samples a word into chip centres. Needs a canvas, so the stage supplies it. */
  sample: (text: string, max: number, width: number, height: number) => Dots;
}

export interface Dots {
  points: { x: number; y: number }[];
  radius: number;
}

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const FACE = new THREE.Quaternion().setFromAxisAngle(X, Math.PI / 2);
const tmp = new THREE.Quaternion();

/** Repeatable noise in 0..1, so a formation looks the same on every replay. */
const rand = (i: number, salt: number): number => {
  const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

const RACK = ['#C8202F', '#2450D8', '#0F8F56', '#E9A820', '#6A2BD0', '#1B1F2E'];

export const toColor = (css: string): THREE.Color =>
  // three parses the comma form only; the app's palette is space-separated.
  new THREE.Color(css.replace(/hsl\(\s*([^\s,]+)\s+([^\s,]+)\s+([^)\s,]+)\s*\)/, 'hsl($1, $2, $3)'));

const rack = (i: number): THREE.Color => toColor(RACK[Math.floor(rand(i, 9) * RACK.length)]);

/** Spare chips: lying on the felt, clear of whatever is being shown. */
const spare = (i: number, out: Pose) => {
  const angle = rand(i, 1) * Math.PI * 2;
  const r = 7.5 + rand(i, 2) * 11;
  out.p.set(Math.cos(angle) * r * 1.25, CHIP_HALF * 0.5, Math.sin(angle) * r * 0.8 - 2);
  // Nothing in the foreground, where the words are.
  if (out.p.z > -2.5) out.p.z = -2.5 - rand(i, 19) * 6;
  out.q.setFromAxisAngle(Y, rand(i, 3) * Math.PI * 2);
  out.s = 0.5;
};

/** Raked off to the right, with a few left in the far corner. */
const swept = (i: number, out: Pose) => {
  spare(i, out);
  if (i % 11 === 0) {
    out.p.x = 10 + rand(i, 20) * 9;
    out.p.z = -12 - rand(i, 21) * 8;
    return;
  }
  out.p.x = 19 + rand(i, 22) * 9;
};

/** A fountain of chips, each on its own endless loop. */
const erupt = (i: number, t: number, out: Pose) => {
  const period = 2.6 + rand(i, 4) * 1.4;
  const age = (t + rand(i, 5) * period) % period;
  const k = age / period;
  const angle = rand(i, 6) * Math.PI * 2;
  const reach = 2 + rand(i, 7) * 8;
  const peak = 5 + rand(i, 8) * 4.5;
  out.p.set(
    Math.cos(angle) * reach * k,
    4 * peak * k * (1 - k) - 0.6 * k,
    Math.sin(angle) * reach * k * 0.35 - 4.2
  );
  out.q
    .setFromAxisAngle(X, age * (2 + rand(i, 10) * 5))
    .multiply(tmp.setFromAxisAngle(Z, age * (1 + rand(i, 11) * 4)));
  out.s = 0.36 * Math.min(1, k * 8) * Math.min(1, (1 - k) * 6);
};

/** Two cannons either side, arcing over and behind whatever stands in the middle. */
const salute = (i: number, t: number, out: Pose) => {
  erupt(i, t, out);
  const side = i % 2 ? 1 : -1;
  const period = 2.6 + rand(i, 4) * 1.4;
  const k = ((t + rand(i, 5) * period) % period) / period;
  const peak = 6 + rand(i, 8) * 3.5;
  out.p.set(
    side * (7.4 - k * (2 + rand(i, 7) * 9)),
    4 * peak * k * (1 - k) - 0.4,
    -3.5 - rand(i, 6) * 3
  );
  // A salute, not weather: it clears, and leaves the name to be read.
  out.s *= Math.min(1, Math.max(0, (6.5 - t) / 1.5));
};

const fill = (n: number, color: (i: number) => THREE.Color): THREE.Color[] =>
  Array.from({ length: n }, (_, i) => color(i));

export interface StackPlace {
  x: number;
  radius: number;
  spacing: number;
}

/** Evenly spaced along the table, with chips as big as the gaps allow. */
export function placeStacks(count: number, width: number): StackPlace[] {
  const spacing = Math.min(count <= 3 ? 3.6 : 2.2, width / Math.max(1, count));
  const radius = Math.min(count <= 3 ? 1 : 0.74, spacing * 0.42);
  return Array.from({ length: count }, (_, i) => ({
    x: (i - (count - 1) / 2) * spacing,
    radius,
    spacing,
  }));
}

/** Never ask for more chips than exist: shrink every stack by the same factor. */
export function fitStacks(stacks: ChipStack[], n: number): ChipStack[] {
  const total = stacks.reduce((sum, s) => sum + s.chips, 0);
  if (total <= n) return stacks;
  return stacks.map((s) => ({ ...s, unit: 1, chips: Math.floor((s.chips * n) / total) }));
}

function stacksLayout(
  { stacks: requested, tallest: scale }: Extract<Formation, { kind: 'stacks' }>,
  { n, width }: LayoutOptions
): Layout {
  const stacks = fitStacks(requested, n);
  const row = placeStacks(stacks.length, Math.min(width, 10.8));
  const places = stacks.map((s, i) => row[s.seat ?? i]);
  const slots: { stack: number; level: number }[] = [];
  stacks.forEach((s, stack) => {
    for (let level = 0; level < s.chips; level++) slots.push({ stack, level });
  });
  // Few stacks means thick chips, so cap how tall they may stand.
  const tallest = scale ?? Math.max(1, ...stacks.map((s) => s.chips));
  const radius = places[0]?.radius ?? 1;
  const thick = Math.min(CHIP_HALF * 2 * radius, (stacks.length === 1 ? 5.4 : 3.1) / tallest);

  return {
    pose: (i, _t, out) => {
      const slot = slots[i];
      if (!slot) return spare(i, out);
      const place = places[slot.stack];
      out.p.set(
        place.x + (rand(i, 12) - 0.5) * 0.07 * radius,
        thick * (slot.level + 0.5),
        (rand(i, 13) - 0.5) * 0.07 * radius
      );
      out.q.setFromAxisAngle(Y, rand(i, 14) * Math.PI * 2);
      out.s = thick / (CHIP_HALF * 2) < radius ? thick / (CHIP_HALF * 2) : radius;
    },
    colors: fill(n, (i) => {
      const slot = slots[i];
      if (!slot) return rack(i);
      const { color, unit = 1 } = stacks[slot.stack];
      const c = toColor(color);
      // Every other unit a shade down, so the stack can be counted.
      return unit > 1 && Math.floor(slot.level / unit) % 2 ? c.multiplyScalar(0.55) : c;
    }),
    labels: stacks.flatMap((s, i): LabelSpec[] => [
      ...(s.top
        ? [{ text: s.top, kind: 'top' as const, at: new THREE.Vector3(places[i].x, thick * s.chips + 0.12, 0) }]
        : []),
      ...(s.bottom
        ? [{ text: s.bottom, kind: 'bottom' as const, at: new THREE.Vector3(places[i].x, 0, radius + 0.25) }]
        : []),
    ]),
  };
}

function textLayout(
  f: Extract<Formation, { kind: 'text' }>,
  { n, width, sample }: LayoutOptions
): Layout {
  const spareForRain = f.rain ? Math.floor(n * 0.22) : 0;
  const { points, radius } = sample(f.text, n - spareForRain, Math.min(11.5, width), 3.5);
  const base = toColor(f.color);
  const deep = base.clone().multiplyScalar(0.62);
  return {
    pose: (i, t, out) => {
      const dot = points[i];
      if (!dot) return f.rain ? salute(i, t, out) : spare(i, out);
      out.p.set(dot.x, 3.55 + dot.y, 0);
      // A ripple of light crossing the letters.
      const wave = Math.sin(t * 1.7 - dot.x * 0.75 + dot.y * 0.3) * 0.8 + Math.sin(t * 0.9 + i * 2.4) * 0.35;
      out.q
        .setFromAxisAngle(Y, wave * 0.34)
        .multiply(FACE)
        .multiply(tmp.setFromAxisAngle(Y, rand(i, 15) * Math.PI * 2));
      out.p.z = wave * 0.1;
      out.s = radius;
    },
    colors: fill(n, (i) =>
      points[i]
        ? (rand(i, 16) < 0.14 ? deep : base).clone()
        : f.rain
          ? (rand(i, 17) < 0.5 ? toColor(GOLD) : base.clone())
          : rack(i)
    ),
    labels: [],
  };
}

const cellColor = (cell: RowCell): string =>
  cell === null ? '#0B2E36' : typeof cell === 'string' ? cell : cell.ghost;

function rowsLayout(
  f: Extract<Formation, { kind: 'rows' }>,
  { n, width }: LayoutOptions
): Layout {
  const longest = Math.max(1, ...f.rows.map((r) => r.length));
  const pitch = Math.min(1.7, Math.min(11.5, width) / longest, 4.1 / f.rows.length);
  const top = 3.55 + ((f.rows.length - 1) / 2) * pitch;
  const cells = f.rows.flatMap((row, r) =>
    row.map((color, c) => ({
      x: (c - (longest - 1) / 2) * pitch,
      y: top - r * pitch,
      color,
      turn: c + r,
    }))
  );
  return {
    pose: (i, t, out) => {
      const cell = cells[i];
      if (!cell) return spare(i, out);
      const wave = Math.sin(t * 1.5 - cell.turn * 0.4);
      out.p.set(cell.x, cell.y, 0);
      out.q.setFromAxisAngle(Y, wave * 0.22).multiply(FACE);
      out.s = pitch * (typeof cell.color === 'string' ? 0.43 : cell.color ? 0.2 : 0.13);
    },
    colors: fill(n, (i) => (cells[i] ? toColor(cellColor(cells[i].color)) : rack(i))),
    labels: [],
  };
}

function ringLayout(f: Extract<Formation, { kind: 'ring' }>, { n, width }: LayoutOptions): Layout {
  const hoops = [
    { r: 2.0, count: 38, s: 0.15, dir: -0.5 },
    { r: 2.42, count: 34, s: 0.2, dir: 0.28 },
    { r: 2.92, count: 32, s: 0.265, dir: -0.16 },
  ];
  const scale = Math.min(1, width / 7.4);
  const slots = hoops.flatMap((h) => Array.from({ length: h.count }, (_, k) => ({ h, k })));
  const base = toColor(f.color);
  return {
    pose: (i, t, out) => {
      const slot = slots[i];
      if (!slot) return spare(i, out);
      const { h, k } = slot;
      const a = (k / h.count) * Math.PI * 2 + t * h.dir;
      out.p.set(Math.cos(a) * h.r * scale, 3.5 + Math.sin(a) * h.r * scale, 0);
      out.q.setFromAxisAngle(Z, a).multiply(tmp.setFromAxisAngle(Y, Math.sin(t * 1.3 + a * 2) * 0.5)).multiply(FACE);
      out.s = h.s * scale;
    },
    colors: fill(n, (i) =>
      slots[i] ? (slots[i].k % 2 ? base.clone() : toColor('#C8202F')) : rack(i)
    ),
    labels: [],
  };
}

const GRID_HEIGHT = 3.7;

function gridLayout(f: Extract<Formation, { kind: 'grid' }>, { n, width }: LayoutOptions): Layout {
  const cols = Math.max(1, ...f.rows.map((r) => r.nights.length));
  const across = Math.min(11, width * 0.86);
  const px = Math.min(0.75, across / cols);
  const py = Math.min(0.75, GRID_HEIGHT / Math.max(1, f.rows.length));
  const left = -(px * (cols - 1)) / 2 + 0.7;
  const top = 2.95 + (py * (f.rows.length - 1)) / 2;
  const size = Math.min(px, py) * 0.47;
  const cells = f.rows.flatMap((row, r) => row.nights.map((on, c) => ({ r, c, on })));
  const sweep: Sweep = { at: Infinity, step: 0.26, loops: 1 };
  return {
    sweep,
    pose: (i, t, out) => {
      const cell = cells[i];
      if (!cell) return swept(i, out);
      out.p.set(left + cell.c * px, top - cell.r * py, 0);
      out.q.copy(FACE);
      out.s = cell.on ? size : size * 0.16;
      if (!cell.on) return;
      // How long since the light last crossed this column.
      const since = (t - sweep.at) / sweep.step - cell.c;
      if (!(since >= 0)) return;
      const lap = Math.min(sweep.loops - 1, Math.floor(since / cols));
      const age = (since - lap * cols) * sweep.step;
      const pop = Math.exp(-age * 5.5);
      out.s *= 1 + pop * 0.85;
      out.p.z = pop * 0.9;
      out.q.setFromAxisAngle(Y, pop * 1.4).multiply(FACE);
    },
    colors: fill(n, (i) => (cells[i] ? toColor(cells[i].on ? f.rows[cells[i].r].color : '#0B1026') : rack(i))),
    labels: f.rows.map((row, r) => ({
      text: row.label,
      kind: 'row' as const,
      at: new THREE.Vector3(left - px * 0.5 - 0.12, top - r * py, 0),
    })),
  };
}

/** When the two sides of a clash meet, in seconds. */
export const CLASH_AT = 2.3;

function clashLayout(f: Extract<Formation, { kind: 'clash' }>, { n }: LayoutOptions): Layout {
  const sides = [toColor(f.left), toColor(f.right)];
  return {
    pose: (i, t, out) => {
      const side = i % 2 ? 1 : -1;
      const k = Math.min(1, Math.max(0, t / CLASH_AT));
      const rush = k * k * k * k;
      const r = 0.35 + 1.5 * Math.cbrt(rand(i, 30));
      const a = rand(i, 31) * Math.PI * 2 + t * (0.5 + rand(i, 32)) * side;
      const b = Math.acos(2 * rand(i, 33) - 1);
      // They draw back a little before they charge.
      const x = 5.2 + Math.sin(k * Math.PI) * 0.7;
      out.p.set(
        side * x * (1 - rush) + Math.sin(b) * Math.cos(a) * r,
        3.5 + Math.sin(b) * Math.sin(a) * r,
        Math.cos(b) * r
      );
      out.q.setFromAxisAngle(X, a * 1.3).multiply(tmp.setFromAxisAngle(Z, a));
      out.s = 0.3;
    },
    colors: fill(n, (i) => sides[i % 2].clone()),
    labels: [],
  };
}

/** Where the dark squares of a QR code fall, as [column, row], and how many across. */
export function qrModules(url: string): { dark: [number, number][]; count: number } {
  const qr = qrcode(0, 'L');
  qr.addData(url);
  qr.make();
  const count = qr.getModuleCount();
  const dark: [number, number][] = [];
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) if (qr.isDark(row, col)) dark.push([col, row]);
  }
  return { dark, count };
}

function qrLayout(f: Extract<Formation, { kind: 'qr' }>, { n }: LayoutOptions): Layout {
  const { dark, count } = qrModules(f.url);
  const size = 4.2;
  const step = size / count;
  const at = { x: 2.95, z: 0.3 };
  const ink = toColor('#12162A');
  return {
    card: { ...at, size: size + step * 7 },
    pose: (i, _t, out) => {
      const m = dark[i];
      if (!m) return swept(i, out);
      out.p.set(
        at.x + (m[0] - (count - 1) / 2) * step,
        0.05 + CHIP_HALF * step * 0.5,
        at.z + (m[1] - (count - 1) / 2) * step
      );
      out.q.setFromAxisAngle(Y, rand(i, 14) * Math.PI * 2);
      out.s = step * 0.53;
    },
    colors: fill(n, (i) => (dark[i] ? ink : rack(i))),
    labels: [],
  };
}

export function buildLayout(f: Formation, options: LayoutOptions): Layout {
  const { n } = options;
  switch (f.kind) {
    case 'text':
      return textLayout(f, options);
    case 'stacks':
      return stacksLayout(f, options);
    case 'rows':
      return rowsLayout(f, options);
    case 'ring':
      return ringLayout(f, options);
    case 'grid':
      return gridLayout(f, options);
    case 'clash':
      return clashLayout(f, options);
    case 'qr':
      return qrLayout(f, options);
    case 'fountain':
      return {
        pose: erupt,
        colors: fill(n, (i) => (rand(i, 18) < 0.65 ? toColor(f.color) : toColor(GOLD))),
        labels: [],
      };
    case 'swept':
      return { pose: (i, _t, out) => swept(i, out), colors: fill(n, rack), labels: [] };
    case 'pour':
    case 'scatter':
      return { pose: (i, _t, out) => spare(i, out), colors: fill(n, rack), labels: [] };
  }
}
