import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { isAxiosError } from 'axios';
import '@fontsource-variable/anybody/wdth.css';
import '@/components/wrapped/wrapped.css';
import WrappedLocked from '@/components/wrapped/WrappedLocked';
import WrappedShow from '@/components/wrapped/WrappedShow';
import { GROUP_VIEWS } from '@/components/wrapped/slides/group';
import { PERSONAL_VIEWS } from '@/components/wrapped/slides/personal';
import { useGroupContext } from '@/context/GroupContext';
import { useWrappedGate } from '@/hooks/useGroups';
import { useWrapped } from '@/hooks/useInsights';
import { usePlayersByGroup } from '@/hooks/usePlayers';
import { canUseWebGL } from '@/components/wrapped/stage/ChipStage';
import { groupSlides, personalSlides, playerOf } from '@/lib/wrapped/slides';
import { formatMoney, playerColor, setRosterColors } from '@/lib/viz';

/** A laptop, in short: room to look at, and a pointer to throw with. */
const isBig = () =>
  window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
  Math.min(window.innerWidth, window.innerHeight) >= 600 &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
  canUseWebGL();

/**
 * /wrapped/:groupId            the group's show
 * /wrapped/:groupId/:playerId  one player's own, shorter show
 *
 * Outside AppLayout, so a link dropped in the group chat plays straight away
 * for somebody who has never opened the app and has no group selected.
 */
const Wrapped = () => {
  const { groupId = '', playerId } = useParams<{ groupId: string; playerId: string }>();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const { setSelectedGroup } = useGroupContext();

  const year = search.get('year') ?? undefined;
  const seasonId = search.get('season') ?? undefined;

  const gate = useWrappedGate(groupId, search.has('preview'));
  const { group, open, locked } = gate;
  const wrapped = useWrapped(open ? groupId : '', { year, seasonId });
  const { data } = wrapped;
  const isError = gate.isError || wrapped.isError;
  // Colours come from the whole roster, as everywhere else in the app (D-009).
  const { data: roster } = usePlayersByGroup(groupId);
  const [coloured, setColoured] = useState(false);
  useEffect(() => {
    if (!roster) return;
    setRosterColors(roster.map((p) => p.id));
    setColoured(true);
  }, [roster]);

  useEffect(() => {
    if (!data) return;
    const before = document.title;
    document.title = `${data.group.name}: Poker Wrapped ${data.period.label}`;
    return () => {
      document.title = before;
    };
  }, [data]);

  const exit = useCallback(() => {
    if (group) setSelectedGroup(group);
    navigate(group ? '/insights' : '/groups');
  }, [group, navigate, setSelectedGroup]);

  const show = useMemo(() => {
    if (!open || !data || !coloured || data.totals.nights === 0 || data.players.length === 0) return null;
    const me = playerId ? (data.players.find((p) => p.playerId === playerId) ?? null) : null;
    if (playerId && !me) return null;

    const money = (v: number, signed = false) =>
      formatMoney(v, { currency: data.group.currency, signed });
    const query = search.toString();
    // The shorter the link, the fewer chips it takes to spell.
    const latest = data.periods.find((p) => p.kind === 'year')?.id;
    const current = data.period.kind === 'year' && data.period.id === latest;
    const seatsUrl = `${window.location.origin}/w/${groupId}${current || !query ? '' : `?${query}`}`;
    const ctx = {
      data,
      color: playerColor,
      money,
      seatsUrl,
      big: isBig(),
      thisYear: new Date().getFullYear(),
    };
    return {
      slides: me ? personalSlides(ctx, me.playerId) : groupSlides(ctx),
      views: me ? PERSONAL_VIEWS : GROUP_VIEWS,
      label: me ? `${me.name}’s Poker Wrapped` : `${data.group.name} Poker Wrapped`,
      value: {
        data,
        me,
        money,
        color: playerColor,
        player: (id: string) => playerOf(data, id),
        seatsUrl,
        hrefFor: (id?: string) =>
          `/wrapped/${groupId}${id ? `/${id}` : ''}${query ? `?${query}` : ''}`,
      },
    };
  }, [open, data, coloured, playerId, groupId, search]);

  if (show) {
    return <WrappedShow key={playerId ?? 'group'} {...show} onExit={exit} />;
  }

  if (locked) return <WrappedLocked onExit={exit} />;

  // The server says why, for a season that isn't over yet.
  const refusal = isAxiosError(wrapped.error) ? wrapped.error.response?.data?.message : null;
  const finished = isError || (data && coloured);
  return (
    <div className="wr-root wr-notice">
      {!finished ? (
        <p className="wr-say" role="status">Shuffling…</p>
      ) : (
        <>
          <h1 className="wr-shout">
            {isError
              ? 'This Wrapped won’t load'
              : playerId && data!.totals.nights > 0
                ? `No nights for this player in ${data!.period.label}`
                : `Nobody played in ${data!.period.label}`}
          </h1>
          {refusal && <p className="wr-say">{refusal}</p>}
          <div className="wr-actions">
            {!isError && playerId && data!.totals.nights > 0 && (
              <Link className="wr-button is-primary" to={`/wrapped/${groupId}?${search}`}>
                Play the group show
              </Link>
            )}
            <button type="button" className="wr-button" onClick={exit}>
              Back to the app
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export default Wrapped;
