// Fake agents for tests and UI work (MEALPREP_FAKE_AGENTS=1): no model calls, no tokens.
// They write the fixture deliverables and act like the real agents' task-file protocol.
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Runner } from './agents.ts';
import { updateTask } from './review.ts';
import { CHAIN, DELIVERS, type Worker } from './team.ts';

const FIXTURES = path.join(process.cwd(), 'test', 'fixtures'); // cwd is web/ for both next and node --test

const taskFile = (w: Worker) => `status: todo
round: 1

# Task: ${w[0].toUpperCase() + w.slice(1)}

## Goal
Fake task for ${w}.

## Deliver
${DELIVERS[w](1).map((f) => `- ${f}`).join('\n')}

## Revision notes
None.
`;

const review = (round: number, pass: boolean) => `# QA review, round ${round}

**Verdict: ${pass ? 'PASS' : 'FAIL'}** (${pass ? 6 : 5} of 6 rules pass)

| # | Rule | Measured | Limit | Result | Owner |
|---|---|---|---|---|---|
| 1 | Budget | ${pass ? '$47.27' : '$53.40'} | $50.00 or less | ${pass ? 'PASS' : 'FAIL'} | ${pass ? '' : 'Shopper'} |
| 2 | Calories | 1,800 to 1,850 kcal | 1,700 to 1,900 | PASS | |
| 3 | Protein | 126 to 136 g | 120 g or more | PASS | |
| 4 | List matches recipes | 18 of 18 items | exact match | PASS | |
| 5 | Prep time | 145 min | 150 min or less | PASS | |
| 6 | Variety | each meal 2 times | 2 or fewer | PASS | |

## Fixes

${pass ? 'None.' : `### Rule 1, owner: Shopper
Measured $53.40, which is $3.40 over. Fix: change "chicken breast, 3 lb ($11.97)" to "chicken thighs, 3 lb ($8.97)". Expected new total: $50.40.`}

## Work shown
Fake review.
`;

export function fakeRunner(opts: { delayMs?: number; passRound?: number } = {}): Runner {
  const delay = opts.delayMs ?? Number(process.env.MEALPREP_FAKE_DELAY_MS ?? 1500);
  const passRound = opts.passRound ?? 2;
  return async ({ dir, agent, emit, signal }) => {
    const wait = (ms: number) =>
      new Promise<void>((res, rej) => {
        const t = setTimeout(res, ms);
        signal.addEventListener('abort', () => (clearTimeout(t), rej(new Error('cancelled'))), { once: true });
      });
    const p = (rel: string) => path.join(dir, rel);
    emit({ agent, kind: 'info', text: 'started on fake model' });
    await wait(delay);

    if (agent === 'manager') {
      const req = await readFile(p('request.md'), 'utf8');
      if (!/meal|food|diet|calorie|protein|cook|lunch|dinner/i.test(req)) {
        await writeFile(p('rejected.md'), 'This request is not about meal prep, so the team cannot plan it.\n');
        emit({ agent, kind: 'tool', text: 'wrote rejected.md' });
        return;
      }
      await writeFile(p('targets.json'), JSON.stringify({ budget: 50, kcalMin: 1700, kcalMax: 1900, proteinMin: 120, prepMinutes: 150, days: 5, mealSlots: ['Lunch', 'Dinner'], maxRepeats: 2 }, null, 2));
      for (const w of CHAIN) await writeFile(p(`tasks/${w}.md`), taskFile(w));
      emit({ agent, kind: 'tool', text: 'wrote targets.json and 4 task files' });
      return;
    }

    const task = await readFile(p(`tasks/${agent}.md`), 'utf8');
    const round = Number(task.match(/^round:\s*(\d+)/m)?.[1] ?? 1);
    await writeFile(p(`tasks/${agent}.md`), updateTask(task, 'in-progress', round));
    emit({ agent, kind: 'text', text: `Working on round ${round}.` });
    await wait(delay);
    if (agent === 'qa') {
      await writeFile(p(`reviews/round-${round}.md`), review(round, round >= passRound));
    } else {
      for (const f of DELIVERS[agent](round)) await copyFile(path.join(FIXTURES, path.basename(f)), p(f));
    }
    for (const f of DELIVERS[agent](round)) emit({ agent, kind: 'tool', text: `wrote ${f}` });
    await writeFile(p(`tasks/${agent}.md`), updateTask(await readFile(p(`tasks/${agent}.md`), 'utf8'), 'done', round));
  };
}
