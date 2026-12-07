'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Board from './Board';

const MAX = 2000;
const EXAMPLES = [
  'Make a 5-day lunch and dinner meal prep plan for a college student. Budget is $50 total, about 1,800 calories a day, at least 120g protein a day, and all cooking done in one Sunday session under 2.5 hours.',
  'Vegetarian lunches and dinners for 4 days. $45 total, about 2,000 calories and 100 g protein a day. I only have a stovetop and a microwave.',
  'Breakfast, lunch and dinner for 5 days, no pork. $70 budget, 2,400 calories and 150 g protein a day, prep under 3 hours on Sunday.',
];

export default function HomeForm() {
  const router = useRouter();
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; runId?: string } | null>(null);
  const [activeRun, setActiveRun] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/runs', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setActiveRun(d.activeRunId ?? null))
      .catch(() => {});
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || prompt.length > MAX) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/runs', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });
      const data = await res.json();
      if (res.ok) return router.push(`/runs/${data.id}`);
      setError({ text: data.error ?? 'The app could not start the run.', runId: data.runId });
    } catch {
      setError({ text: 'Could not reach the app. Is `npm run dev` still running?' });
    }
    setBusy(false);
  };

  const over = prompt.length > MAX;
  const top = (
    <form className="request-row" onSubmit={submit}>
      <label className="label" htmlFor="request">Request</label>
      <textarea
        id="request"
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit(e);
        }}
        placeholder="Days, meals, budget, calories, protein, diet, how long you can cook on Sunday…"
        aria-describedby="request-help"
        required
      />
      <div className="side">
        <button className="btn" type="submit" disabled={busy || !prompt.trim() || over}>
          {busy ? 'Starting…' : 'Start the shift'}
        </button>
        <span className="counter num" data-over={over} id="request-help">
          {prompt.length.toLocaleString()} / {MAX.toLocaleString()}
        </span>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error.text}{' '}
          {error.runId && <Link href={`/runs/${error.runId}`}>Watch the run in progress</Link>}
        </p>
      )}
      <div className="examples">
        {EXAMPLES.map((ex, i) => (
          <button type="button" className="chip" key={i} onClick={() => setPrompt(ex)}>
            {['The original brief', 'Vegetarian, stovetop only', 'Three meals, high protein'][i]}
          </button>
        ))}
      </div>
    </form>
  );

  return (
    <>
      {activeRun && (
        <div className="verdict" data-tone="plain" role="status" style={{ marginTop: 28, borderTop: '1px solid var(--rule)' }}>
          <strong>A run is going</strong>
          <span>Only one run at a time. Watch it, or wait for it to finish.</span>
          <span className="actions"><Link className="btn btn-sm" href={`/runs/${activeRun}`}>Watch it</Link></span>
        </div>
      )}
      <Board run={null} now={0} top={top} />
    </>
  );
}
