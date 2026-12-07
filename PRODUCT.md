# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
Next.js 16 (App Router, TypeScript, no Tailwind) in `web/`, run locally on 127.0.0.1. Chosen by Yunis. No deploy.

## Users
Two audiences, weighted equally:
- **Yunis demoing the project** (CS4680 Prompt Engineering, Assignment 5) to a professor or class. The point is to show a multi-agent team working, live.
- **A college student who wants a plan.** They type their needs, watch the team work, then actually shop and cook from the result, often from a phone at the store or in the kitchen.

## Product Purpose
Sunday Shift turns one plain-language meal prep request into a full weekly package: meals with macros, recipes, a single prep-session schedule, and a priced grocery list. A team of AI agents writes it, and a QA agent checks it against hard rules before it ships. Success means the package passes QA and a student could cook from it as written.

## Positioning
The plan isn't written by one prompt. A Manager sets targets from the request, then a Nutritionist, Chef, Shopper (on Gemini) and QA Reviewer (on Claude Haiku) each own one part. QA recomputes every number and sends failures back to whoever owns them, for up to 3 rounds. The app shows that relay happening instead of hiding it.

## Operating Context
- A run takes roughly 15 to 45 minutes. The wait is meant to be watched: who is working, what they just wrote, and QA sending work back.
- Agents run headless on the user's own Claude Code and Gemini CLI sign-ins and use real usage. Only one run at a time.
- Each run's files live in `runs/<id>/`. Agent instructions are in `agents/*.md`, and the six hard rules are in `checklist.md`.

## Capabilities and Constraints
- Input: free-text meal prep requests. Missing numbers fall back to defaults (5 days, lunch and dinner, 1,800 kcal, 120 g protein, $10 a day, 150-minute prep). Off-topic or unsafe requests are turned down at intake with a reason.
- Output: a week of meals per slot, a prep timeline, recipes, and a shopping list. Final states: passed, failed QA after 3 rounds (the plan is still shown), rejected, error, cancelled, interrupted.
- Prices and nutrition are AI estimates, not live store data or lab values. The UI must say so.

## Brand Commitments
- The product name is **Sunday Shift** (chosen by Yunis). The repo, README and agent files still say "Meal Prep Co".
- Voice: plain, direct, specific. No hype and no filler, like the agent instruction files.
- No logo or other brand assets exist yet.

## Evidence on Hand
- A real round 1 package in `output/` (5 meals, $47.27 grocery total, 145-minute prep), also used as test fixtures in `web/test/fixtures/`.
- No reviews, testimonials or usage numbers exist. Don't invent any.

## Product Principles
1. Show the team's work. Progress, handoffs and QA verdicts are part of the product.
2. Numbers are the proof: calories, protein, cost and prep time stay visible and exact.
3. The result has to be usable at the store and the stove, so readable on a phone with checkable lists.
4. Be honest about limits: estimates are labelled, and a failed QA is shown, not hidden.

## Accessibility & Inclusion
WCAG AA contrast. Live progress is announced politely to screen readers. Reduced motion is respected.
