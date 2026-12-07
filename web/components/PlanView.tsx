'use client';
import { useEffect, useState, type ReactNode } from 'react';
import type { Grocery, Plan, Recipe, Schedule } from '@/lib/parse.ts';
import type { Targets } from '@/lib/view.ts';
import { minutesLabel } from './time';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const money = (n: number) => `$${n.toFixed(2)}`;
const DAYS: Record<string, string> = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };

// "**Storage:** move ..." from the agents' notes, with the bold kept and nothing else interpreted.
function Inline({ text }: { text: string }) {
  return <>{text.split(/(\*\*.+?\*\*)/g).map((part, i) => (part.startsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part))}</>;
}

function Section({ id, title, aside, children }: { id: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="section" id={id} aria-labelledby={`${id}-h`}>
      <div className="section-head">
        <h2 id={`${id}-h`}>{title}</h2>
        {aside && <p>{aside}</p>}
      </div>
      {children}
    </section>
  );
}

const Pending = ({ who }: { who: string }) => <p className="pending">The {who} hasn&apos;t written this yet.</p>;

export function Readouts({ plan, schedule, grocery, targets }: { plan: Plan | null; schedule: Schedule | null; grocery: Grocery | null; targets: Targets | null }) {
  if (!plan && !schedule && !grocery) return null;
  const avg = (k: 'kcal' | 'protein') => (plan?.week.length ? plan.week.reduce((s, d) => s + d[k], 0) / plan.week.length : 0);
  const budget = grocery?.budget || targets?.budget;
  return (
    <dl className="readouts">
      <div className="readout">
        <dt>Groceries</dt>
        <dd>{grocery ? money(grocery.total) : '—'}{budget ? <small>of ${budget.toFixed(2)}</small> : null}</dd>
      </div>
      <div className="readout">
        <dt>Calories a day</dt>
        <dd>{plan ? fmt(avg('kcal')) : '—'}{targets ? <small>{fmt(targets.kcalMin)}–{fmt(targets.kcalMax)}</small> : null}</dd>
      </div>
      <div className="readout">
        <dt>Protein a day</dt>
        <dd>{plan ? `${fmt(avg('protein'))} g` : '—'}{targets ? <small>min {targets.proteinMin} g</small> : null}</dd>
      </div>
      <div className="readout">
        <dt>Prep session</dt>
        <dd>{schedule?.minutes ? minutesLabel(schedule.minutes) : schedule?.total || '—'}{targets ? <small>limit {targets.prepMinutes} min</small> : null}</dd>
      </div>
    </dl>
  );
}

