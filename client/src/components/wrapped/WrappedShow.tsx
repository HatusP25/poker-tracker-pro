import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import gsap from 'gsap';
import { Maximize, Minimize, Pause, Play, Volume2, VolumeX, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Slide } from '@/lib/wrapped/slides';
import { ShowProvider, type ShowValue, type SlideProps } from './context';
import { ChipStage, canUseWebGL } from './stage/ChipStage';
import { clearEffects, holdSound, isMuted, setMuted, unlockSound } from './stage/audio';
import { enterMusic, leaveMusic, loadMusic, playMusic, resumeMusic } from './stage/music';
import { clatter, count, lights, rewind, riffle, smash, stamp } from './stage/sound';

// GSAP counts any frame over 500 ms as 33 ms, so on a machine that slow a slide
// would never end. Count up to half a second instead and the show keeps moving.
gsap.ticker.lagSmoothing(500, 500);

/**
 * The player: one slide at a time over a stage that never unmounts.
 *
 * Time belongs to GSAP. The progress bar is the clock, every slide animates on
 * the same global timeline, and the stage has its own pause, so holding the
 * screen stops all of it on the same frame.
 */

const HOLD_MS = 260;
const EXIT_MS = 320;
const REWIND_FOR = 2.4;

interface WrappedShowProps {
  slides: Slide[];
  views: Record<string, ComponentType<SlideProps>>;
  value: Omit<ShowValue, 'next' | 'replay' | 'still' | 'stage'>;
  onExit: () => void;
  label: string;
}

