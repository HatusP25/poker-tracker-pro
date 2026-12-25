import { getDesk } from './audio';

/**
 * Chip sounds and the drum kit, synthesised. A clay chip landing is a very short
 * burst of bright noise, so there is nothing to download and no two clicks are
 * identical.
 */

let noise: AudioBuffer | null = null;

function kit() {
  const desk = getDesk();
  if (!desk) return null;
  const { ctx, effects } = desk;
  if (!noise) {
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.5), ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return { ctx, out: effects as AudioNode };
}

type Kit = NonNullable<ReturnType<typeof kit>>;

/** A shaped burst of filtered noise: most of what percussion is. */
function burst(
  { ctx, out }: Kit,
  t: number,
  o: { type: BiquadFilterType; hz: number; q?: number; gain: number; length: number; rate?: number }
): void {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = o.rate ?? 1;
  const filter = ctx.createBiquadFilter();
  filter.type = o.type;
  filter.frequency.value = o.hz;
  filter.Q.value = o.q ?? 1;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(o.gain, t + 0.001);
  env.gain.exponentialRampToValueAtTime(0.0001, t + o.length);
  src.connect(filter).connect(env).connect(out);
  src.start(t, Math.random() * 0.5, o.length + 0.05);
}

/** A pitched thump or ping. */
function tone(
  { ctx, out }: Kit,
  t: number,
  o: { from: number; to?: number; gain: number; length: number; type?: OscillatorType }
): void {
  const osc = ctx.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.from, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.length * 0.5);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(o.gain, t + 0.002);
  env.gain.exponentialRampToValueAtTime(0.0001, t + o.length);
  osc.connect(env).connect(out);
  osc.start(t);
  osc.stop(t + o.length + 0.02);
}

const click = (k: Kit, at: number, gain: number) =>
  burst(k, k.ctx.currentTime + at, {
    type: 'bandpass', hz: 2600 + Math.random() * 3200, q: 7, gain,
    length: 0.045 + Math.random() * 0.03, rate: 0.8 + Math.random() * 0.5,
  });

/** Chips arriving: a riffle that thins out. */
export function riffle(count = 26, over = 1.3): void {
  const k = kit();
  if (!k) return;
  for (let i = 0; i < count; i++) click(k, 0.35 + Math.pow(Math.random(), 0.8) * over, 0.07 + Math.random() * 0.1);
}

/** Chips falling: loud, then bouncing to rest. */
export function clatter(): void {
  const k = kit();
  if (!k) return;
  for (let i = 0; i < 46; i++) {
    const r = Math.random();
    click(k, 0.15 + r * r * 1.7, 0.28 * (1 - r * 0.7));
  }
}

/** One heavy chip into a lot of light ones. */
export function smash(): void {
  const k = kit();
  if (!k) return;
  tone(k, k.ctx.currentTime + 0.42, { from: 140, to: 50, gain: 0.35, length: 0.18 });
  for (let i = 0; i < 16; i++) click(k, 0.42 + Math.random() * Math.random() * 0.9, 0.25);
}

/** Seconds each chip lands when they're counted out. Endless ones keep speeding up. */
export function countTimes({ chips, seconds, endless }: { chips: number; seconds: number; endless?: boolean }): number[] {
  return Array.from({ length: chips }, (_, i) => {
    const k = i / chips;
    return seconds * (endless ? 1 - Math.pow(1 - k, 2.1) : k);
  });
}

/** Chips counted onto the table, one at a time, close to the ear. */
export function count(spec: { chips: number; seconds: number; endless?: boolean }): void {
  const k = kit();
  if (!k) return;
  for (const at of countTimes(spec)) {
    const t = k.ctx.currentTime + at;
    burst(k, t, { type: 'bandpass', hz: 3400, q: 5, gain: 0.55, length: 0.06, rate: 0.9 });
    tone(k, t, { from: 1900, to: 1500, gain: 0.06, length: 0.05, type: 'triangle' });
  }
}

/** Tape running backwards. */
export function rewind(seconds: number): void {
  const k = kit();
  if (!k) return;
  const { ctx, out } = k;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 3;
  band.frequency.setValueAtTime(700, t);
  band.frequency.exponentialRampToValueAtTime(4200, t + seconds);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(0.1, t + 0.1);
  env.gain.linearRampToValueAtTime(0, t + seconds);
  src.connect(band).connect(env).connect(out);
  src.start(t);
  src.stop(t + seconds);
  for (let i = 0; i < seconds * 22; i++) click(k, i / 22, 0.1);
}

/** A very large rubber stamp, coming down on somebody. */
export function stamp(): void {
  const k = kit();
  if (!k) return;
  const t = k.ctx.currentTime;
  tone(k, t, { from: 130, to: 36, gain: 1, length: 0.35 });
  burst(k, t, { type: 'lowpass', hz: 900, gain: 0.9, length: 0.16 });
  burst(k, t, { type: 'highpass', hz: 3000, gain: 0.25, length: 0.05 });
  for (let i = 0; i < 26; i++) {
    const r = Math.random();
    click(k, 0.05 + r * r * 1.3, 0.22 * (1 - r * 0.6));
  }
}

