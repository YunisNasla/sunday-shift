// Runs one agent headless in a run folder and turns its stream-json output into activity events.
import { spawn } from 'node:child_process';
import path from 'node:path';
import type { RunEvent } from './runs.ts';
import { TEAM, type AgentName } from './team.ts';

export type Emit = (e: Omit<RunEvent, 't'>) => void;
export type Runner = (opts: { dir: string; agent: AgentName; prompt: string; emit: Emit; signal: AbortSignal }) => Promise<void>;

const TIMEOUT_MS = 15 * 60_000;
const clip = (s: string, n = 200) => (s.length > n ? s.slice(0, n - 1) + '…' : s).replace(/\s+/g, ' ').trim();

export function commandFor(agent: AgentName, prompt: string, dir: string): [string, string[]] {
  const c = TEAM[agent];
  if (c.tool === 'gemini') {
    return ['gemini', ['-m', c.model, '-p', prompt, '-o', 'stream-json', '--approval-mode', 'auto_edit',
      // Each run folder is new and untrusted, and Gemini drops auto_edit to "ask" there, which headless can't answer.
      '--skip-trust',
      '--policy', path.join(process.cwd(), 'agent-policy', 'shopper.toml')]];
  }
  return ['claude', ['-p', prompt, '--model', c.model, ...(c.effort ? ['--effort', c.effort] : []),
    '--output-format', 'stream-json', '--verbose',
    '--permission-mode', 'acceptEdits',
    '--allowedTools', 'Read', 'Write', 'Edit', 'Glob', 'Grep', 'Bash(python3:*)',
    // Keep the user's own hooks, plugins and MCP servers out of the agents' sessions.
    '--setting-sources', 'project', '--strict-mcp-config',
    '--no-session-persistence', '--add-dir', dir]];
}

// One stream-json line (Claude or Gemini) → zero or more activity events.
export function toEvents(line: string, agent: AgentName, dir: string): Omit<RunEvent, 't'>[] {
  let o: any;
  try {
    o = JSON.parse(line);
  } catch {
    return [];
  }
  const rel = (p: unknown) => (typeof p === 'string' ? path.relative(dir, path.resolve(dir, p)) : '');
  const tool = (name: string, input: any): Omit<RunEvent, 't'> => {
    const file = rel(input?.file_path ?? input?.absolute_path ?? input?.path);
    const cmd = input?.command;
    const verb =
      /write|edit|replace/i.test(name) ? `wrote ${file}` :
      /read/i.test(name) ? `read ${file}` :
      cmd ? `ran ${clip(String(cmd), 80)}` : `used ${name}`;
    return { agent, kind: 'tool', text: verb };
  };
  // Claude Code
  if (o.type === 'system' && o.subtype === 'init') return [{ agent, kind: 'info', text: `started on ${o.model}` }];
  if (o.type === 'assistant' && Array.isArray(o.message?.content)) {
    return o.message.content.flatMap((c: any) =>
      c.type === 'tool_use' ? [tool(c.name, c.input)] :
      c.type === 'text' && c.text?.trim() ? [{ agent, kind: 'text', text: clip(c.text) }] : []);
  }
  if (o.type === 'result' && o.is_error) return [{ agent, kind: 'error', text: clip(String(o.result ?? o.subtype)) }];
  // Gemini CLI
  if (o.type === 'init' && o.model) return [{ agent, kind: 'info', text: `started on ${o.model}` }];
  if (o.type === 'tool_use') return [tool(o.tool_name ?? 'tool', o.parameters)];
  if (o.type === 'message' && o.role === 'assistant' && !o.delta && o.content?.trim()) return [{ agent, kind: 'text', text: clip(o.content) }];
  if (o.type === 'error') return [{ agent, kind: 'error', text: clip(String(o.message ?? 'error')) }];
  return [];
}

export const cliRunner: Runner = ({ dir, agent, prompt, emit, signal }) =>
  new Promise((resolve, reject) => {
    const [cmd, args] = commandFor(agent, prompt, dir);
    // No shell: the user's prompt is one argv entry and is never interpreted.
    const child = spawn(cmd, args, { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'], env: process.env });
    let buf = '';
    let gemText = ''; // Gemini streams assistant text in deltas; flush it as one event
    let stderr = '';
    const flush = () => {
      if (gemText.trim()) emit({ agent, kind: 'text', text: clip(gemText) });
      gemText = '';
    };
    child.stdout.on('data', (d) => {
      buf += d;
      const lines = buf.split('\n');
      buf = lines.pop()!;
      for (const line of lines) {
        try {
          const o = JSON.parse(line);
          if (o.type === 'message' && o.role === 'assistant' && o.delta) {
            gemText += o.content ?? '';
            continue;
          }
        } catch { /* not JSON, toEvents skips it */ }
        flush();
        for (const e of toEvents(line, agent, dir)) emit(e);
      }
    });
    child.stderr.on('data', (d) => (stderr = (stderr + d).slice(-2000)));

    const kill = () => {
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), 5000).unref();
    };
    const timer = setTimeout(() => {
      emit({ agent, kind: 'error', text: 'timed out after 15 minutes' });
      kill();
    }, TIMEOUT_MS);
    signal.addEventListener('abort', kill, { once: true });

    child.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`${cmd} could not start: ${err.message}`));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', kill);
      flush();
      if (signal.aborted) return reject(new Error('cancelled'));
      if (code === 0) return resolve();
      reject(new Error(`${TEAM[agent].title} exited with code ${code}${stderr.trim() ? `: ${clip(stderr.trim(), 300)}` : ''}`));
    });
  });
