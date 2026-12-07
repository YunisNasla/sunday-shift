// Parsers for the markdown the agents write to output/. They follow the
// "Output format" templates in agents/*.md, so they only handle those shapes.

const isRow = (l: string) => l.trim().startsWith('|');
const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
const isDivider = (l: string) => /^\|[\s:|-]+\|$/.test(l.trim());

export const num = (s: unknown) => Number(String(s ?? '').replace(/[^\d.]/g, '')) || 0;

export type Row = Record<string, string>;

// First pipe table in `lines`, as objects keyed by header text. Also returns the header.
export function table(lines: string[]): { head: string[]; rows: Row[] } {
  const start = lines.findIndex(isRow);
  if (start < 0) return { head: [], rows: [] };
  const end = lines.slice(start).findIndex((l) => !isRow(l));
  const block = lines.slice(start, end < 0 ? undefined : start + end).filter((l) => !isDivider(l)).map(cells);
  const [head = [], ...body] = block;
  return { head, rows: body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? '']))) };
}
export const parseTable = (lines: string[]) => table(lines).rows;

// Split on "## " headings. The text before the first one has title ''.
export function sections(md: string) {
  const out = [{ title: '', lines: [] as string[] }];
  for (const line of md.split('\n')) {
    if (line.startsWith('## ')) out.push({ title: line.slice(3).trim(), lines: [] });
    else out.at(-1)!.lines.push(line);
  }
  return out;
}

const find = (md: string, title: string) => sections(md).find((s) => s.title.toLowerCase() === title)?.lines ?? [];

// Plain text lines: not headings, not tables, not blank.
const prose = (lines: string[]) => lines.map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && !isRow(l));

export interface Meal { id: string; name: string; portion: string; kcal: number; protein: number; carbs: number; fat: number }
export interface Day { day: string; slots: { slot: string; meal: string }[]; kcal: number; protein: number }
export interface Plan { meals: Record<string, Meal>; slots: string[]; week: Day[]; targets: string }

export function parsePlan(md: string): Plan {
  const meals: Record<string, Meal> = {};
  for (const r of parseTable(find(md, 'meals'))) {
    meals[r.ID] = {
      id: r.ID,
      name: r.Meal,
      portion: r['Portion per serving'],
      kcal: num(r.kcal),
      protein: num(r['Protein g']),
      carbs: num(r['Carbs g']),
      fat: num(r['Fat g']),
    };
  }
  const { head, rows } = table(find(md, 'week'));
  // Meal slot columns are whatever sits between Day and the day totals (Lunch, Dinner, Breakfast...).
  const slots = head.filter((h) => h !== 'Day' && !/^Day (kcal|protein)/i.test(h));
  const week = rows.map((r) => ({
    day: r.Day,
    slots: slots.map((slot) => ({ slot, meal: r[slot] })),
    kcal: num(r['Day kcal']),
    protein: num(r['Day protein g']),
  }));
  const targets = prose(sections(md)[0].lines).find((l) => l.startsWith('Targets:')) ?? '';
  return { meals, slots, week, targets };
}

export interface Recipe {
  id: string; name: string; servings: number; perServing: string;
  ingredients: { name: string; amount: string }[]; steps: string[]; notes: string[];
}

export function parseRecipes(md: string): Recipe[] {
  const recipes: Recipe[] = [];
  for (const s of sections(md)) {
    const m = s.title.match(/^(M\d+)\.\s*(.+?)\s*\((\d+) servings?\)/);
    if (!m) continue; // skips the internal "Ingredient master list"
    const lines = prose(s.lines);
    const per = lines.find((l) => l.startsWith('Per serving'));
    const isStep = (l: string) => /^\d+\.\s/.test(l);
    recipes.push({
      id: m[1],
      name: m[2],
      servings: Number(m[3]),
      perServing: per ? per.replace(/^Per serving[^:]*:\s*/, '') : '',
      ingredients: parseTable(s.lines).map((r) => ({ name: r.Ingredient, amount: r['Batch amount'] })),
      steps: lines.filter(isStep).map((l) => l.replace(/^\d+\.\s+/, '')),
      notes: lines.filter((l) => l !== per && !isStep(l)),
    });
  }
  return recipes;
}

export interface Schedule {
  equipment: string; total: string; minutes: number; notes: string[];
  steps: { start: string; end: string; task: string; station: string; meals: string }[];
}

export function parseSchedule(md: string): Schedule {
  const all = md.split('\n');
  const lines = prose(all);
  const totalLine = lines.find((l) => l.startsWith('Total:')) ?? '';
  const needs = lines.find((l) => l.includes('Needs:')) ?? '';
  return {
    equipment: needs.replace(/^.*Needs:\s*/, '').replace(/\.$/, ''),
    steps: parseTable(all).map((r) => ({ start: r.Start, end: r.End, task: r.Task, station: r.Station, meals: r.Meals })),
    total: totalLine.match(/^Total:\s*([\d:]+)/)?.[1] ?? '',
    minutes: num(totalLine.match(/\((\d+) minutes\)/)?.[1] ?? 0),
    notes: lines.filter((l) => l !== totalLine && l !== needs),
  };
}

export interface Grocery {
  items: { name: string; needed: string; pkg: string; qty: number; cost: number }[];
  total: number; budget: number; note: string;
}

export function parseGrocery(md: string): Grocery {
  const body = md.split(/^Math check/m)[0]; // drop the Shopper's script output
  const lines = prose(body.split('\n'));
  const totalLine = lines.find((l) => /Total:/.test(l)) ?? '';
  return {
    items: parseTable(body.split('\n')).map((r) => ({
      name: r.Ingredient,
      needed: r.Needed,
      pkg: r['Package to buy'],
      qty: num(r.Qty),
      cost: num(r['Line cost']),
    })),
    total: num(totalLine.match(/Total:\s*\$([\d.,]+)/)?.[1] ?? 0),
    budget: num(totalLine.match(/budget \$([\d.,]+)/)?.[1] ?? 0),
    note: lines.find((l) => l.startsWith('Prices are')) ?? '',
  };
}