/** The breaker being thrown. */
export function lights(): void {
  const k = kit();
  if (!k) return;
  const t = k.ctx.currentTime;
  tone(k, t, { from: 95, to: 38, gain: 0.7, length: 0.4 });
  burst(k, t, { type: 'highpass', hz: 5000, gain: 0.14, length: 1.1 });
}

// ---- The drum machine ----

/** One voice each, most-present player first. The last always gets the triangle. */
export const VOICES = ['kick drum', 'hi-hat', 'snare', 'low conga', 'high conga', 'cowbell', 'shaker', 'triangle'] as const;
export type Voice = (typeof VOICES)[number];

/** How hard each voice leans on each sixteenth of the bar, so a crowd still grooves. */
const ACCENTS: Record<Voice, number[]> = {
  'kick drum': [1, 0, 0, 0.3, 0, 0, 1, 0, 0, 0.4, 1, 0, 0, 0, 0.3, 0],
  'hi-hat': [1, 0.35, 0.7, 0.35, 1, 0.35, 0.7, 0.5, 1, 0.35, 0.7, 0.35, 1, 0.35, 0.8, 0.5],
  snare: [0, 0, 0, 0.12, 1, 0, 0, 0.25, 0, 0.25, 0, 0.12, 1, 0, 0.12, 0.3],
  'low conga': [0, 0, 0.6, 0, 0, 0, 0.9, 0.6, 0, 0, 0.6, 0, 0, 0, 0.9, 0.6],
  'high conga': [0, 0.5, 0, 0.7, 0, 0.5, 0, 0, 0, 0.7, 0, 0, 0, 0.6, 0, 0.5],
  cowbell: [0.9, 0, 0, 0, 0.7, 0, 0, 0.4, 0, 0, 0.8, 0, 0.7, 0, 0, 0],
  shaker: [0.4, 0.2, 0.8, 0.2, 0.4, 0.2, 0.8, 0.2, 0.4, 0.2, 0.8, 0.2, 0.4, 0.2, 0.8, 0.4],
  triangle: Array(16).fill(1),
};

function strike(k: Kit, voice: Voice, t: number, hard: number): void {
  switch (voice) {
    case 'kick drum':
      tone(k, t, { from: 150, to: 45, gain: 0.8 * hard, length: 0.28 });
      return burst(k, t, { type: 'lowpass', hz: 3000, gain: 0.14 * hard, length: 0.02 });
    case 'hi-hat':
      return burst(k, t, { type: 'highpass', hz: 8000, gain: 0.16 * hard, length: 0.05 });
    case 'snare':
      tone(k, t, { from: 210, to: 160, gain: 0.22 * hard, length: 0.12, type: 'triangle' });
      return burst(k, t, { type: 'highpass', hz: 1800, gain: 0.34 * hard, length: 0.16 });
    case 'low conga':
      return tone(k, t, { from: 230, to: 170, gain: 0.4 * hard, length: 0.24 });
    case 'high conga':
      return tone(k, t, { from: 380, to: 310, gain: 0.32 * hard, length: 0.16 });
    case 'cowbell':
      tone(k, t, { from: 562, gain: 0.09 * hard, length: 0.2, type: 'square' });
      return tone(k, t, { from: 845, gain: 0.09 * hard, length: 0.16, type: 'square' });
    case 'shaker':
      return burst(k, t, { type: 'bandpass', hz: 6200, q: 1.5, gain: 0.2 * hard, length: 0.07 });
    case 'triangle':
      tone(k, t, { from: 4186, gain: 0.13 * hard, length: 1.3 });
      return tone(k, t, { from: 6645, gain: 0.07 * hard, length: 0.9 });
  }
}

/**
 * Play a grid of nights as a drum break. Returns a way to call it off, because
 * somebody will press the arrow key halfway through.
 */
export function playGrid(
  rows: { voice: Voice; nights: boolean[] }[],
  { delay, step, loops, stepsPerBar }: { delay: number; step: number; loops: number; stepsPerBar: number }
): () => void {
  const desk = getDesk();
  const base = kit();
  if (!desk || !base) return () => undefined;
  const out = desk.ctx.createGain();
  out.gain.value = 0.9;
  out.connect(base.out);
  const k: Kit = { ctx: base.ctx, out };
  const start = desk.ctx.currentTime + delay;
  const cols = Math.max(0, ...rows.map((r) => r.nights.length));
  for (let loop = 0; loop < loops; loop++) {
    for (let c = 0; c < cols; c++) {
      const n = loop * cols + c;
      const sixteenth = (n * (16 / stepsPerBar)) % 16;
      for (const row of rows) {
        const hard = row.nights[c] ? ACCENTS[row.voice][sixteenth] : 0;
        if (hard > 0) strike(k, row.voice, start + n * step, hard);
      }
    }
  }
  return () => {
    out.gain.setTargetAtTime(0, desk.ctx.currentTime, 0.02);
    window.setTimeout(() => out.disconnect(), 200);
  };
}
