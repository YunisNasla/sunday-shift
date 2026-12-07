'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { RunState } from '@/lib/runs.ts';
import { MAX_ROUNDS, TEAM } from '@/lib/team.ts';
import type { RunView } from '@/lib/view.ts';
import Board from './Board';
import { Prep, Readouts, Recipes, Shopping, Week } from './PlanView';
import Ticker from './Ticker';
import { duration } from './time';
import TopBar from './TopBar';

const ACTIVE = ['intake', 'running'];
const POLL_MS = 2000;

function useRun(id: string) {
  const [view, setView] = useState<RunView | null>(null);
  const [missing, setMissing] = useState(false);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const res = await fetch(`/api/runs/${encodeURIComponent(id)}`, { cache: 'no-store' });
        if (res.status === 404) return setMissing(true);
        if (!res.ok) throw new Error(String(res.status));
        const next: RunView = await res.json();
        if (stop) return;
        setView(next);
        setOffline(false);
        if (!ACTIVE.includes(next.run.status)) return; // finished: stop polling
      } catch {
        if (!stop) setOffline(true);
      }
      if (!stop) timer = setTimeout(poll, POLL_MS);
    };
    poll();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [id]);
  return { view, missing, offline };
}

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

function CancelButton({ id }: { id: string }) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const disarm = useRef<ReturnType<typeof setTimeout>>(undefined);
  const click = async () => {
    if (!armed) {
      setArmed(true);
      disarm.current = setTimeout(() => setArmed(false), 4000);
      return;
    }
    clearTimeout(disarm.current);
    setBusy(true);
    await fetch(`/api/runs/${encodeURIComponent(id)}/cancel`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).catch(() => {});
  };
  return (
    <button className="btn btn-sm btn-danger" onClick={click} disabled={busy}>
      {busy ? 'Cancelling…' : armed ? 'Confirm cancel' : 'Cancel run'}
    </button>
  );
}

function Verdict({ run, now }: { run: RunState; now: number }) {
  const NewRequest = <Link className="btn btn-sm btn-ghost" href="/">New request</Link>;
  switch (run.status) {
    case 'intake':
    case 'running': {
      const who = run.current ? TEAM[run.current].title : 'The relay';
      return (
        <div className="verdict" data-tone="plain" role="status">
          <strong>{run.status === 'intake' ? 'Reading your request' : `Round ${run.round} of ${MAX_ROUNDS}`}</strong>
          <span>{who} is working. Running for <span className="num">{duration(now - run.createdAt)}</span>. A full run takes 15 to 45 minutes.</span>
          <span className="actions"><CancelButton id={run.id} /></span>
        </div>
      );
    }
    case 'passed':
      return (
        <div className="verdict" data-tone="ok" role="status">
          <strong>Passed QA in round {run.round}</strong>
          <span>All six rules pass. The plan is below.</span>
          <span className="actions"><a className="btn btn-sm" href="#week">See the plan</a>{NewRequest}</span>
        </div>
      );
    case 'failed_qa':
      return (
        <div className="verdict" data-tone="bad" role="status">
          <strong>Still failing after {MAX_ROUNDS} rounds</strong>
          <span>This is the last version. Check these numbers before you shop:</span>
          <span className="actions">{NewRequest}</span>
          <ul>{run.failingRules?.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      );
    case 'rejected':
      return (
        <div className="verdict" data-tone="bad" role="status">
          <strong>Request turned down</strong>
          <span>{run.rejectedReason}</span>
          <span className="actions"><Link className="btn btn-sm" href="/">Write a new request</Link></span>
        </div>
      );
    case 'error':
      return (
        <div className="verdict" data-tone="bad" role="alert">
          <strong>Run stopped</strong>
          <span>{run.error}</span>
          <span className="actions">{NewRequest}</span>
        </div>
      );
    case 'cancelled':
      return (
        <div className="verdict" data-tone="plain" role="status">
          <strong>Run cancelled</strong>
          <span>Anything the team finished is still below.</span>
          <span className="actions">{NewRequest}</span>
        </div>
      );
    case 'interrupted':
      return (
        <div className="verdict" data-tone="plain" role="status">
          <strong>Run interrupted</strong>
          <span>The app restarted while this run was going, so it stopped. Start it again from a new request.</span>
          <span className="actions">{NewRequest}</span>
        </div>
      );
  }
}

// Local time, so the title matches the board's TIME column.
const shiftName = (t?: number) =>
  t ? `Shift ${new Date(t).toLocaleString('en-US', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).replace(',', '')}` : 'Shift';

export default function RunScreen() {
  const { id } = useParams<{ id: string }>();
  const { view, missing, offline } = useRun(id);
  const active = !!view && ACTIVE.includes(view.run.status);
  const now = useNow(active);
  const loaded = !!view;

  // The plan renders after the first fetch, so a #shop link has nothing to land on at page load.
  useEffect(() => {
    if (loaded && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [loaded]);

  if (missing) {
    return (
      <>
        <TopBar />
        <main className="wrap">
          <div className="run-title"><h1>No such run</h1></div>
          <p className="per">There&apos;s no run with this link. It may have been deleted from the runs folder.</p>
          <Link className="btn" href="/">New request</Link>
        </main>
      </>
    );
  }

  const run = view?.run ?? null;
  const showPlan = run && !['rejected'].includes(run.status);
  return (
    <>
      <TopBar
        nav={showPlan ? [
          { href: '#board', label: 'Board' },
          { href: '#week', label: 'Week' },
          { href: '#prep', label: 'Prep' },
          { href: '#recipes', label: 'Recipes' },
          { href: '#shop', label: 'Shopping' },
        ] : undefined}
      />
      <main className="wrap">
        <div className="run-title" id="board">
          <h1>{shiftName(run?.createdAt)}</h1>
          {view?.targets && (
            <span className="meta num">
              <span>{view.targets.days} days</span>
              <span>{view.targets.mealSlots.join(' + ')}</span>
              {view.targets.diet ? <span>{view.targets.diet}</span> : null}
            </span>
          )}
        </div>

        <Board
          run={run}
          now={now}
          top={
            <div className="run-request">
              <span className="label">Request</span>
              <p>{run?.prompt ?? 'Loading the run…'}</p>
            </div>
          }
        />
        {run && <Verdict run={run} now={now} />}
        {offline && <p className="note" role="status">Lost contact with the app. Trying again every few seconds.</p>}
        <Ticker events={view?.events ?? []} />

        {showPlan && view && (
          <>
            <Readouts plan={view.plan} schedule={view.schedule} grocery={view.grocery} targets={view.targets} />
            <Week plan={view.plan} />
            <Prep schedule={view.schedule} />
            <Recipes recipes={view.recipes} />
            <Shopping grocery={view.grocery} runId={id} />
          </>
        )}
      </main>
      <footer className="foot">
        <div className="wrap">Calories, protein and prices are AI estimates, not lab values or live store prices.</div>
      </footer>
    </>
  );
}
