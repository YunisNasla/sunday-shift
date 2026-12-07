// The relay. Does the Manager's steps 3-6 (agents/manager.md) in code; the Manager agent only does intake.
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { cliRunner, type Runner } from './agents.ts';
import { fakeRunner } from './fake.ts';
import { parseReview, routeFailures, taskStatus, updateTask } from './review.ts';
import { ACTIVE, addEvent, createRun, loadState, newId, runDir, saveState, type RunEvent, type RunState } from './runs.ts';
import { CHAIN, DELIVERS, MAX_ROUNDS, TEAM, type AgentName, type Worker } from './team.ts';

// Survives Next's hot reload, so a running pipeline keeps its handle.
const g = globalThis as unknown as { __mealprepActive?: Map<string, AbortController> };
const active = (g.__mealprepActive ??= new Map());

export class BusyError extends Error {
  runId: string;
  constructor(runId: string) {
    super('A run is already in progress.');
    this.runId = runId;
  }
}

export const activeRunId = () => [...active.keys()][0] ?? null;
export const defaultRunner = (): Runner => (process.env.MEALPREP_FAKE_AGENTS === '1' ? fakeRunner() : cliRunner);

const INTAKE_PROMPT =
  'Read agents/manager.md, checklist.md and request.md. You are running headless in the Meal Prep Co app, ' +
  'with no Herdr and no other agents to message. Do only the job in the "App mode: intake" section of agents/manager.md, then stop.';

const workerPrompt = (w: Worker, round: number) =>
  `Read agents/${w}.md and checklist.md. They define your role for this session. ` +
  'You are running headless in the Meal Prep Co app: skip every herdr command, and ending your turn is your report. ' +
  `Task ready: tasks/${w}.md (round ${round}). Do the whole task now, following your Steps.`;

const TARGET_FIELDS = ['budget', 'kcalMin', 'kcalMax', 'proteinMin', 'prepMinutes', 'days', 'mealSlots', 'maxRepeats'];

// Starts a run in the background and returns right away. One run at a time.
export async function startRun(prompt: string, runner: Runner = defaultRunner()) {
  const busy = activeRunId();
  if (busy) throw new BusyError(busy);
  const id = newId();
  const ac = new AbortController();
  active.set(id, ac); // reserve before any await, so two quick submits can't both start
  let state: RunState;
  try {
    state = await createRun(id, prompt);
  } catch (err) {
    active.delete(id);
    throw err;
  }
  const done = runPipeline(state, runner, ac.signal).finally(() => active.delete(id));
  return { state, done };
}

export function cancelRun(id: string) {
  const ac = active.get(id);
  ac?.abort();
  return !!ac;
}

// Run state for the API. A run that says it's active but has no live pipeline was cut off by a restart.
export async function getRun(id: string) {
  const state = await loadState(id);
  if (state && ACTIVE.includes(state.status) && !active.has(id)) {
    state.status = 'interrupted';
    state.current = null;
    await saveState(state);
  }
  return state;
}

