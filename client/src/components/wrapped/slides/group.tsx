import type { ComponentType } from 'react';
import { Link } from 'react-router-dom';
import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { dayOf, firstName, monthName, plural } from '@/lib/wrapped/copy';
import { raceCut, revealTime, type GroupSlideId } from '@/lib/wrapped/slides';
import { buildSeasonCardScene } from '@/lib/shareCard';
import { getCurrencySymbol } from '@/lib/nightMessage';
import ShareCardButton from '@/components/share/ShareCardButton';
import { useShow, type SlideProps } from '../context';
import { Count, Rise, Shout } from '../motion';
import PersonaCard from '../PersonaCard';
import RaceLines from '../RaceLines';

const useName = () => {
  const { player } = useShow();
  return (id: string) => firstName(player(id).name);
};

const Intro = () => {
  const { data, start } = useShow();
  return (
    <div className="wr-foot is-centred">
      <Shout as="h1" at={4.3}>{`${data.group.name}, wrapped`}</Shout>
      <Rise at={4.9} className="wr-actions">
        <button type="button" className="wr-button is-primary" onClick={start}>
          Deal me in
        </button>
      </Rise>
      <Rise at={5.3} className="wr-hint">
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
  const most = Math.max(...data.months.map((m) => m.nights));
  const busiest = data.months.filter((m) => m.nights === most);
  const twoBeats = data.months.length > 1;
  const until = twoBeats ? 4 : undefined;
  return (
    <>
      <div className="wr-foot">
        <Shout at={0.7} until={until}>
          {nights === 1 ? 'night around the table' : 'nights around the table'}
        </Shout>
        <Rise at={1.4} until={until} className="wr-say">
          {`${players} of you filled ${plural(seats, 'seat')}`}
        </Rise>
      </div>
      {twoBeats && (
        <div className="wr-head">
          <Shout at={4.6}>
            {busiest.length === 1
              ? `${monthName(busiest[0].month, 'MMMM')} was the big one`
              : busiest.length === 2
                ? `${monthName(busiest[0].month, 'MMMM')} and ${monthName(busiest[1].month, 'MMMM')} were the big ones`
                : 'You kept a steady pace'}
          </Shout>
          <Rise at={5.2} className="wr-say">
            {busiest.length > 2
              ? `Never more than ${plural(most, 'night')} in a month`
              : `${plural(most, 'night')}${busiest.length === 1 ? '' : ' each'}`}
          </Rise>
        </div>
      )}
    </>
  );
};

const Pot = () => {
  const { data, money } = useShow();
  const { biggestPot } = data;
  return (
    <>
      <div className="wr-foot">
        <Shout at={0.7} until={4.2}>went into the middle</Shout>
        <Rise at={1.4} until={4.2} className="wr-say">
          {`About ${money(data.totals.pot / data.totals.nights)} a night`}
        </Rise>
      </div>
      {biggestPot && (
        <div className="wr-head">
          <Shout at={5}>{`The biggest pot was ${money(biggestPot.value)}`}</Shout>
          <Rise at={5.6} className="wr-say">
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

const Race = () => {
  const { data } = useShow();
  const { race } = data;
  const cut = raceCut(race.dates.length);
  const left = race.dates.length - cut;
  const shown = {
    ...race,
    dates: race.dates.slice(0, cut),
    series: race.series.map((s) => ({ ...s, totals: s.totals.slice(0, cut) })),
  };
  return (
    <>
      <div className="wr-head">
        <Shout at={0.2} until={10}>The race for first</Shout>
      </div>
      <div className="wr-head">
        <Shout at={10.5}>{left === 1 ? 'Then came the last night' : `Then came the last ${left} nights`}</Shout>
      </div>
      <RaceLines race={shown} />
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

const Worst = () => {
  const { data, money } = useShow();
  const name = useName();
  const fact = data.worstNight!;
  return (
    <>
      <div className="wr-head">
        <Shout at={0.4} until={3.1}>{`${name(fact.playerId)} sat down feeling lucky`}</Shout>
      </div>
      <div className="wr-centre">
        <Rise at={3.5} className="wr-figure">
          <Count at={3.5} value={fact.value} format={(v) => money(v, true)} />
        </Rise>
      </div>
      <div className="wr-head">
        <Rise at={4.6} className="wr-say">
          {`${dayOf(fact.date)}. We agreed never to bring it up.`}
        </Rise>
      </div>
    </>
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

const Champion = ({ slide }: SlideProps) => {
  const { data, money, player } = useShow();
  const at = revealTime(slide);
  const champion = player(data.championId!);
  return (
    <>
      <div className="wr-head is-centred">
        <Shout at={0.2} until={at - 0.3}>{`And ${data.period.label} goes to`}</Shout>
      </div>
      <div className="wr-foot is-centred">
        <Shout at={at + 1.4}>Your champion</Shout>
        <Rise at={at + 2} className="wr-say">
          {`${money(champion.profit, true)} over ${plural(champion.nights, 'night')}`}
        </Rise>
      </div>
    </>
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

const Finale = () => {
  const { data, money, color, player, replay } = useShow();
  const standings = data.players.slice(0, 8);
  return (
    <div className="wr-finale">
      <div>
        <Shout at={0.2}>{`That was ${data.period.label}`}</Shout>
        <Rise at={0.7}>
          <ol className="wr-standings">
            {standings.map((p) => (
              <li key={p.playerId}>
                <span className="wr-standings-rank">{p.rank}</span>
                <span className="wr-standings-dot" style={{ background: color(p.playerId) }} aria-hidden />
                <span className="wr-standings-name">{p.name}</span>
                <span>{money(p.profit, true)}</span>
              </li>
            ))}
          </ol>
        </Rise>
      </div>
      <div>
        <Shout at={1}>Now play yours</Shout>
        <Rise at={1.4} className="wr-say">Everyone has their own. Pick a name.</Rise>
        <Rise at={1.6}><Roster /></Rise>
        <Rise at={2} className="wr-actions">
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
  pot: Pot,
  rebuys: Rebuys,
  race: Race,
  best: Best,
  worst: Worst,
  streaks: Streaks,
  rivalry: Rivalry,
  belt: Belt,
  champion: Champion,
  deck: Deck,
  finale: Finale,
};
