import { useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { firstName, monthOf } from '@/lib/wrapped/copy';
import { namedLines } from '@/lib/wrapped/facts';
import type { WrappedRace } from '@/types';
import { useShow } from './context';

/**
 * Everyone's running total, drawn night by night. The right edge is always
 * "now", so the lines stretch to make room as the year goes on.
 *
 * Redrawn by hand each frame rather than through React state: ten paths at
 * 120 Hz is nothing to the DOM and a lot to a reconciler.
 */

const PAD = { l: 8, r: 250, t: 30, b: 46 };
const LABEL_GAP = 40;

interface RaceLinesProps {
  race: WrappedRace;
  /** Follow one player and dim the rest. */
  focus?: string;
  /** Players the slide's text names, so their lines are named too. */
  also?: string[];
  /** Draw a line down at this night, once the race gets there. */
  mark?: number;
  at?: number;
  seconds?: number;
}

const RaceLines = ({ race, focus, also, mark, at = 0.8, seconds = 9 }: RaceLinesProps) => {
  const { data, color, player, money, still } = useShow();
  // The totals are money, so in a points season the top line is not the leader.
  const byPoints = data.scoring === 'POINTS';
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const o = new ResizeObserver(measure);
    o.observe(el);
    return () => o.disconnect();
  }, []);

  const named = namedLines(race, { focus, also });
  const progress = useRef(0);

  useGSAP(
    () => {
      const { w, h } = size;
      if (!w || !h) return;
      const el = box.current!;
      const nights = race.dates.length;
      const padR = Math.min(PAD.r, w * 0.3);
      const points = race.series.map((s) => [0, ...s.totals]);
      const paths = [...el.querySelectorAll<SVGPathElement>('path[data-line]')];
      const heads = [...el.querySelectorAll<HTMLElement>('[data-head]')];
      const zero = el.querySelector<SVGLineElement>('[data-zero]')!;
      const date = el.querySelector<HTMLElement>('[data-date]')!;
      const flag = el.querySelector<SVGLineElement>('[data-mark]');
      const domain = { lo: -1, hi: 1 };

      const draw = (p: number, snap: boolean) => {
        const at = (line: number[], x: number) => {
          const i = Math.min(nights, Math.floor(x));
          const j = Math.min(nights, i + 1);
          return line[i] + (line[j] - line[i]) * (x - i);
        };
        // The frame follows what has been drawn so far.
        let lo = 0;
        let hi = 0;
        points.forEach((line) => {
          for (let i = 0; i <= Math.floor(p); i++) {
            lo = Math.min(lo, line[i]);
            hi = Math.max(hi, line[i]);
          }
          const now = at(line, p);
          lo = Math.min(lo, now);
          hi = Math.max(hi, now);
        });
        const room = Math.max(1, (hi - lo) * 0.12);
        const k = snap ? 1 : 0.14;
        domain.lo += (lo - room - domain.lo) * k;
        domain.hi += (hi + room - domain.hi) * k;

        const span = Math.max(1, p);
        const X = (x: number) => PAD.l + (x / span) * (w - PAD.l - padR);
        const Y = (v: number) =>
          PAD.t + (1 - (v - domain.lo) / (domain.hi - domain.lo)) * (h - PAD.t - PAD.b);

        points.forEach((line, i) => {
          let d = `M${X(0)},${Y(0)}`;
          for (let x = 1; x <= Math.floor(p); x++) {
            // Ease in and out of every night, so the year flows rather than jags.
            const mid = (X(x - 1) + X(x)) / 2;
            d += `C${mid},${Y(line[x - 1])} ${mid},${Y(line[x])} ${X(x)},${Y(line[x])}`;
          }
          if (p % 1 > 0.001) d += `L${X(p)},${Y(at(line, p))}`;
          paths[i].setAttribute('d', d);
        });

        if (flag && mark !== undefined) {
          // Points start at zero, so night `mark` sits one along.
          const x = String(X(mark + 1));
          flag.setAttribute('x1', x);
          flag.setAttribute('x2', x);
          flag.style.opacity = p >= mark + 1 ? '1' : '0';
        }
        zero.setAttribute('y1', String(Y(0)));
        zero.setAttribute('y2', String(Y(0)));

        // Name tags, pushed apart where they would sit on each other.
        const tags = heads
          .map((head) => {
            const i = Number(head.dataset.head);
            return { head, value: at(points[i], p), y: Y(at(points[i], p)), i };
          })
          .sort((a, b) => a.y - b.y || a.i - b.i);
        const placed = tags.map((t) => t.y);
        for (let i = 1; i < placed.length; i++) placed[i] = Math.max(placed[i], placed[i - 1] + LABEL_GAP);
        const over = placed.length ? Math.max(0, placed[placed.length - 1] - (h - 16)) : 0;
        tags.forEach((t, i) => {
          t.head.style.transform = `translate3d(${X(p)}px, ${placed[i] - over}px, 0)`;
          t.head.style.setProperty('--dot', `${t.y - (placed[i] - over)}px`);
          t.head.classList.toggle('is-leading', !focus && i === 0);
          const value = t.head.querySelector('[data-value]')!;
          value.textContent = money(Math.round(t.value), true);
        });

        date.textContent = monthOf(race.dates[Math.max(0, Math.min(nights - 1, Math.ceil(p) - 1))]);
      };

      if (still || progress.current >= nights) {
        draw(nights, true);
        return;
      }
      const proxy = { p: 0 };
      draw(0, true);
      gsap.to(proxy, {
        p: nights,
        duration: seconds,
        delay: at,
        ease: 'power1.inOut',
        onUpdate: () => {
          progress.current = proxy.p;
          draw(proxy.p, false);
        },
        // Let the frame settle after the last night lands.
        onComplete: () => {
          gsap.to({}, { duration: 0.7, onUpdate: () => draw(nights, false) });
        },
      });
      gsap.from(el, { autoAlpha: 0, duration: 0.6, delay: Math.max(0, at - 0.5) });
    },
    { dependencies: [size.w, size.h], revertOnUpdate: true }
  );

  // Faint first, named after, focus last, so the one being followed is on top.
  const order = race.series
    .map((s, i) => ({ s, i }))
    .sort((a, b) => Number(named.has(a.s.playerId)) - Number(named.has(b.s.playerId)));

  return (
    <div ref={box} className="wr-race" role="img" aria-label={
      (byPoints ? 'Running money totals, which do not decide this season. ' : 'Running totals. ') +
      race.series
        .map((s) => `${player(s.playerId).name} ${money(s.totals[s.totals.length - 1], true)}`)
        .join(', ')
    }>
      <svg width={size.w} height={size.h} aria-hidden>
        <line data-zero x1={0} x2={size.w} className="wr-race-zero" />
        {mark !== undefined && <line data-mark y1={0} y2={size.h} className="wr-race-mark" />}
        {/* Drawn in series order for the animator; stacked by importance via CSS order. */}
        {race.series.map((s, i) => (
          <path
            key={s.playerId}
            data-line={i}
            className={named.has(s.playerId) ? 'wr-race-line' : 'wr-race-line is-faint'}
            style={{ stroke: named.has(s.playerId) ? color(s.playerId) : undefined }}
          />
        ))}
      </svg>
      {order
        .filter(({ s }) => named.has(s.playerId))
        .map(({ s, i }) => (
          <div key={s.playerId} data-head={i} className="wr-race-head" style={{ color: color(s.playerId) }} aria-hidden>
            <span className="wr-race-dot" />
            <span className="wr-race-name">{firstName(player(s.playerId).name)}</span>
            <span className="wr-race-value" data-value />
          </div>
        ))}
      {byPoints && <p className="wr-race-note" aria-hidden>Money, not points</p>}
      <p data-date className="wr-race-date" aria-hidden />
    </div>
  );
};

export default RaceLines;
