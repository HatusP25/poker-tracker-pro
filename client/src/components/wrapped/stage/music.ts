import fullUrl from '@/assets/wrapped/full.mp3';
import grooveUrl from '@/assets/wrapped/groove.mp3';
import hitUrl from '@/assets/wrapped/hit.mp3';
import sneakUrl from '@/assets/wrapped/sneak.mp3';
import tensionUrl from '@/assets/wrapped/tension.mp3';
import { BAR, type MusicCue } from '@/lib/wrapped/scenes';
import { getDesk } from './audio';

/**
 * The band.
 *
 * Four mixes of the same eight bars, all playing all the time in lockstep with
 * at most one turned up. Changing the mood is a fade on the next beat that
 * makes musical sense, so it always lands in time. It never stops: for a quiet
 * moment it carries on behind a closed door, so the silence is never mistaken for
 * something having broken. See
 * client/scripts/mix-wrapped-music.py for where they come from.
 */

const BARS = 8;
const OPEN_HZ = 20_000;
/** Dull enough to sound like the next room, bright enough to carry on laptop speakers. */
const SHUT_HZ = 620;

type Mood = 'sneak' | 'tension' | 'groove' | 'full';

const URLS: Record<Mood, string> = { sneak: sneakUrl, tension: tensionUrl, groove: grooveUrl, full: fullUrl };
const MOODS = Object.keys(URLS) as Mood[];

interface Band {
  /** When bar one was, on the audio clock. */
  downbeat: number;
  out: GainNode;
  /** The door between the band and the room. */
  door: BiquadFilterNode;
  faders: Record<Mood, GainNode>;
  sources: AudioBufferSourceNode[];
}

let buffers: Partial<Record<Mood | 'hit', AudioBuffer>> | null = null;
let loading: Promise<void> | null = null;
let band: Band | null = null;
let mood: Mood | null = null;
let leaving = 0;

/** Safe before anyone has touched anything: decoding doesn't need a live context. */
export async function loadMusic(): Promise<void> {
  loading ??= Promise.all(
    Object.entries({ ...URLS, hit: hitUrl }).map(async ([name, url]) => {
      const data = await (await fetch(url)).arrayBuffer();
      return [name, await new OfflineAudioContext(2, 1, 44100).decodeAudioData(data)] as const;
    })
  ).then((all) => {
    buffers = Object.fromEntries(all);
  });
  try {
    await loading;
  } catch (error) {
    loading = null;
    console.warn('Wrapped: music unavailable', error);
  }
}

function stop(fade: number): void {
  const desk = getDesk();
  if (!band || !desk) return;
  const now = desk.ctx.currentTime;
  band.out.gain.cancelScheduledValues(now);
  band.out.gain.setTargetAtTime(0, now, fade / 3);
  band.sources.forEach((s) => s.stop(now + fade + 0.1));
  band = null;
}

/** Everybody in, from bar one, right now. */
function begin(first: Mood): void {
  const desk = getDesk();
  if (!desk || !buffers) return;
  stop(0.03);
  const { ctx, music } = desk;
  const downbeat = ctx.currentTime + 0.02;
  const out = ctx.createGain();
  const door = ctx.createBiquadFilter();
  door.type = 'lowpass';
  door.frequency.value = OPEN_HZ;
  out.connect(door).connect(music);
  const faders = {} as Record<Mood, GainNode>;
  const sources = MOODS.map((name) => {
    const fader = ctx.createGain();
    fader.gain.value = name === first ? 1 : 0;
    fader.connect(out);
    faders[name] = fader;
    const src = ctx.createBufferSource();
    src.buffer = buffers![name]!;
    src.loop = true;
    // A spare bar at each end, so the loop points are nowhere near the file's edges.
    src.loopStart = BAR;
    src.loopEnd = BAR + BAR * BARS;
    src.connect(fader);
    src.start(downbeat, BAR);
    return src;
  });
  band = { downbeat, out, door, faders, sources };
  mood = first;
}

/** Seconds from `after` seconds' time to the next bar line. */
export function untilBar(after = 0): number {
  const desk = getDesk();
  if (!desk || !band) return after;
  const at = desk.ctx.currentTime + after - band.downbeat;
  return after + (Math.ceil(at / BAR - 1e-4) * BAR - at);
}

/** Shut the door on the band, or let it back in. */
function setDoor(shut: boolean): void {
  const desk = getDesk();
  if (!desk || !band) return;
  const now = desk.ctx.currentTime;
  const { frequency } = band.door;
  frequency.cancelScheduledValues(now);
  frequency.setTargetAtTime(shut ? SHUT_HZ : OPEN_HZ, now, shut ? 0.12 : 0.05);
  band.out.gain.setTargetAtTime(shut ? 0.6 : 1, now, shut ? 0.12 : 0.05);
}

function fadeTo(next: Mood): void {
  const desk = getDesk();
  if (!desk || !band) return;
  const now = desk.ctx.currentTime;
  // The next half bar: soon enough to feel like a reaction, late enough to be in time.
  const half = BAR / 2;
  const at = now + (half - ((now - band.downbeat) % half));
  for (const name of MOODS) {
    const g = band.faders[name].gain;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(name === next ? 1 : 0, at, 0.05);
  }
  mood = next;
}

let wanted: MusicCue | null = null;

export function playMusic(cue: MusicCue): void {
  wanted = cue;
  const desk = getDesk();
  if (!desk) return;
  if (!buffers) {
    void loadMusic().then(() => {
      if (buffers && wanted) playMusic(wanted);
    });
    return;
  }
  if (cue === 'hush') {
    if (!band) begin('groove');
    else if (mood !== 'groove') fadeTo('groove');
    setDoor(true);
    return;
  }
  if (cue === 'hit') {
    begin('full');
    const src = desk.ctx.createBufferSource();
    src.buffer = buffers.hit!;
    const g = desk.ctx.createGain();
    g.gain.value = 0.6;
    src.connect(g).connect(desk.music);
    src.start(desk.ctx.currentTime + 0.02);
    return;
  }
  if (!band) begin(cue);
  else if (cue !== mood) fadeTo(cue);
  setDoor(false);
}

/** Say what the band should be playing now that it's allowed to. */
export const resumeMusic = (): void => {
  if (wanted && !band) playMusic(wanted === 'hit' ? 'full' : wanted);
};

/** A show is on. Cancels a goodbye, so going from one show to another doesn't drop out. */
export function enterMusic(): void {
  window.clearTimeout(leaving);
}

export function leaveMusic(): void {
  leaving = window.setTimeout(() => {
    stop(0.6);
    mood = null;
    wanted = null;
  }, 400);
}

/** What's playing, for anyone who needs to check. */
export const musicState = () => ({ playing: !!band, mood, wanted });
