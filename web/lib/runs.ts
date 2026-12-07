// Run storage: each run is a folder under runs/ holding the agents' whole workspace.
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { appendFile, copyFile, mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { AGENTS, type AgentName } from './team.ts';

export type RunStatus = 'intake' | 'running' | 'passed' | 'failed_qa' | 'rejected' | 'error' | 'cancelled' | 'interrupted';
export type AgentStatus = 'waiting' | 'working' | 'done' | 'needs-revision' | 'failed';
export const ACTIVE: RunStatus[] = ['intake', 'running'];

export interface RunState {
  id: string;
  prompt: string;
  createdAt: number;
  updatedAt: number;
  finishedAt?: number;
  status: RunStatus;
  round: number;
  current: AgentName | null;
  agents: Record<AgentName, { status: AgentStatus; startedAt?: number; endedAt?: number }>;
  error?: string;
  rejectedReason?: string;
  failingRules?: string[];
}

export interface RunEvent {
  t: number;
  agent: AgentName | 'app';
  kind: 'start' | 'end' | 'tool' | 'text' | 'error' | 'info';
  text: string;
}

export const MAX_PROMPT = 2000;

// Env is read on every call so tests can point these at a temp folder.
export const repoRoot = () => process.env.MEALPREP_ROOT ?? path.resolve(process.cwd(), '..');
export const runsDir = () => process.env.MEALPREP_RUNS ?? path.join(repoRoot(), 'runs');

const ID_RE = /^[\w-]{1,80}$/;
export const validId = (id: string) => ID_RE.test(id);

export function runDir(id: string) {
  if (!validId(id)) throw new Error(`bad run id: ${id}`); // keeps ids from escaping runs/
  return path.join(runsDir(), id);
}

export function newId() {
  return `${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}-${randomBytes(2).toString('hex')}`;
}

export async function createRun(id: string, prompt: string): Promise<RunState> {
  const dir = runDir(id);
  const root = repoRoot();
  for (const sub of ['agents', 'tasks', 'output', 'reviews']) await mkdir(path.join(dir, sub), { recursive: true });
  // Snapshot the instructions so a run is reproducible even if agents/*.md changes later.
  for (const f of await readdir(path.join(root, 'agents'))) {
    if (f.endsWith('.md')) await copyFile(path.join(root, 'agents', f), path.join(dir, 'agents', f));
  }
  await copyFile(path.join(root, 'checklist.md'), path.join(dir, 'checklist.md'));
  await writeFile(path.join(dir, 'request.md'), `# Customer request\n\n${prompt}\n`);
  const now = Date.now();
  const state: RunState = {
    id,
    prompt,
    createdAt: now,
    updatedAt: now,
    status: 'intake',
    round: 1,
    current: null,
    agents: Object.fromEntries(AGENTS.map((a) => [a, { status: 'waiting' }])) as RunState['agents'],
  };
  await saveState(state);
  return state;
}

export async function saveState(state: RunState) {
  state.updatedAt = Date.now();
  const file = path.join(runDir(state.id), 'run.json');
  // Write then rename, so a poll never reads half a file.
  await writeFile(`${file}.tmp`, JSON.stringify(state, null, 2));
  await rename(`${file}.tmp`, file);
}

export async function loadState(id: string): Promise<RunState | null> {
  try {
    return JSON.parse(await readFile(path.join(runDir(id), 'run.json'), 'utf8'));
  } catch {
    return null;
  }
}

export async function addEvent(id: string, e: Omit<RunEvent, 't'>) {
  await appendFile(path.join(runDir(id), 'events.jsonl'), JSON.stringify({ t: Date.now(), ...e }) + '\n');
}

export async function loadEvents(id: string, limit = 50): Promise<RunEvent[]> {
  try {
    const lines = (await readFile(path.join(runDir(id), 'events.jsonl'), 'utf8')).trim().split('\n');
    return lines.slice(-limit).flatMap((l) => {
      try {
        return [JSON.parse(l)];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
}

// Read a file inside the run, or null when it doesn't exist yet.
export async function readRunFile(id: string, rel: string): Promise<string | null> {
  const file = path.join(runDir(id), rel);
  return existsSync(file) ? readFile(file, 'utf8') : null;
}
