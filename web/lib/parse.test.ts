import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseGrocery, parsePlan, parseRecipes, parseSchedule } from './parse.ts';

const read = (f: string) => readFileSync(new URL(`../test/fixtures/${f}`, import.meta.url), 'utf8');

test('nutrition plan: meals, week and day totals', () => {
  const plan = parsePlan(read('nutrition-plan.md'));
  assert.equal(Object.keys(plan.meals).length, 5);
  assert.deepEqual(plan.slots, ['Lunch', 'Dinner']);
  assert.equal(plan.week.length, 5);
  for (const d of plan.week) {
    const sum = d.slots.reduce((s, x) => s + plan.meals[x.meal].kcal, 0);
    assert.equal(d.kcal, sum, `${d.day} kcal adds up`);
  }
  assert.match(plan.targets, /^Targets:/);
});

test('nutrition plan with three meal slots', () => {
  const plan = parsePlan(read('three-slot/nutrition-plan.md'));
  assert.deepEqual(plan.slots, ['Breakfast', 'Lunch', 'Dinner']);
  assert.deepEqual(plan.week[0].slots.map((s) => s.meal), ['M1', 'M2', 'M3']);
  assert.equal(plan.week[0].kcal, 2210);
});

test('recipes: one per meal, steps kept out of notes', () => {
  const recipes = parseRecipes(read('recipes.md'));
  assert.deepEqual(recipes.map((r) => r.id), ['M1', 'M2', 'M3', 'M4', 'M5']);
  for (const r of recipes) {
    assert.ok(r.ingredients.length && r.steps.length && r.perServing, `${r.id} has content`);
    assert.ok(!r.notes.some((n) => /^\d+\./.test(n)));
  }
  assert.ok(recipes.find((r) => r.id === 'M4')!.notes.some((n) => n.includes('6 large eggs')));
});

test('prep schedule', () => {
  const s = parseSchedule(read('prep-schedule.md'));
  assert.ok(s.steps.length > 5);
  assert.equal(s.total, s.steps.at(-1)!.end);
  assert.equal(s.minutes, 145);
  assert.ok(s.equipment.startsWith('oven'));
});

test('grocery list total matches its lines', () => {
  const g = parseGrocery(read('grocery-list.md'));
  assert.equal(g.total.toFixed(2), g.items.reduce((s, i) => s + i.cost, 0).toFixed(2));
  assert.equal(g.budget, 50);
  assert.ok(g.note);
});
