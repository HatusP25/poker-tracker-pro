import { useRef, type CSSProperties, type ReactNode } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { cn } from '@/lib/utils';
import { useShow } from './context';

/**
 * The slides' motion vocabulary. Three words, so the DOM stays quiet and the
 * chips stay the spectacle:
 *
 *   Shout  a headline that rises out of its own baseline, stretching as it lands
 *   Rise   a supporting line arriving after it
 *   Count  a figure running up to its value
 *
 * Every one takes `at` (seconds into the slide) and optionally `until`, when it
 * makes way for the next beat. All of it is GSAP, so pausing the global timeline
 * freezes the whole room.
 */

gsap.registerPlugin(useGSAP);

interface Timed {
  at?: number;
  until?: number;
  className?: string;
  style?: CSSProperties;
}

const leave = (target: gsap.TweenTarget, until: number | undefined) => {
  if (until === undefined) return;
  gsap.to(target, { autoAlpha: 0, y: -24, duration: 0.35, delay: until, ease: 'power2.in' });
};

export const Shout = ({
  children,
  at = 0.2,
  until,
  className,
  style,
  as: Tag = 'h2',
}: Timed & { children: string; as?: 'h1' | 'h2' | 'p' }) => {
  const ref = useRef<HTMLHeadingElement>(null);
  const { still } = useShow();

  useGSAP(
    () => {
      if (still) return;
      gsap.from('.wr-word > span', {
        yPercent: 118,
        rotate: 4,
        duration: 1,
        delay: at,
        stagger: 0.07,
        ease: 'expo.out',
      });
      gsap.fromTo(
        ref.current,
        { '--wr-wdth': 62 },
        { '--wr-wdth': 100, duration: 1.5, delay: at, ease: 'expo.out' }
      );
      leave(ref.current, until);
    },
    { scope: ref }
  );

  return (
    <Tag ref={ref} className={cn('wr-shout', still && until !== undefined && 'hidden', className)} style={style}>
      <span className="sr-only">{children}</span>
      <span aria-hidden>
        {children.split(' ').map((word, i) => (
          <span key={i}>
            <span className="wr-word">
              <span>{word}</span>
            </span>{' '}
          </span>
        ))}
      </span>
    </Tag>
  );
};

export const Rise = ({
  children,
  at = 0.6,
  until,
  className,
  style,
}: Timed & { children: ReactNode }) => {
  const ref = useRef<HTMLDivElement>(null);
  const { still } = useShow();

  useGSAP(() => {
    if (still) return;
    gsap.from(ref.current, { autoAlpha: 0, y: 26, duration: 0.8, delay: at, ease: 'power3.out' });
    leave(ref.current, until);
  });

  return (
    <div ref={ref} className={cn(still && until !== undefined && 'hidden', className)} style={style}>
      {children}
    </div>
  );
};

export const Count = ({
  value,
  format,
  at = 0.4,
  seconds = 1.6,
  className,
}: {
  value: number;
  format: (v: number) => string;
  at?: number;
  seconds?: number;
  className?: string;
}) => {
  const ref = useRef<HTMLSpanElement>(null);
  const { still } = useShow();

  useGSAP(() => {
    if (still) return;
    const proxy = { v: 0 };
    const write = () => {
      if (ref.current) ref.current.textContent = format(proxy.v);
    };
    write();
    gsap.to(proxy, { v: value, duration: seconds, delay: at, ease: 'expo.out', onUpdate: write });
  });

  return (
    <span className={className}>
      <span className="sr-only">{format(value)}</span>
      <span ref={ref} aria-hidden>
        {format(value)}
      </span>
    </span>
  );
};
