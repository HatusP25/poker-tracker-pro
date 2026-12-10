/**
 * Chip sounds, synthesised. A clay chip landing is a very short burst of bright
 * noise, so there is nothing to download and no two clicks are identical.
 */

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let muted = false;

const audio = (): AudioContext | null => {
  if (muted || !ctx || ctx.state !== 'running') return null;
  return ctx;
};

/** Browsers only allow sound after a click or a key, so call this from one. */
export function unlockSound(): void {
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
    if (!noise) {
      noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.1), ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
  } catch {
    /* No audio. The show is fine silent. */
  }
}

export const isMuted = (): boolean => muted;

export const setMuted = (value: boolean): void => {
  muted = value;
};

function click(at: number, gain: number): void {
  const a = audio();
  if (!a || !noise) return;
  const src = a.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = 0.8 + Math.random() * 0.5;
  const band = a.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 2600 + Math.random() * 3200;
  band.Q.value = 7;
  const env = a.createGain();
  const t = a.currentTime + at;
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(gain, t + 0.001);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.045 + Math.random() * 0.03);
  src.connect(band).connect(env).connect(a.destination);
  src.start(t, Math.random() * 0.02, 0.09);
}

/** Chips arriving: a riffle that thins out. */
export function riffle(count = 26, over = 1.3): void {
  for (let i = 0; i < count; i++) {
    click(0.35 + Math.pow(Math.random(), 0.8) * over, 0.1 + Math.random() * 0.14);
  }
}

/** Chips falling: loud, then bouncing to rest. */
export function clatter(): void {
  for (let i = 0; i < 46; i++) {
    const k = Math.random();
    click(0.15 + k * k * 1.7, 0.28 * (1 - k * 0.7));
  }
}

/** Four notes and a shimmer, for the champion. */
export function fanfare(): void {
  const a = audio();
  if (!a) return;
  [392, 523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
    const t = a.currentTime + i * 0.1;
    const osc = a.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const env = a.createGain();
    const hold = i === 4 ? 1.6 : 0.5;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.16, t + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, t + hold);
    osc.connect(env).connect(a.destination);
    osc.start(t);
    osc.stop(t + hold);
  });
  riffle(40, 2);
}
