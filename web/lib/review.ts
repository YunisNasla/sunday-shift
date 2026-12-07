// Reads QA's review and turns it into revision notes, following agents/manager.md step 6.
import { parseTable } from './parse.ts';
import { CHAIN, type Worker } from './team.ts';

export interface RuleResult { num: number; rule: string; measured: string; limit: string; pass: boolean; owner: Worker | null }
export interface Review { verdict: 'PASS' | 'FAIL' | null; rules: RuleResult[]; fixes: Map<number, string> }

const toWorker = (s: string): Worker | null => {
  const w = s.trim().toLowerCase().replace(/\s+reviewer$/, '');
  return (CHAIN as readonly string[]).includes(w) ? (w as Worker) : null;
};

export function parseReview(md: string): Review {
  const verdict = md.match(/\*\*Verdict:\s*(PASS|FAIL)\*\*/i)?.[1].toUpperCase() as Review['verdict'] ?? null;
  const rules = parseTable(md.split('\n')).map((r) => ({
    num: Number(r['#']),
    rule: r.Rule,
    measured: r.Measured,
    limit: r.Limit,
    pass: /pass/i.test(r.Result),
    owner: toWorker(r.Owner ?? ''),
  }));
  // "### Rule 1, owner: Shopper" sections, text up to the next heading.
  const fixes = new Map<number, string>();
  for (const m of md.matchAll(/^### Rule (\d+)[^\n]*\n([\s\S]*?)(?=^#{2,3} |(?![\s\S]))/gm)) {
    fixes.set(Number(m[1]), m[2].trim());
  }
  return { verdict, rules, fixes };
}

export const UPSTREAM_NOTE = 'Upstream file changed: redo your deliverable from the updated inputs.';

// Which agents go back to work, and the notes each gets. Empty when nothing can be routed.
export function routeFailures(review: Review): Map<Worker, string[]> {
  const failing = review.rules.filter((r) => !r.pass);
  const notes = new Map<Worker, string[]>();
  for (const r of failing) {
    if (!r.owner) continue;
    const fix = review.fixes.get(r.num) ?? 'See the QA review for the fix.';
    const list = notes.get(r.owner) ?? [];
    list.push(`Rule ${r.num} FAIL, measured ${r.measured}, limit ${r.limit}. ${fix.replace(/\s*\n\s*/g, ' ')}`);
    notes.set(r.owner, list);
  }
  if (!notes.size) return notes;
  const earliest = Math.min(...[...notes.keys()].map((w) => CHAIN.indexOf(w)));
  for (const w of CHAIN.slice(earliest + 1)) if (!notes.has(w)) notes.set(w, [UPSTREAM_NOTE]);
  if (!notes.has('qa')) notes.set('qa', [UPSTREAM_NOTE]);
  return new Map(CHAIN.filter((w) => notes.has(w)).map((w) => [w, notes.get(w)!]));
}

// Line 1 status, line 2 round, and the Revision notes section replaced.
export function updateTask(task: string, status: string, round: number, notes?: string[]): string {
  let out = task
    .replace(/^status:.*$/m, `status: ${status}`)
    .replace(/^round:.*$/m, `round: ${round}`);
  if (notes) {
    const body = notes.map((n) => `- ${n}`).join('\n');
    out = /^## Revision notes/m.test(out)
      ? out.replace(/^## Revision notes[\s\S]*?(?=^## |(?![\s\S]))/m, `## Revision notes\n${body}\n`)
      : `${out.trimEnd()}\n\n## Revision notes\n${body}\n`;
  }
  return out;
}

export const taskStatus = (task: string) => task.match(/^status:\s*(\S+)/m)?.[1] ?? '';