export async function runPipeline(state: RunState, runner: Runner, signal: AbortSignal) {
  const dir = runDir(state.id);
  const file = (rel: string) => path.join(dir, rel);
  const read = (rel: string) => readFile(file(rel), 'utf8');

  let queue = Promise.resolve(); // keeps events.jsonl in order
  const emit = (e: Omit<RunEvent, 't'>) => {
    queue = queue.then(() => addEvent(state.id, e)).catch(() => {});
  };

  const step = async (agent: AgentName, prompt: string) => {
    if (signal.aborted) throw new Error('cancelled');
    state.current = agent;
    state.agents[agent] = { status: 'working', startedAt: Date.now() };
    await saveState(state);
    emit({ agent: 'app', kind: 'start', text: agent === 'manager' ? 'Manager is reading your request' : `${TEAM[agent].title} is up (round ${state.round})` });
    await runner({ dir, agent, prompt, emit, signal });
    state.agents[agent] = { ...state.agents[agent], status: 'done', endedAt: Date.now() };
    state.current = null;
    await saveState(state);
  };

  const missing = async (w: Worker, round: number) => {
    const status = existsSync(file(`tasks/${w}.md`)) ? taskStatus(await read(`tasks/${w}.md`)) : 'missing';
    const files = DELIVERS[w](round).filter((f) => !existsSync(file(f)));
    return status === 'done' && !files.length ? null : `status ${status}${files.length ? `, missing ${files.join(', ')}` : ''}`;
  };

  // Two attempts per agent. The second covers a crash (e.g. a dropped API stream) or an unfinished task.
  const runWorker = async (w: Worker) => {
    const base = workerPrompt(w, state.round);
    for (let attempt = 1; ; attempt++) {
      let crash: unknown = null;
      try {
        await step(w, attempt === 1 ? base : `${base} Your task is not finished yet: finish it, set line 1 to status: done, and write every file in its Deliver list.`);
      } catch (err) {
        if (signal.aborted) throw err;
        crash = err;
      }
      const why = crash ? null : await missing(w, state.round);
      if (!crash && !why) return;
      if (attempt === 2) throw crash ?? new Error(`${TEAM[w].title} did not finish its task (${why}).`);
      emit({ agent: 'app', kind: 'info', text: crash ? `${TEAM[w].title} stopped with an error, trying again` : `${TEAM[w].title} didn't finish, asking again` });
    }
  };

  try {
    // Intake: the Manager turns the request into targets, a checklist and task files, or rejects it.
    await step('manager', INTAKE_PROMPT);
    if (existsSync(file('rejected.md'))) {
      state.status = 'rejected';
      state.rejectedReason = (await read('rejected.md')).replace(/^#.*$/m, '').trim();
      emit({ agent: 'app', kind: 'info', text: 'Request turned down at intake' });
      return;
    }
    const targets = existsSync(file('targets.json')) ? JSON.parse(await read('targets.json')) : null;
    const gaps = [
      ...TARGET_FIELDS.filter((k) => targets?.[k] == null).map((k) => `targets.json ${k}`),
      ...CHAIN.filter((w) => !existsSync(file(`tasks/${w}.md`))).map((w) => `tasks/${w}.md`),
    ];
    if (gaps.length) throw new Error(`The Manager didn't finish intake. Missing: ${gaps.join(', ')}.`);
    state.status = 'running';
    emit({ agent: 'app', kind: 'info', text: 'Targets set. Starting round 1' });

    for (;;) {
      // Relay: everyone whose task is todo or needs-revision, in chain order.
      for (const w of CHAIN) {
        const status = taskStatus(await read(`tasks/${w}.md`));
        if (status === 'todo' || status === 'needs-revision') await runWorker(w);
      }

      const review = parseReview(await read(`reviews/round-${state.round}.md`));
      if (!review.verdict) throw new Error(`QA's round ${state.round} review has no verdict line.`);
      const failing = review.rules.filter((r) => !r.pass);
      if (review.verdict === 'PASS') {
        state.status = 'passed';
        emit({ agent: 'app', kind: 'info', text: `Passed QA in round ${state.round}` });
        return;
      }
      state.failingRules = failing.map((r) => `Rule ${r.num}, ${r.rule}: measured ${r.measured}, limit ${r.limit}`);
      if (state.round >= MAX_ROUNDS) {
        state.status = 'failed_qa';
        emit({ agent: 'app', kind: 'info', text: `Round ${state.round} still fails ${failing.length} rule(s). Stopping at the round cap` });
        return;
      }

      // Route the review (manager.md step 6).
      const routes = routeFailures(review);
      if (!routes.size) throw new Error(`QA failed round ${state.round} but named no owner to fix it.`);
      const next = state.round + 1;
      for (const [w, notes] of routes) {
        await writeFile(file(`tasks/${w}.md`), updateTask(await read(`tasks/${w}.md`), 'needs-revision', next, notes));
        state.agents[w] = { status: 'needs-revision' };
      }
      const owners = [...new Set(failing.map((r) => r.owner).filter(Boolean))].map((w) => TEAM[w!].title);
      emit({
        agent: 'app',
        kind: 'info',
        text: `Round ${state.round} failed ${failing.map((r) => `rule ${r.num} (${r.measured})`).join(', ')}. Sent back to ${owners.join(' and ')}`,
      });
      state.round = next;
      await saveState(state);
    }
  } catch (err) {
    const cancelled = signal.aborted;
    if (state.current) state.agents[state.current] = { ...state.agents[state.current], status: 'failed', endedAt: Date.now() };
    state.status = cancelled ? 'cancelled' : 'error';
    if (!cancelled) state.error = err instanceof Error ? err.message : String(err);
    emit({ agent: 'app', kind: cancelled ? 'info' : 'error', text: cancelled ? 'Run cancelled' : state.error! });
  } finally {
    state.current = null;
    state.finishedAt = Date.now();
    await saveState(state);
    await queue;
  }
}
