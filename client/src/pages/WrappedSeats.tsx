import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import '@fontsource-variable/anybody/wdth.css';
import '@/components/wrapped/wrapped.css';
import WrappedLocked from '@/components/wrapped/WrappedLocked';
import { useWrappedGate } from '@/hooks/useGroups';
import { useWrapped } from '@/hooks/useInsights';
import { usePlayersByGroup } from '@/hooks/usePlayers';
import { playerColor, setRosterColors } from '@/lib/viz';

/**
 * /w/:groupId, where the chips' QR code lands. The group has just watched its
 * show on one screen, so all a phone needs to ask is whose phone it is.
 */
const WrappedSeats = () => {
  const { groupId = '' } = useParams<{ groupId: string }>();
  const [search] = useSearchParams();
  const gate = useWrappedGate(groupId, search.has('preview'));
  const wrapped = useWrapped(gate.open ? groupId : '', {
    year: search.get('year') ?? undefined,
    seasonId: search.get('season') ?? undefined,
  });
  const { data } = wrapped;
  const isError = gate.isError || wrapped.isError;
  const { data: roster } = usePlayersByGroup(groupId);
  const [coloured, setColoured] = useState(false);
  useEffect(() => {
    if (!roster) return;
    setRosterColors(roster.map((p) => p.id));
    setColoured(true);
  }, [roster]);

  if (gate.locked) return <WrappedLocked />;

  const query = search.toString();
  const to = (playerId = '') =>
    `/wrapped/${groupId}${playerId && `/${playerId}`}${query && `?${query}`}`;

  return (
    <div className="wr-root wr-notice wr-seats">
      {isError || data?.players.length === 0 ? (
        <h1 className="wr-shout">There’s no Wrapped here yet</h1>
      ) : !data || !coloured ? (
        <p className="wr-say" role="status">Shuffling…</p>
      ) : (
        <>
          <h1 className="wr-shout">Which one are you?</h1>
          <p className="wr-say">{`${data.group.name}, ${data.period.label}`}</p>
          <div className="wr-roster">
            {data.players.map((p) => (
              <Link key={p.playerId} to={to(p.playerId)} style={{ ['--c' as string]: playerColor(p.playerId) }}>
                <span className="wr-chip" aria-hidden>{p.name.charAt(0).toUpperCase()}</span>
                {p.name}
              </Link>
            ))}
          </div>
          <Link className="wr-button" to={to()}>Watch the group’s show</Link>
        </>
      )}
    </div>
  );
};

export default WrappedSeats;
