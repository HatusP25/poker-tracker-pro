import { useRef, type ComponentType } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { formatMoney } from '@/lib/viz';
import { formatPoints } from '@/lib/seasonPoints';
import { dayOf, firstName, personaCopy, plural, standing } from '@/lib/wrapped/copy';
import { missedWinners } from '@/lib/wrapped/facts';
import type { PersonalSlideId } from '@/lib/wrapped/slides';
import { buildPersonalCardScene } from '@/lib/shareCard';
import { getCurrencySymbol } from '@/lib/nightMessage';
import ShareCardButton from '@/components/share/ShareCardButton';
import { useShow, type SlideProps } from '../context';
import { Count, Rise, Shout } from '../motion';
import PersonaCard from '../PersonaCard';
import RaceLines from '../RaceLines';
import { CopyLink, Roster } from './group';
import Roast from './Roast';

/** The shorter show: one player, spoken to directly. */

const Intro = () => {
  const { data } = useShow();
  return (
    <div className="wr-foot is-centred">
      <Shout as="h1" at={1}>{data.period.kind === 'year' ? `This is your ${data.period.label}` : 'This is your season'}</Shout>
      <Rise at={1.7} className="wr-say">{data.group.name}</Rise>
    </div>
  );
};

const Nights = () => {
  const { data, me, color, player } = useShow();
  const total = data.totals.nights;
  const { top } = missedWinners(data, me!.playerId);
  const missed = total - me!.nights;
  const even = me!.nights - me!.wins - me!.losses;
  const key: [string, string][] = [
    [color(me!.playerId), `${me!.wins} won`],
    ['#8A94A8', `${me!.losses} lost`],
    ...(even > 0 ? [['#FFF1D0', `${even} even`] as [string, string]] : []),
    ...(total > me!.nights ? [['#0B2E36', `${total - me!.nights} missed`] as [string, string]] : []),
  ];
  return (
    <div className="wr-foot">
      <Shout at={0.7}>
        {me!.nights === total
          ? 'You never missed a night'
          : `You showed up for ${me!.nights} of ${plural(total, 'night')}`}
      </Shout>
      {me!.nights === total && total >= 4 && (
        <Rise at={3.6} className="wr-say">Are you okay?</Rise>
      )}
      {top && (
        <Rise at={3.6} className="wr-say">
          {missed === 1
            ? `The night you skipped, ${firstName(player(top.playerId).name)} won. Just saying.`
            : `While you were out, ${firstName(player(top.playerId).name)} won ${top.nights} of them and would like you to keep it up`}
        </Rise>
      )}
      <Rise at={1.6} className="wr-key">
        {key.map(([c, label]) => (
          <span key={label}>
            <i style={{ background: c }} aria-hidden />
            {label}
          </span>
        ))}
      </Rise>
    </div>
  );
};

const Year = () => {
  const { data, me, money } = useShow();
  return (
    <>
      <div className="wr-head">
        <Shout at={0.3}>
          {me!.profit > 0 ? 'You came out ahead' : me!.profit < 0 ? 'You paid for everyone’s fun' : 'You broke exactly even'}
        </Shout>
        <Rise at={0.9} className="wr-say">
          <Count at={1} seconds={7} value={me!.profit} format={(v) => money(v, true)} className="wr-strong" />
          {data.scoring === 'POINTS'
            ? `, but it’s the ${formatPoints(me!.points ?? 0)} that count: ${standing(me!.rank, data.players)}`
            : `, good for ${standing(me!.rank, data.players)}`}
        </Rise>
        {me!.profit < 0 && me!.nights >= 3 && (
          <Rise at={5} className="wr-say">
            {`That’s ${formatMoney(-me!.profit / me!.nights, { currency: data.group.currency, decimals: 2 })} a night. Cheaper than therapy, and the company’s better.`}
          </Rise>
        )}
      </div>
      <RaceLines race={data.race} focus={me!.playerId} seconds={7} />
    </>
  );
};