const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const WrappedShow = ({ slides, views, value, onExit, label }: WrappedShowProps) => {
  const stageHost = useRef<HTMLDivElement>(null);
  const labelHost = useRef<HTMLDivElement>(null);
  const stage = useRef<ChipStage | null>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const hold = useRef<{ timer: number; held: boolean } | null>(null);

  const [still] = useState(prefersStill);
  const [index, setIndex] = useState(0);
  /** Bumped on replay, so the same slide index still restarts. */
  const [run, setRun] = useState(0);
  const [leaving, setLeaving] = useState<{ index: number; run: number } | null>(null);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const [quiet, setQuiet] = useState(isMuted);
  const [full, setFull] = useState(() => !!document.fullscreenElement);
  const [idle, setIdle] = useState(false);

  const slide = slides[index];
  const felt = slide.cues.find((c) => c.scene)?.scene?.felt ?? '#0B6B45';

  // ---- Moving about ----
  const go = useCallback(
    (to: number) => {
      unlockSound();
      resumeMusic();
      const next = Math.max(0, Math.min(slides.length - 1, to));
      if (next === index) return;
      setPaused(false);
      setLeaving({ index, run });
      setIndex(next);
    },
    [index, run, slides.length]
  );
  const next = useCallback(() => go(index + 1), [go, index]);
  const prev = useCallback(() => go(index - 1), [go, index]);
  const replay = useCallback(() => {
    unlockSound();
    setLeaving(null);
    setPaused(false);
    setRun((r) => r + 1);
    setIndex(0);
  }, []);

  useEffect(() => {
    if (!leaving) return;
    const t = window.setTimeout(() => setLeaving(null), EXIT_MS);
    return () => window.clearTimeout(t);
  }, [leaving]);

  // ---- The stage ----
  useEffect(() => {
    if (!canUseWebGL()) return;
    try {
      stage.current = new ChipStage(stageHost.current!, labelHost.current!, { still });
    } catch (error) {
      // No 3D on this machine. The slides carry the show over a plain felt.
      console.warn('Wrapped: 3D stage unavailable', error);
    }
    return () => {
      stage.current?.dispose();
      stage.current = null;
    };
  }, [still]);

  useEffect(() => {
    let live = true;
    const calls: gsap.core.Tween[] = [];
    const play = (cue: Slide['cues'][number]) => {
      if (!live) return;
      if (cue.scene) {
        stage.current?.go(cue.scene);
        // A whip-fast move has its own sound, and the dark should be silent.
        if (cue.scene.formation.kind === 'pour') clatter();
        else if (cue.light !== 0 && (cue.scene.pace ?? 1) > 0.4) riffle();
      }
      if (cue.release) {
        stage.current?.release(cue.release);
        if (!cue.release.hush) clatter();
      }
      if (cue.light !== undefined) stage.current?.setLight(cue.light, cue.light !== 0.35);
      if (cue.freeze !== undefined) stage.current?.setFrozen(cue.freeze);
      if (cue.orbit) stage.current?.orbitBy(cue.orbit.angle, cue.orbit.seconds);
      if (cue.music) playMusic(cue.music);
      if (cue.count) count(cue.count);
      if (cue.sound === 'rewind') rewind(REWIND_FOR);
      if (cue.sound === 'lights') lights();
      if (cue.sound === 'stamp') stamp();
      if (cue.sound === 'crash') {
        smash();
        clatter();
      }
    };
    // The chips spell words in this face, so it has to be here first.
    const ready = document.fonts
      ? Promise.race([
          document.fonts.load('900 100px "Anybody Variable"'),
          new Promise((r) => window.setTimeout(r, 1200)),
        ])
      : Promise.resolve();
    clearEffects();
    void ready.then(() => {
      if (!live) return;
      if (still) {
        const last = [...slide.cues].reverse().find((c) => c.scene);
        if (last) play({ at: 0, scene: last.scene, light: last.light ? 1 : undefined, music: last.music });
        return;
      }
      slide.cues.forEach((cue) => {
        if (cue.at === 0) play(cue);
        else calls.push(gsap.delayedCall(cue.at, play, [cue]));
      });
    });
    return () => {
      live = false;
      calls.forEach((c) => c.kill());
    };
  }, [slide, run, still]);

  // ---- The clock ----
  const nextRef = useRef(next);
  nextRef.current = next;
  useEffect(() => {
    if (!bar.current) return;
    if (slide.seconds === null || still) {
      gsap.set(bar.current, { scaleX: 1 });
      return;
    }
    const tween = gsap.fromTo(
      bar.current,
      { scaleX: 0 },
      { scaleX: 1, duration: slide.seconds, ease: 'none', onComplete: () => nextRef.current() }
    );
    return () => {
      tween.kill();
    };
  }, [slide, run, still]);

  useEffect(() => {
    gsap.globalTimeline.paused(paused);
    stage.current?.setPaused(paused);
    holdSound(paused);
  }, [paused]);
  useEffect(
    () => () => {
      gsap.globalTimeline.paused(false);
      holdSound(false);
    },
    []
  );

  // ---- The band ----
  useEffect(() => {
    enterMusic();
    void loadMusic();
    // Already been clicking about in the app? Then there's music from the first frame.
    if (navigator.userActivation?.hasBeenActive) {
      unlockSound();
      resumeMusic();
    }
    // Any touch at all is permission to make noise.
    const wake = () => {
      unlockSound();
      resumeMusic();
    };
    // A hidden tab stops drawing, so it should stop playing too.
    const hide = () => {
      if (document.hidden) holdSound(true);
      else if (!pausedRef.current) holdSound(false);
    };
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
      document.removeEventListener('visibilitychange', hide);
      leaveMusic();
    };
  }, []);

  useEffect(() => setMuted(quiet), [quiet]);

  // ---- Full screen ----
  const toggleFull = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    // The whole page, not just the show: toasts stay visible, and going from the
    // group's show to your own doesn't drop out of full screen.
    else void document.documentElement.requestFullscreen?.().catch(() => undefined);
  }, []);
  useEffect(() => {
    const sync = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  // ---- Keys ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const onControl = (e.target as HTMLElement)?.closest?.('a, button');
      switch (e.key) {
        case 'ArrowRight':
          next();
          break;
        case 'ArrowLeft':
          prev();
          break;
        case ' ':
        case 'Enter':
          if (onControl) return; // It has its own idea of what Enter does.
          next();
          break;
        case 'p':
        case 'P':
          setPaused((v) => !v);
          break;
        case 'f':
        case 'F':
          toggleFull();
          break;
        case 'm':
        case 'M':
          setQuiet((v) => !v);
          break;
        case 'Escape':
          // In full screen the browser spends Esc on leaving it.
          if (!document.fullscreenElement) onExit();
          break;
        default:
          return;
      }
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, prev, onExit, toggleFull]);

  // The controls and the cursor step aside while nobody is touching anything.
  useEffect(() => {
    let timer = 0;
    const wake = () => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), 2600);
    };
    wake();
    window.addEventListener('pointermove', wake);
    window.addEventListener('keydown', wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('keydown', wake);
    };
  }, []);

  // ---- Pointer: click the edges to move, hold anywhere to pause ----
  const onPointerDown = (e: React.PointerEvent) => {
    if (slide.interactive) return;
    if ((e.target as HTMLElement).closest('a, button')) return;
    const state = { timer: 0, held: false };
    state.timer = window.setTimeout(() => {
      state.held = true;
      setPaused(true);
    }, HOLD_MS);
    hold.current = state;
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const state = hold.current;
    hold.current = null;
    if (!state) return;
    window.clearTimeout(state.timer);
    if (state.held) {
      setPaused(false);
      return;
    }
    if (e.clientX < window.innerWidth * 0.3) prev();
    else next();
  };
  const onPointerCancel = () => {
    if (!hold.current) return;
    window.clearTimeout(hold.current.timer);
    if (hold.current.held) setPaused(false);
    hold.current = null;
  };

  const show = useMemo<ShowValue>(
    () => ({ ...value, next, replay, still, stage: () => stage.current }),
    [value, next, replay, still]
  );

  const mounted = leaving ? [leaving, { index, run }] : [{ index, run }];
  const waiting = slide.seconds === null;

  return (
    <ShowProvider value={show}>
      <div
        className={cn('wr-root', idle && !waiting && 'is-idle', paused && 'is-paused')}
        style={{ backgroundColor: felt }}
        role="region"
        aria-roledescription="slideshow"
        aria-label={label}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onPointerLeave={onPointerCancel}
      >
        <div ref={stageHost} className="wr-stage" aria-hidden />
        <div className="wr-shade" aria-hidden />
        <div ref={labelHost} className="wr-labels" aria-hidden />

        {mounted.map((m) => {
          const s = slides[m.index];
          const View = views[s.id];
          const isLeaving = m === leaving;
          return (
            <section
              key={`${m.run}:${m.index}`}
              className={cn('wr-slide', isLeaving && 'is-leaving')}
              data-slide={s.id}
              aria-hidden={isLeaving || undefined}
            >
              {View && <View slide={s} />}
            </section>
          );
        })}

        <div className="wr-progress" aria-hidden>
          {slides.map((s, i) => (
            <span key={`${s.id}:${i}`} className="wr-tick">
              {i < index && <span className="wr-fill" />}
              {i === index && <span key={`${run}:${i}`} ref={bar} className="wr-fill" />}
            </span>
          ))}
        </div>

        <div className="wr-controls">
          <button type="button" onClick={() => setPaused((v) => !v)} aria-label={paused ? 'Play' : 'Pause'}>
            {paused ? <Play /> : <Pause />}
          </button>
          <button type="button" onClick={() => setQuiet((v) => !v)} aria-label={quiet ? 'Turn sound on' : 'Mute'}>
            {quiet ? <VolumeX /> : <Volume2 />}
          </button>
          <button type="button" onClick={toggleFull} aria-label={full ? 'Leave full screen' : 'Full screen'}>
            {full ? <Minimize /> : <Maximize />}
          </button>
          <button type="button" onClick={onExit} aria-label="Close">
            <X />
          </button>
        </div>
      </div>
    </ShowProvider>
  );
};

export default WrappedShow;
