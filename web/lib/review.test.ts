import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseReview, routeFailures, taskStatus, UPSTREAM_NOTE, updateTask } from './review.ts';

const FAIL = `# QA review, round 1

**Verdict: FAIL** (4 of 6 rules pass)

| # | Rule | Measured | Limit | Result | Owner |
|---|---|---|---|---|---|
| 1 | Budget | $53.40 | $50.00 or less | FAIL | Shopper |
| 2 | Calories | 1,650 to 1,841 kcal | 1,700 to 1,900 | FAIL | Chef |
| 3 | Protein | 124 to 131 g | 120 g or more | PASS | |

## Fixes

### Rule 1, owner: Shopper
Measured $53.40. Fix: swap the chicken breast for thighs.
Expected new total: $48.90.

### Rule 2, owner: Chef
Tue is 1,650. Fix: cook M3 at the plan's 200 g, not 150 g.

## Work shown
Rule 1: 11.97 + ...
`;

test('parses a FAIL review with two owners', () => {
  const r = parseReview(FAIL);
  assert.equal(r.verdict, 'FAIL');
  assert.deepEqual(r.rules.map((x) => [x.num, x.pass, x.owner]), [[1, false, 'shopper'], [2, false, 'chef'], [3, true, null]]);
  assert.equal(r.fixes.get(1), 'Measured $53.40. Fix: swap the chicken breast for thighs.\nExpected new total: $48.90.');
  assert.ok(!r.fixes.get(2)!.includes('Work shown'));
});

test('routes from the earliest owner down, QA always included', () => {
  const routes = routeFailures(parseReview(FAIL));
  assert.deepEqual([...routes.keys()], ['chef', 'shopper', 'qa']);
  assert.match(routes.get('chef')![0], /^Rule 2 FAIL, measured 1,650 to 1,841 kcal, limit 1,700 to 1,900\. Tue is 1,650/);
  assert.match(routes.get('shopper')![0], /swap the chicken breast for thighs\. Expected new total: \$48\.90\.$/);
  assert.deepEqual(routes.get('qa'), [UPSTREAM_NOTE]);
});

test('parses a PASS review', () => {
  const r = parseReview('**Verdict: PASS** (6 of 6)\n\n| # | Rule | Measured | Limit | Result | Owner |\n|---|---|---|---|---|---|\n| 1 | Budget | $47 | $50 | PASS | |\n\n## Fixes\nNone.\n');
  assert.equal(r.verdict, 'PASS');
  assert.equal(routeFailures(r).size, 0);
});

test('updateTask sets status, round and replaces revision notes', () => {
  const task = 'status: done\nround: 1\n\n# Task: Chef\n\n## Deliver\n- output/recipes.md\n\n## Revision notes\nNone.\n';
  const out = updateTask(task, 'needs-revision', 2, ['Fix A', 'Fix B']);
  assert.equal(taskStatus(out), 'needs-revision');
  assert.match(out, /^round: 2$/m);
  assert.match(out, /## Revision notes\n- Fix A\n- Fix B\n$/);
  assert.match(out, /## Deliver\n- output\/recipes.md/);
});
