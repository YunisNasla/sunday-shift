---
version: 1
slug: "web-app-runs-id-page-tsx"
primary_target: "web/app/runs/[id]/page.tsx"
related_targets: ["web/app/page.tsx"]
---

# Sunday Shift app: home and run pages

Scope: `web/app/page.tsx` (request form) and `web/app/runs/[id]/page.tsx` (live run and finished plan). Mode: Operate. Audience: Yunis demoing the agent relay, and students who shop and cook from the result on a phone. Build path: code-led (no image generation on this machine).

## Direction contract

THESIS: The relay is a departures board. Each agent is a row, and its STATUS cell flips letter by letter as work moves along the chain. The plan itself is set in the same timetable columns. It refuses the category default: a horizontal stepper over rounded meal cards.

OWN-WORLD: Board black #16181B, row #1F2226, rule #2C3036, flap white #F4F1EA, secondary #A9ADB3. Yellow #F5C518 only on the agent working now. Green #3DBE73 means done or passed, red #E5484D means sent back or error. Barlow Condensed uppercase for the board, Barlow for reading text, JetBrains Mono for times and measurements. Square corners, 1px rules, and dense rows.

STORY: The visitor types a request, sees the board fill, watches statuses flip and QA send work back, then cooks and shops from the timetable.

FIRST VIEWPORT: A top bar with the wordmark, the request text and a Cancel button. Full-width board with columns TIME | AGENT | JOB | MODEL | ROUND | STATUS, and the activity ticker under it. On the home page, the board is empty and the request field is the first row, with the start button at its right end.

FORM: Departures Board, item 6 of 7 on my ordered list, seed key 2e1434ea. Signature move: stepped split-flap STATUS cells (steps(), no easing; with reduced motion the text swaps instantly). Raises: one hue for the active leg, stepped changes only, live tabular readouts.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
