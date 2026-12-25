import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { firstName } from '@/lib/wrapped/copy';
import { roasts } from '@/lib/wrapped/roast';
import { cn } from '@/lib/utils';
import { stampAt } from '@/lib/wrapped/slides';
import { useShow, type SlideProps } from '../context';
import { Rise, Shout } from '../motion';

/**
 * One person, one charge, one verdict. Their name is up there in chips, and the
 * stamp coming down is what breaks it.
 */
const Roast = ({ slide }: SlideProps) => {
  const { data, me, money, player, still } = useShow();
  const ref = useRef<HTMLDivElement>(null);
  const all = roasts(data, money);
  const playerId = slide.playerId ?? me!.playerId;
  const charge = all.find((c) => c.playerId === playerId)!;
  // Alone with your own charge, or last in the line: either way it's the big one.
  const worst = !slide.playerId || all[all.length - 1].playerId === playerId;
  const at = stampAt(worst);

  useGSAP(
    () => {
      if (still) return;
      gsap.fromTo(
        '.wr-stamp',
        { autoAlpha: 0, scale: 3.2, rotate: 8 },
        { autoAlpha: 1, scale: 1, rotate: -9, duration: 0.16, delay: at - 0.13, ease: 'power3.in' }
      );
      // The table jumps.
      gsap.fromTo(
        ref.current,
        { x: 0, y: 0 },
        {
          keyframes: { x: [0, -14, 12, -8, 6, -3, 0], y: [0, 10, -8, 6, -4, 2, 0] },
          duration: worst ? 0.6 : 0.4,
          delay: at,
          ease: 'power2.out',
        }
      );
    },
    { scope: ref }
  );

  return (
    <div ref={ref} className="wr-roast">
      <div className="wr-foot is-centred">
        <Rise at={0.5} className="wr-say wr-charge">
          {/* The stamp destroys the name, so the words have to carry it too. */}
          {slide.playerId
            ? `${firstName(player(playerId).name)}, you are charged with`
            : 'And you, for the record, are charged with'}
        </Rise>
        <Shout at={0.8}>{charge.title}</Shout>
        <Rise at={1.5} className="wr-say">{charge.line}</Rise>
      </div>
      <p className={cn('wr-stamp', worst && 'is-worst')}>{worst ? 'Guilty as fuck' : 'Guilty'}</p>
    </div>
  );
};

export default Roast;
