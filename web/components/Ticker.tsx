import type { RunEvent } from '@/lib/runs.ts';
import { TEAM } from '@/lib/team.ts';
import { clockSeconds } from './time';

// What the agents are doing, newest first.
export default function Ticker({ events }: { events: RunEvent[] }) {
  const list = [...events].reverse();
  return (
    <section className="ticker" aria-labelledby="ticker-h">
      <div className="ticker-head">
        <span id="ticker-h">Activity</span>
        <span className="num">{events.length ? `${events.length} latest` : ''}</span>
      </div>
      {list.length ? (
        <ol aria-live="polite" aria-relevant="additions">
          {list.map((e, i) => (
            <li key={`${e.t}-${i}`} data-kind={e.kind}>
              <span className="when num">{clockSeconds(e.t)}</span>
              <span className="who">{e.agent === 'app' ? 'Relay' : TEAM[e.agent].title}</span>
              <span className="what">{e.text}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="empty">Nothing yet. The Manager starts by reading your request.</p>
      )}
    </section>
  );
}
