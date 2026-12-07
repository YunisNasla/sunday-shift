// Runs the whole relay with fake agents in a temp folder. No model calls.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import type { Runner } from './agents.ts';
import { fakeRunner } from './fake.ts';
import { BusyError, cancelRun, startRun } from './pipeline.ts';
import { UPSTREAM_NOTE } from './review.ts';
import { loadEvents, runDir } from './runs.ts';

process.env.MEALPREP_RUNS = mkdtempSync(path.join(tmpdir(), 'mealprep-runs-'));
const PROMPT = 'Make a 5-day lunch and dinner meal prep plan. $50, 1,800 kcal, 120 g protein.';

function recording(inner: Runner) {
  const calls: string[] = [];
  const runner: Runner = async (o) => {
    calls.push(o.agent);
    await inner(o);
  };
  return { calls, runner };
}

test('fails round 1, routes to the Shopper, passes round 2', async () => {
  const { calls, runner } = recording(fakeRunner({ delayMs: 0, passRound: 2 }));
  const { state, done } = await startRun(PROMPT, runner);
  await done;
  assert.deepEqual(calls, ['manager', 'nutritionist', 'chef', 'shopper', 'qa', 'shopper', 'qa']);
  assert.equal(state.status, 'passed');
  assert.equal(state.round, 2);
  const shopper = readFileSync(path.join(runDir(state.id), 'tasks/shopper.md'), 'utf8');
  assert.match(shopper, /^status: done$/m);
  assert.match(shopper, /- Rule 1 FAIL, measured \$53\.40, limit \$50\.00 or less\. Measured \$53\.40, which is \$3\.40 over\. Fix: change/);
  assert.ok(readFileSync(path.join(runDir(state.id), 'tasks/qa.md'), 'utf8').includes(UPSTREAM_NOTE));
  const events = await loadEvents(state.id);
  assert.ok(events.some((e) => e.text.startsWith('Round 1 failed rule 1 ($53.40). Sent back to Shopper')));
});

test('stops at the round cap with the failing rules listed', async () => {
  const { calls, runner } = recording(fakeRunner({ delayMs: 0, passRound: 99 }));
  const { state, done } = await startRun(PROMPT, runner);
  await done;
  assert.equal(state.status, 'failed_qa');
  assert.equal(state.round, 3);
  assert.equal(calls.filter((c) => c === 'qa').length, 3);
  assert.deepEqual(state.failingRules, ['Rule 1, Budget: measured $53.40, limit $50.00 or less']);
});

test('off-topic request is rejected at intake', async () => {
  const { calls, runner } = recording(fakeRunner({ delayMs: 0 }));
  const { state, done } = await startRun('Write me a poem about the sea.', runner);
  await done;
  assert.equal(state.status, 'rejected');
  assert.ok(state.rejectedReason);
  assert.deepEqual(calls, ['manager']);
});

test('one run at a time, and cancel stops it', async () => {
  const { state, done } = await startRun(PROMPT, fakeRunner({ delayMs: 200 }));
  await assert.rejects(startRun(PROMPT, fakeRunner()), BusyError);
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(cancelRun(state.id), true);
  await done;
  assert.equal(state.status, 'cancelled');
  assert.equal(state.agents.manager.status, 'failed');
});

test('an agent that crashes once is retried and the run carries on', async () => {
  const fake = fakeRunner({ delayMs: 0, passRound: 1 });
  let crashed = false;
  const { calls, runner } = recording(async (o) => {
    if (o.agent === 'shopper' && !crashed) {
      crashed = true;
      throw new Error('Shopper exited with code 1: Incomplete JSON segment at the end');
    }
    await fake(o);
  });
  const { state, done } = await startRun(PROMPT, runner);
  await done;
  assert.deepEqual(calls, ['manager', 'nutritionist', 'chef', 'shopper', 'shopper', 'qa']);
  assert.equal(state.status, 'passed');
  const events = await loadEvents(state.id);
  assert.ok(events.some((e) => e.text === 'Shopper stopped with an error, trying again'));
});

test('an agent that never finishes is asked once more, then the run errors', async () => {
  const fake = fakeRunner({ delayMs: 0 });
  const { calls, runner } = recording(async (o) => {
    if (o.agent !== 'chef') await fake(o); // the chef does nothing
  });
  const { state, done } = await startRun(PROMPT, runner);
  await done;
  assert.deepEqual(calls, ['manager', 'nutritionist', 'chef', 'chef']);
  assert.equal(state.status, 'error');
  assert.match(state.error!, /Chef did not finish its task \(status todo, missing output\/recipes.md, output\/prep-schedule.md\)/);
});
