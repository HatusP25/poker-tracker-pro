import { useEffect, useRef, useState, type ComponentType, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { dayOf, firstName, ordinal, plural } from '@/lib/wrapped/copy';
import { credits, heroOrZero, leadSince, listOf, whatIf } from '@/lib/wrapped/facts';
import { BAR } from '@/lib/wrapped/scenes';
import {
  LAST_ONES, REWIND_AT, band, creditsRoll, gridTiming, lastOneTime, podiumBeats, type GroupSlideId,
} from '@/lib/wrapped/slides';
import { buildSeasonCardScene } from '@/lib/shareCard';
import { getCurrencySymbol } from '@/lib/nightMessage';
import ShareCardButton from '@/components/share/ShareCardButton';
import { useShow, type SlideProps } from '../context';
import { Count, Rise, Shout } from '../motion';
import { playMusic, untilBar } from '../stage/music';
import { VOICES, countTimes, playGrid, smash } from '../stage/sound';
import PersonaCard from '../PersonaCard';
import RaceLines from '../RaceLines';

const useName = () => {
  const { player } = useShow();
  return (id: string) => firstName(player(id).name);
};

const Intro = () => {
  const { data, next } = useShow();
  return (
    <div className="wr-foot is-centred">
      <Shout as="h1" at={4.3}>{`${data.group.name}, wrapped`}</Shout>
      <Rise at={4.8} className="wr-say">Somebody in this room has been robbing you</Rise>
      <Rise at={5.2} className="wr-actions">
        <button type="button" className="wr-button is-primary" onClick={next}>
          Deal me in
        </button>
      </Rise>
      <Rise at={5.6} className="wr-hint">
        <span><kbd>F</kbd>full screen</span>
        <span><kbd>←</kbd><kbd>→</kbd>move</span>
        <span><kbd>P</kbd>pause</span>
      </Rise>
    </div>
  );
};

const Nights = () => {
  const { data } = useShow();
  const { nights, seats, players } = data.totals;
  return (
    <div className="wr-foot">
      <Shout at={0.7}>{nights === 1 ? 'night around the table' : 'nights around the table'}</Shout>
      <Rise at={1.4} className="wr-say">{`${players} of you filled ${plural(seats, 'seat')}`}</Rise>
    </div>
  );
};

/** The attendance record, played as a drum break. */
const Year = ({ slide }: SlideProps) => {
  const { data, stage, still } = useShow();
  const name = useName();
  // As many players as the stage was given rows for.
  const { formation } = slide.cues[0].scene!;
  const rows = formation.kind === 'grid' ? formation.rows.length : 1;
  const cast = band(data, rows * data.totals.nights);
  const lead = cast[0];
  const last = cast[cast.length - 1];
  const rare = cast.length >= 3 && last.nights / data.totals.nights <= 0.4;

  useGSAP(() => {
    if (still) return;
    let stop = () => {};
    const { step, stepsPerBar, loops } = gridTiming(data.totals.nights);
    // The chips need a moment to line up, and then everything waits for the one.
    gsap.delayedCall(2, () => {
      const delay = untilBar(0.4);
      stop = playGrid(
        cast.map((p, i) => ({
          voice: i === cast.length - 1 && cast.length >= 3 ? 'triangle' : VOICES[i],
          nights: p.results.map((r) => r !== null),
        })),
        { delay, step, loops, stepsPerBar }
      );
      gsap.delayedCall(delay, () => stage()?.sweep(step, loops));
    });
    return () => stop();
  });

  return (
    <>
      <div className="wr-head">
        <Shout at={0.3}>Your year, as a drum solo</Shout>
      </div>
      <div className="wr-foot">
        <Rise at={2.4 + BAR} className="wr-say">
          {`${name(lead.playerId)} is the kick drum, because ${name(lead.playerId)} is always there`}
        </Rise>
        {rare && (
          <Rise at={5 + BAR} className="wr-say">
            {`That lonely little ting is ${name(last.playerId)}`}
          </Rise>
        )}
      </div>
    </>
  );
};

const Pot = () => {
  const { data, money } = useShow();
  const { biggestPot } = data;
  return (
    <>
      <div className="wr-foot">
        <Shout at={0.7} until={3.7}>went into the middle</Shout>
        <Rise at={1.4} until={3.7} className="wr-say">
          {`About ${money(data.totals.pot / data.totals.nights)} a night`}
        </Rise>
      </div>
      {biggestPot && (
        <div className="wr-head">
          <Shout at={4.4}>{`The biggest pot was ${money(biggestPot.value)}`}</Shout>
          <Rise at={5} className="wr-say">
            {`${dayOf(biggestPot.date)}, with ${biggestPot.players} of you at the table`}
          </Rise>
        </div>
      )}
    </>
  );
};

const Rebuys = () => {
  const { data } = useShow();
  const name = useName();
  const king = data.rebuyKing!;
  if (king.value >= LAST_ONES.length) {
    const quiet = lastOneTime(LAST_ONES.length);
    return (
      <>
        {LAST_ONES.map((line, i) => (
          <div key={line} className="wr-head">
            <Shout at={lastOneTime(i)} until={lastOneTime(i + 1) - 0.25}>{line}</Shout>
          </div>
        ))}
        <div className="wr-head">
          <Shout at={quiet + 0.7}>{`${name(king.playerId)} said that ${king.value} times`}</Shout>
          <Rise at={quiet + 4} className="wr-say">
            {`Out of ${data.totals.rebuys} trips back to the bank. Thank you for your service.`}
          </Rise>
        </div>
      </>
    );
  }
  return (
    <>
      <div className="wr-foot">
        <Shout at={0.7} until={3.2}>trips back to the bank</Shout>
      </div>
      <div className="wr-head">
        <Shout at={3.9}>{`${name(king.playerId)}, thank you for your service`}</Shout>
        <Rise at={4.6} className="wr-say">
          {`${king.value} of the ${data.totals.rebuys} rebuys were theirs`}
        </Rise>
      </div>
    </>
  );
};

const Best = () => {
  const { data, money } = useShow();
  const name = useName();
  const fact = data.bestNight!;
  return (
    <div className="wr-foot is-centred">
      <Rise at={0.5} className="wr-figure">
        <Count at={0.6} seconds={2} value={fact.value} format={(v) => money(v, true)} />
      </Rise>
      <Shout at={1.3}>{`${name(fact.playerId)} had the night of the year`}</Shout>
      <Rise at={2} className="wr-say">{dayOf(fact.date)}</Rise>
    </div>
  );
};

const Point = () => (
  <>
    <div className="wr-head">
      <Shout at={0.2} until={6.6}>Everybody point</Shout>
      <Rise at={0.9} until={3.3} className="wr-say">
        On three, point at whoever lost the most in one night
      </Rise>
    </div>
    <div className="wr-foot is-centred">
      <Shout at={7}>Hold it there</Shout>
    </div>
  </>
);

/** The tower goes, time stops, and everyone gets a good long look. */
const Worst = () => {
  const { data, money } = useShow();
  const name = useName();
  const { worstNight, worstTies } = data;
  const fact = worstNight!;
  return (
    <>
      <div className="wr-head">
        <Shout at={0.3} until={2.9}>{`It was ${name(fact.playerId)}`}</Shout>
      </div>
      <div className="wr-foot">
        <Shout at={3.9} until={7.4}>
          {fact.rebuys > 0
            ? `${name(fact.playerId)}, ${money(fact.buyIn)} in, about to say “one more”`
            : `${name(fact.playerId)}, feeling good about this one`}
        </Shout>
        <Rise at={4.8} until={7.4} className="wr-say">{dayOf(fact.date)}, just before</Rise>
      </div>
      <div className="wr-centre">
        <Rise at={7.9} className="wr-figure">
          <Count at={7.9} seconds={1.1} value={fact.value} format={(v) => money(v, true)} />
        </Rise>
      </div>
      <div className="wr-head">
        <Rise at={9} className="wr-say">
          {worstTies.length > 0
            ? `And ${listOf(worstTies.map((t) => name(t.playerId)))} matched it exactly on ${dayOf(worstTies[0].date)}`
            : 'We agreed never to bring it up again'}
        </Rise>
      </div>
    </>
  );
};

const Hero = () => {
  const { data } = useShow();
  const name = useName();
  const { playerId, tops, bottoms } = heroOrZero(data)!;
  return (
    <div className="wr-foot">
      <Shout at={0.6}>{`${name(playerId)} won ${plural(tops, 'night')}`}</Shout>
      <Shout at={2.6}>{`and finished dead last on ${bottoms}`}</Shout>
      <Rise at={4} className="wr-say">There is no middle setting</Rise>
    </div>
  );
};

const Streaks = () => {
  const { data } = useShow();
  const name = useName();
  const { hotStreak, coldStreak } = data;
  return (
    <div className="wr-foot wr-pair">
      {hotStreak && (
        <div>
          <Shout at={0.6}>{`${name(hotStreak.playerId)} could not lose`}</Shout>
          <Rise at={1.3} className="wr-say">{`${plural(hotStreak.count, 'win')} in a row`}</Rise>
        </div>
      )}
      {coldStreak && (
        <div>
          <Shout at={hotStreak ? 2.4 : 0.6}>
            {coldStreak.playerId === hotStreak?.playerId
              ? `${name(coldStreak.playerId)} also could not win`
              : `${name(coldStreak.playerId)} could not win`}
          </Shout>
          <Rise at={hotStreak ? 3.1 : 1.3} className="wr-say">
            {`${coldStreak.count} losses in a row`}
          </Rise>
        </div>
      )}
    </div>
  );
};

const Rivalry = () => {
  const { data } = useShow();
  const name = useName();
  const { aId, bId, aAhead, bAhead, shared } = data.rivalry!;
  const ahead = aAhead > bAhead ? aId : bId;
  return (
    <div className="wr-head">
      <Shout at={0.4}>
        {Math.abs(aAhead - bAhead) <= 1
          ? `${name(aId)} and ${name(bId)} still can't settle it`
          : `${name(ahead)} has the edge on ${name(ahead === aId ? bId : aId)}`}
      </Shout>
      <Rise at={1.2} className="wr-say">
        {`${plural(shared, 'night')} at the same table, and this is who finished ahead`}
      </Rise>
    </div>
  );
};

const Belt = () => {
  const { data } = useShow();
  const name = useName();
  const { holderId, titleChanges, defenses } = data.belt!;
  return (
    <>
      <div className="wr-ring">
        <Shout at={1.1}>{name(holderId)}</Shout>
        <Rise at={1.7} className="wr-say">has The Belt</Rise>
      </div>
      <div className="wr-foot is-centred">
        <Rise at={2.6} className="wr-say">
          {titleChanges === 0
            ? `Never lost it. ${plural(defenses, 'title defense')} and counting.`
            : `It changed hands ${plural(titleChanges, 'time')} along the way`}
        </Rise>
      </div>
    </>
  );
};

/** Third, second, first, in the dark. You hear them before you see them. */
const Champion = () => {
  const { data, money, player, still } = useShow();
  const name = useName();
  const ref = useRef<HTMLDivElement>(null);
  const beats = podiumBeats(data);
  const reveal = beats[beats.length - 1].nameAt;
  const champions = data.championIds;
  const champion = player(champions[0]);
  const second = data.players.find((p) => p.rank > 1);
  const clear = second ? champion.profit - second.profit : 0;

  // A dot per click, for anyone watching with the sound off.
  useGSAP(
    () => {
      if (still) return;
      beats.forEach((b, i) => {
        const dots = ref.current!.querySelectorAll(`[data-beat="${i}"] i`);
        countTimes({ chips: b.chips, seconds: b.countFor, endless: b.place === 1 }).forEach((t, d) => {
          gsap.from(dots[d], { autoAlpha: 0, scale: 0.4, duration: 0.12, delay: b.countAt + t });
        });
        gsap.to(ref.current!.querySelector(`[data-beat="${i}"]`), {
          autoAlpha: 0,
          duration: 0.12,
          delay: b.nameAt - 0.12,
        });
      });
    },
    { scope: ref }
  );

  return (
    <div ref={ref}>
      <div className="wr-centre">
        <Shout at={0.4} until={2.1}>Nobody talk</Shout>
      </div>
      {!still &&
        beats.map((b, i) => (
          <div key={b.place}>
            <div className="wr-centre">
              <Rise at={b.at} until={b.nameAt - 0.15} className="wr-say">
                {b.ids.length > 1 ? `Tied for ${ordinal(b.place)}` : `${['', 'First', 'Second', 'Third'][b.place]} place`}
              </Rise>
              <div data-beat={i} className="wr-dots" aria-hidden>
                {Array.from({ length: b.chips }, (_, d) => <i key={d} />)}
              </div>
            </div>
            {b.place > 1 && (
              <div className="wr-centre">
                <Shout at={b.nameAt} until={b.nameAt + 1.6}>{listOf(b.ids.map(name))}</Shout>
                <Rise at={b.nameAt + 0.2} until={b.nameAt + 1.6} className="wr-say">
                  {b.ids.length > 1
                    ? `Dead level on ${money(player(b.ids[0]).profit, true)}`
                    : money(player(b.ids[0]).profit, true)}
                </Rise>
              </div>
            )}
          </div>
        ))}
      <div className="wr-foot is-centred">
        <Shout at={reveal + 1.3}>
          {champions.length > 1 ? listOf(champions.map(name)) : 'Your champion'}
        </Shout>
        <Rise at={reveal + 1.9} className="wr-say">
          {champions.length > 1
            ? `Nothing between them: ${money(champion.profit, true)} each`
            : clear > 0
              ? `${money(champion.profit, true)}, and ${money(clear)} clear of everybody else`
              : `${money(champion.profit, true)} over ${plural(champion.nights, 'night')}`}
        </Rise>
      </div>
    </div>
  );
};

/** Rewind the tape, and watch how it was done. */
const Flashback = ({ slide }: SlideProps) => {
  const { data, color } = useShow();
  const name = useName();
  const ref = useRef<HTMLDivElement>(null);
  const { still } = useShow();
  const race = slide.cues[slide.cues.length - 1].at;
  const since = leadSince(data);
  const twist = whatIf(data);
  const champion = name(data.championId!);

  useGSAP(
    () => {
      if (still) return;
      gsap.set('.wr-tape', { autoAlpha: 0 });
      gsap.set('.wr-tape', { autoAlpha: 1, delay: REWIND_AT });
      gsap.to('.wr-tape', { autoAlpha: 0, duration: 0.25, delay: race - 0.2 });
      gsap.fromTo('.wr-tape', { backgroundPositionY: 0 }, { backgroundPositionY: 900, duration: 2.6, delay: REWIND_AT, ease: 'none' });
    },
    { scope: ref }
  );

  const last = data.race.dates.length - 1;
  const line = !since
    ? 'Here is how it happened'
    : since.index === 0
      ? `${champion} led from the very first night`
      : since.index === last
        ? `${champion} only took the lead on the very last night`
        : `In front since ${dayOf(since.date)}`;

  return (
    <div ref={ref}>
      {!still && <div className="wr-tape" aria-hidden><span>◀◀</span></div>}
      <div className="wr-head">
        <Shout at={0.2} until={race - 0.3}>Hold on. Rewind that.</Shout>
      </div>
      <div className="wr-head">
        <Shout at={race + 6.4}>{line}</Shout>
        <Rise at={race + 7.3} className="wr-say">
          {since && since.index < last ? 'Nobody said a word' : 'Nobody saw it coming'}
        </Rise>
        <Rise at={race + 9} className="wr-say" style={{ color: twist ? color(twist.championId) : undefined }}>
          {twist
            ? `Erase ${dayOf(twist.date)}, though, and ${name(twist.championId)} wins the year`
            : 'And no single night would have changed it'}
        </Rise>
      </div>
      <RaceLines race={data.race} at={still ? 0 : race + 0.3} seconds={5.8} mark={since && since.index > 0 ? since.index : undefined} />
    </div>
  );
};

const SHOTS = 10;

/** Last place gets ten chips and a clear line of sight to the champion's name. */
const Shot = ({ slide }: SlideProps) => {
  const { data, stage, next } = useShow();
  const name = useName();
  const [left, setLeft] = useState(SHOTS);
  const [over, setOver] = useState(false);
  const idle = useRef<gsap.core.Tween | null>(null);
  const losers = data.players.filter((p) => p.rank === data.players[data.players.length - 1].rank);
  const who = listOf(losers.map((p) => firstName(p.name)));
  const champion = name(data.championId!);
  const armed = left < SHOTS;

  // Nobody at the laptop? Carry on without them.
  useEffect(() => {
    if (over) return;
    idle.current = gsap.delayedCall(armed ? 6 : 20, () => (armed ? setOver(true) : next()));
    return () => void idle.current?.kill();
  }, [left, over, armed, next]);

  useEffect(() => {
    if (left > 0) return;
    const t = gsap.delayedCall(2.4, () => setOver(true));
    return () => void t.kill();
  }, [left]);

  useEffect(() => {
    if (!over) return;
    stage()?.go(slide.cues[0].scene!);
    playMusic('hit');
    const t = gsap.delayedCall(5, next);
    return () => void t.kill();
  }, [over, stage, slide, next]);

  const fire = (e: PointerEvent) => {
    if (left === 0 || over || (e.target as HTMLElement).closest('button')) return;
    stage()?.throwAt(e.clientX, e.clientY);
    smash();
    setLeft((n) => n - 1);
  };

  return (
    <div className={cn('wr-range', over && 'is-over')} onPointerDown={fire}>
      {over ? (
        <div className="wr-foot is-centred">
          <Shout at={0.9}>{`${champion} does that`}</Shout>
        </div>
      ) : (
        <div className="wr-foot is-centred">
          <Shout at={0.8}>{losers.length > 1 ? `${who}, you came last` : `${who}, you finished last`}</Shout>
          <Rise at={1.5} className="wr-say">
            {`Come up here. You get ten chips. Click ${champion}’s name.`}
          </Rise>
          <Rise at={2} className="wr-ammo">
            {Array.from({ length: SHOTS }, (_, i) => <i key={i} className={i < left ? undefined : 'is-spent'} />)}
            <span className="sr-only">{`${left} chips left`}</span>
          </Rise>
          <button type="button" className="wr-skip" onClick={armed ? () => setOver(true) : next}>
            {armed ? 'That’s enough' : 'Skip'}
          </button>
        </div>
      )}
    </div>
  );
};

/** Everything won, plus everything lost. */
const Take = () => {
  const { data, money } = useShow();
  const { take, nights } = data.totals;
  const whole = Math.abs(take) < 1;
  return (
    <>
      <div className="wr-head is-centred">
        <Shout at={0.2} until={2.2}>{`${plural(nights, 'night')}. All of you. Put together.`}</Shout>
      </div>
      <div className="wr-foot is-centred">
        <Shout at={3.4}>{whole ? 'You robbed each other' : take < 0 ? `You robbed each other, and lost ${money(-take)}` : `You robbed each other, and somehow made ${money(take)}`}</Shout>
        <Rise at={4.2} className="wr-say">
          {whole ? 'Nothing came out that didn’t go in' : take < 0 ? 'Check the sofa' : 'Somebody can’t count'}
        </Rise>
        <Rise at={6} className="wr-say wr-strong">So it must be the company</Rise>
      </div>
    </>
  );
};

/** The end titles, then everyone back to even. */
const Credits = ({ slide }: SlideProps) => {
  const { data, still } = useShow();
  const ref = useRef<HTMLDivElement>(null);
  const lines = credits(data);
  const roll = creditsRoll(data);
  const january = slide.cues.length > 1;
  const last = data.players[data.players.length - 1];

  useGSAP(
    () => {
      if (still) return;
      const reel = ref.current!.querySelector<HTMLElement>('.wr-roll')!;
      gsap.fromTo(
        reel,
        { y: window.innerHeight * 0.75 },
        { y: -reel.offsetHeight - window.innerHeight * 0.2, duration: roll, ease: 'none' }
      );
    },
    { scope: ref }
  );

  return (
    <div ref={ref}>
      {!(still && january) && (
        <div className="wr-credits">
          <dl className="wr-roll">
            {lines.map((c) => (
              <div key={c.role}>
                <dt>{c.role}</dt>
                <dd>{c.name}</dd>
              </div>
            ))}
            <p>No money was harmed. It just moved around.</p>
          </dl>
        </div>
      )}
      {january && (
        <div className="wr-head is-centred">
          <Shout at={roll + 0.8}>January. Everybody’s on zero.</Shout>
          <Rise at={roll + 2} className="wr-say">{`${firstName(last.name)}, you’re tied for first`}</Rise>
        </div>
      )}
    </div>
  );
};

const FAN_MAX = 10;

const Deck = () => {
  const { data, still } = useShow();
  const ref = useRef<HTMLDivElement>(null);
  const cast = data.players.slice(0, FAN_MAX);
  // Past six a single fan shrinks the cards past reading, so deal two rows.
  const perRow = cast.length > 6 ? Math.ceil(cast.length / 2) : cast.length;
  const place = (i: number) => {
    const row = Math.floor(i / perRow);
    const inRow = Math.min(perRow, cast.length - row * perRow);
    return { row, col: (i % perRow) - (inRow - 1) / 2 };
  };

  useGSAP(
    () => {
      if (still) return;
      gsap.from('.wr-fan-seat', {
        y: '110vh',
        rotate: 40,
        duration: 1,
        delay: 0.7,
        stagger: 0.14,
        ease: 'expo.out',
      });
      gsap.from('.wr-card-inner', {
        rotateY: 180,
        duration: 0.9,
        delay: 1.5 + cast.length * 0.14,
        stagger: 0.2,
        ease: 'power3.inOut',
      });
    },
    { scope: ref }
  );

  return (
    <>
      <div className="wr-head is-centred">
        <Shout at={0.2}>Everyone gets a card</Shout>
      </div>
      <div ref={ref} className={cn('wr-fan', perRow < cast.length && 'is-double')} style={{ ['--n' as string]: perRow, ['--rows' as string]: Math.ceil(cast.length / 2) }}>
        {cast.map((p, i) => {
          const { row, col } = place(i);
          const spread = perRow < cast.length ? 1.2 : Math.min(5, 22 / perRow);
          return (
            <div
              key={p.playerId}
              className="wr-fan-seat"
              style={{ ['--i' as string]: col, ['--row' as string]: row }}
            >
              <div
                className="wr-fan-tilt"
                style={{
                  transform: `translateY(${col * col * spread * 0.44}%) rotate(${col * spread}deg)`,
                }}
              >
                <PersonaCard player={p} />
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
};

export const CopyLink = ({ className }: { className?: string }) => (
  <button
    type="button"
    className={className}
    onClick={async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        toast.success('Link copied');
      } catch {
        toast.error('Could not copy the link');
      }
    }}
  >
    Copy link
  </button>
);

/** Everyone's door into their own show. */
export const Roster = ({ except }: { except?: string }) => {
  const { data, color, hrefFor } = useShow();
  return (
    <div className="wr-roster">
      {data.players
        .filter((p) => p.playerId !== except)
        .map((p) => (
          <Link key={p.playerId} to={hrefFor(p.playerId)} style={{ ['--c' as string]: color(p.playerId) }}>
            <span className="wr-chip" aria-hidden>
              {p.name.charAt(0).toUpperCase()}
            </span>
            {p.name}
          </Link>
        ))}
    </div>
  );
};

const Finale = ({ slide }: SlideProps) => {
  const { data, player, replay } = useShow();
  const scan = slide.cues[0].scene?.formation.kind === 'qr';
  return (
    <div className={cn('wr-finale', scan && 'is-scan')}>
      <div>
        <Shout at={0.4}>Your seat’s warm</Shout>
        <Rise at={1} className="wr-say">
          {scan ? 'Everyone has their own show. Scan it, or pick a name.' : 'Everyone has their own show. Pick a name.'}
        </Rise>
        <Rise at={1.4}><Roster /></Rise>
        <Rise at={1.8} className="wr-actions">
          <ShareCardButton
            label="Share image"
            className="wr-button"
            filename={`poker-wrapped-${data.period.label}.png`}
            buildScene={() =>
              buildSeasonCardScene({
                period: data.period.label,
                currency: getCurrencySymbol(data.group.currency),
                totalSessions: data.totals.nights,
                totalPot: data.totals.pot,
                champion: data.championId
                  ? { playerName: player(data.championId).name, value: player(data.championId).profit }
                  : null,
                bestSingleNight: data.bestNight
                  ? { playerName: player(data.bestNight.playerId).name, value: data.bestNight.value }
                  : null,
                mostRebuys: data.rebuyKing
                  ? { playerName: player(data.rebuyKing.playerId).name, value: data.rebuyKing.value }
                  : null,
              })
            }
          />
          <CopyLink className="wr-button" />
          <button type="button" className="wr-button" onClick={replay}>Play again</button>
        </Rise>
      </div>
    </div>
  );
};

export const GROUP_VIEWS: Record<GroupSlideId, ComponentType<SlideProps>> = {
  intro: Intro,
  nights: Nights,
  year: Year,
  pot: Pot,
  rebuys: Rebuys,
  best: Best,
  point: Point,
  worst: Worst,
  hero: Hero,
  streaks: Streaks,
  rivalry: Rivalry,
  belt: Belt,
  champion: Champion,
  flashback: Flashback,
  shot: Shot,
  take: Take,
  deck: Deck,
  credits: Credits,
  finale: Finale,
};
