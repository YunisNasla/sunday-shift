// The shape GET /api/runs/[id] returns. Types only, safe to import in client components.
import type { Grocery, Plan, Recipe, Schedule } from './parse.ts';
import type { RunEvent, RunState } from './runs.ts';

export interface Targets {
  budget: number; kcalMin: number; kcalMax: number; proteinMin: number; prepMinutes: number;
  days: number; mealSlots: string[]; maxRepeats: number; diet?: string; defaultsUsed?: string[];
}

export interface RunView {
  run: RunState;
  events: RunEvent[];
  targets: Targets | null;
  plan: Plan | null;
  recipes: Recipe[] | null;
  schedule: Schedule | null;
  grocery: Grocery | null;
}