export function Week({ plan }: { plan: Plan | null }) {
  return (
    <Section id="week" title="The week" aside={plan ? 'Tap a meal for its recipe.' : undefined}>
      {!plan ? <Pending who="Nutritionist" /> : (
        <table className="tt tt-week">
          <thead>
            <tr>
              <th scope="col">Day</th>
              {plan.slots.map((s) => <th scope="col" key={s}>{s}</th>)}
              <th scope="col" className="right">Day total</th>
            </tr>
          </thead>
          <tbody>
            {plan.week.map((d) => (
              <tr key={d.day}>
                <th scope="row" className="day">{DAYS[d.day] ?? d.day}</th>
                {d.slots.map(({ slot, meal }) => {
                  const m = plan.meals[meal];
                  return (
                    <td className="slot" data-slot={slot} key={slot}>
                      <a className="meal-link" href={`#${meal}`}>
                        <span className="code">{meal}</span>
                        <span className="name">{m?.name ?? meal}</span>
                        {m && <span className="macros num">{fmt(m.kcal)} kcal · {m.protein} g protein</span>}
                      </a>
                    </td>
                  );
                })}
                <td className="totals right num">
                  {fmt(d.kcal)} kcal<br />
                  <span className="muted">{fmt(d.protein)} g protein</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Section>
  );
}

export function Prep({ schedule }: { schedule: Schedule | null }) {
  return (
    <Section id="prep" title="Sunday prep" aside={schedule ? `${schedule.minutes ? minutesLabel(schedule.minutes) : schedule.total}, start to clean kitchen` : undefined}>
      {!schedule ? <Pending who="Chef" /> : (
        <>
          {schedule.equipment && <p className="per">You&apos;ll need: {schedule.equipment}.</p>}
          <table className="tt tt-prep">
            <thead>
              <tr><th scope="col">Time</th><th scope="col">Task</th><th scope="col">Station</th></tr>
            </thead>
            <tbody>
              {schedule.steps.map((s, i) => (
                <tr key={i}>
                  <td className="when num">{s.start}–{s.end}</td>
                  <td>{s.task}</td>
                  <td className="station">{s.station}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {schedule.notes.length > 0 && (
            <div className="prep-notes">{schedule.notes.map((n, i) => <p key={i}><Inline text={n} /></p>)}</div>
          )}
        </>
      )}
    </Section>
  );
}

export function Recipes({ recipes }: { recipes: Recipe[] | null }) {
  return (
    <Section id="recipes" title="Recipes" aside={recipes ? 'Weights are raw or dry, as bought.' : undefined}>
      {!recipes?.length ? <Pending who="Chef" /> : recipes.map((r) => (
        <article className="recipe" id={r.id} key={r.id} aria-labelledby={`${r.id}-h`}>
          <header className="recipe-head">
            <span className="code">{r.id}</span>
            <h3 id={`${r.id}-h`}>{r.name}</h3>
            <span className="serves">{r.servings} containers</span>
          </header>
          <div className="recipe-body">
            <div>
              {r.perServing && <p className="per">Each container: {r.perServing}</p>}
              <h4>Ingredients for the batch</h4>
              <table className="ing">
                <tbody>
                  {r.ingredients.map((ing) => (
                    <tr key={ing.name}><td>{ing.name}</td><td className="num">{ing.amount}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <h4>Steps</h4>
              <ol className="steps">{r.steps.map((s, i) => <li key={i}><span><Inline text={s} /></span></li>)}</ol>
              {r.notes.map((n, i) => <p className="tip" key={i}><Inline text={n} /></p>)}
            </div>
          </div>
        </article>
      ))}
    </Section>
  );
}

export function Shopping({ grocery, runId }: { grocery: Grocery | null; runId: string }) {
  const key = `sunday-shift-cart-${runId}`;
  const [cart, setCart] = useState<string[]>([]);
  useEffect(() => {
    try {
      setCart(JSON.parse(localStorage.getItem(key) ?? '[]'));
    } catch {
      setCart([]);
    }
  }, [key]);
  const toggle = (name: string, on: boolean) => {
    const next = on ? [...new Set([...cart, name])] : cart.filter((n) => n !== name);
    setCart(next);
    localStorage.setItem(key, JSON.stringify(next));
  };
  const got = grocery ? grocery.items.filter((i) => cart.includes(i.name)).length : 0;
  return (
    <Section id="shop" title="Shopping list" aside={grocery ? <span aria-live="polite">{got ? `${got} of ${grocery.items.length} in your cart` : `${grocery.items.length} items`}</span> : undefined}>
      {!grocery ? <Pending who="Shopper" /> : (
        <>
          <div className="shop">
            {grocery.items.map((it) => (
              <label className="shop-item" key={it.name}>
                <input type="checkbox" checked={cart.includes(it.name)} onChange={(e) => toggle(it.name, e.target.checked)} />
                <span className="name">{it.name}<span className="need">need {it.needed}</span></span>
                <span className="pkg">{it.pkg}{it.qty > 1 ? ` × ${it.qty}` : ''}</span>
                <span className="price num">{money(it.cost)}</span>
              </label>
            ))}
            <div className="shop-total">
              <span><span className="board-type">Total</span>{grocery.budget ? <span className="budget">budget {money(grocery.budget)}</span> : null}</span>
              <span className="num">{money(grocery.total)}</span>
            </div>
          </div>
          {grocery.note && <p className="note">{grocery.note}</p>}
        </>
      )}
    </Section>
  );
}