const Extremes = () => {
  const { me, money } = useShow();
  const { bestNight, worstNight } = me!;
  return (
    <div className="wr-foot is-centred wr-pair">
      {bestNight && (
        <div>
          <Shout at={0.3}>Your best night</Shout>
          <Rise at={0.8} className="wr-figure">
            <Count at={0.8} value={bestNight.value} format={(v) => money(v, true)} />
          </Rise>
          <Rise at={1.5} className="wr-say">{dayOf(bestNight.date)}</Rise>
        </div>
      )}
      {worstNight && (
        <div>
          <Shout at={bestNight ? 2.6 : 0.3}>{bestNight ? 'And the other one' : 'Your longest night'}</Shout>
          <Rise at={bestNight ? 3.1 : 0.8} className="wr-figure is-dim">
            <Count at={bestNight ? 3.1 : 0.8} value={worstNight.value} format={(v) => money(v, true)} />
          </Rise>
          <Rise at={bestNight ? 3.8 : 1.5} className="wr-say">{dayOf(worstNight.date)}</Rise>
        </div>
      )}
    </div>
  );
};

const Rivals = () => {
  const { me, player } = useShow();
  const { nemesis, favourite } = me!;
  const name = (id: string) => firstName(player(id).name);
  return (
    <div className="wr-head">
      {nemesis ? (
        <>
          <Shout at={0.4}>{`${name(nemesis.opponentId)} has your number`}</Shout>
          <Rise at={1.1} className="wr-say">
            {`Finished ahead of you on ${nemesis.behind} of your ${plural(nemesis.shared, 'night')} together`}
          </Rise>
        </>
      ) : (
        <Shout at={0.4}>{`You have ${name(favourite!.opponentId)} figured out`}</Shout>
      )}
      {favourite && (
        <Rise at={nemesis ? 4 : 1.1} className="wr-say">
          {nemesis
            ? `You take it out on ${name(favourite.opponentId)}: ahead on ${favourite.ahead} of ${plural(favourite.shared, 'night')}`
            : `You finished ahead on ${favourite.ahead} of ${plural(favourite.shared, 'night')} together`}
        </Rise>
      )}
    </div>
  );
};

const Card = () => {
  const { data, me, money, hrefFor, player, replay, still } = useShow();
  const ref = useRef<HTMLDivElement>(null);
  const persona = personaCopy(me!.persona, money);

  useGSAP(
    () => {
      if (still) return;
      gsap.from('.wr-solo', { y: '90vh', rotate: -24, duration: 1.1, delay: 0.3, ease: 'expo.out' });
      gsap.from('.wr-card-inner', { rotateY: 540, duration: 1.7, delay: 1, ease: 'power3.inOut' });
    },
    { scope: ref }
  );

  return (
    <div ref={ref} className="wr-finale is-card">
      <div className="wr-solo">
        <PersonaCard player={me!} />
      </div>
      <div>
        <Shout at={2.4}>{`You’re ${persona.title}`}</Shout>
        <Rise at={2.9} className="wr-say">{persona.line}</Rise>
        <Rise at={3.3} className="wr-actions">
          <ShareCardButton
            label="Share image"
            className="wr-button is-primary"
            filename={`poker-wrapped-${firstName(me!.name).toLowerCase()}-${data.period.label}.png`}
            buildScene={() =>
              buildPersonalCardScene({
                name: me!.name,
                period: data.period.label,
                groupName: data.group.name,
                currency: getCurrencySymbol(data.group.currency),
                persona: persona.title,
                rank: standing(me!.rank, data.players),
                points: me!.points,
                nights: `${me!.nights} of ${data.totals.nights}`,
                profit: me!.profit,
                bestNight: me!.bestNight?.value ?? null,
                nemesis: me!.nemesis ? player(me!.nemesis.opponentId).name : null,
              })
            }
          />
          <CopyLink className="wr-button" />
          <button type="button" className="wr-button" onClick={replay}>Play again</button>
          <Link className="wr-button" to={hrefFor()}>Group show</Link>
        </Rise>
        <Rise at={3.7}><Roster except={me!.playerId} /></Rise>
      </div>
    </div>
  );
};

export const PERSONAL_VIEWS: Record<PersonalSlideId, ComponentType<SlideProps>> = {
  'you-intro': Intro,
  'you-nights': Nights,
  'you-money': Year,
  'you-extremes': Extremes,
  'you-rivals': Rivals,
  'you-roast': Roast,
  'you-card': Card,
};
