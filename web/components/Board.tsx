'use client';
import type { ReactNode } from 'react';
import type { RunState } from '@/lib/runs.ts';
import { AGENTS, TEAM, type AgentName } from '@/lib/team.ts';
import Flap from './Flap';
import { clockTime, duration } from './time';

const STATUS: Record<string, { text: string; tone: 'live' | 'ok' | 'bad' | 'dim' }> = {
  waiting: { text: 'WAITING', tone: 'dim' },
  working: { text: 'WORKING', tone: 'live' },
  done: { text: 'DONE', tone: 'ok' },
  'needs-revision': { text: 'SENT BACK', tone: 'bad' },
  failed: { text: 'STOPPED', tone: 'bad' },
};

function statusFor(agent: AgentName, run: RunState | null) {
  if (!run) return STATUS.waiting;
  if (agent === 'manager' && run.status === 'rejected') return { text: 'DECLINED', tone: 'bad' as const };
  return STATUS[run.agents[agent].status] ?? STATUS.waiting;
}

// The departures board: one row per agent, in relay order.
export default function Board({ run, now, top }: { run: RunState | null; now: number; top?: ReactNode }) {
  return (
    <div className="board">
      {top}
      <div role="table" aria-label="Agent relay">
      <div className="board-head" role="row">
        <span role="columnheader">Time</span>
        <span role="columnheader">Agent</span>
        <span role="columnheader">Job</span>
        <span role="columnheader">Model</span>
        <span role="columnheader">Rnd</span>
        <span role="columnheader">Elapsed</span>
        <span role="columnheader" style={{ justifySelf: 'end' }}>Status</span>
      </div>
      {AGENTS.map((agent) => {
        const a = run?.agents[agent];
        const st = statusFor(agent, run);
        const state = a?.status ?? 'waiting';
        const elapsed = a?.startedAt ? duration((state === 'working' ? now : a.endedAt ?? now) - a.startedAt) : '';
        const round = agent === 'manager' || state === 'waiting' || !run ? '' : String(run.round);
        return (
          <div className="board-row" role="row" data-state={state} key={agent}>
            <span className="time num" role="cell">{clockTime(a?.startedAt)}</span>
            <span className="agent" role="cell">{TEAM[agent].title}</span>
            <span className="job" role="cell">{TEAM[agent].job}</span>
            <span className="model" role="cell">{TEAM[agent].modelLabel}</span>
            <span className="round num" role="cell">{round}</span>
            <span className="elapsed num" role="cell">{elapsed}</span>
            <span className="status" role="cell"><Flap text={st.text} width={9} tone={st.tone} /></span>
            <span className="meta-line num" aria-hidden="true">
              <span>{TEAM[agent].modelLabel}</span>
              {elapsed && <span>{elapsed}</span>}
              {round && <span>Round {round}</span>}
            </span>
          </div>
        );
      })}
      </div>
    </div>
  );
}
