/**
 * The one audio context, and the faders on it.
 *
 * Everything audible goes through here, so pausing the show pauses the sound on
 * the same instant (the context's own clock stops) and mute is a single fader.
 */

interface Desk {
  ctx: AudioContext;
  master: GainNode;
  music: GainNode;
  effects: GainNode;
}

let desk: Desk | null = null;
let muted = false;
let held = false;

/** Browsers only allow sound after a click or a key, so call this from one. */
export function unlockSound(): void {
  try {
    if (!desk) {
      // Otherwise an iPhone with its ringer off plays the whole show silent.
      const session = (navigator as { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'playback';
      const ctx = new AudioContext();
      const gain = (value: number, to: AudioNode) => {
        const g = ctx.createGain();
        g.gain.value = value;
        g.connect(to);
        return g;
      };
      const master = gain(muted ? 0 : 1, ctx.destination);
      desk = { ctx, master, music: gain(0.62, master), effects: gain(1, master) };
    }
    if (!held) void desk.ctx.resume();
  } catch {
    /* No audio on this machine. The show is fine silent. */
  }
}

/** The desk, once someone has touched something. Null until then. */
export const getDesk = (): Desk | null => desk;

/** Silence any effect still ringing, so a skipped slide doesn't talk over the next. */
export function clearEffects(): void {
  if (!desk) return;
  const old = desk.effects;
  old.gain.setTargetAtTime(0, desk.ctx.currentTime, 0.03);
  window.setTimeout(() => old.disconnect(), 250);
  desk.effects = desk.ctx.createGain();
  desk.effects.connect(desk.master);
}

export const isMuted = (): boolean => muted;

export function setMuted(value: boolean): void {
  muted = value;
  if (desk) desk.master.gain.setTargetAtTime(value ? 0 : 1, desk.ctx.currentTime, 0.02);
}

/** Stop the clock, or let it run. Anything already scheduled waits too. */
export function holdSound(hold: boolean): void {
  held = hold;
  if (!desk) return;
  if (hold) void desk.ctx.suspend();
  else void desk.ctx.resume();
}
