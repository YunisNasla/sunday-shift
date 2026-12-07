# Meal Prep Co: a one-person company

CS4680 Prompt Engineering, Assignment 5. Yunis is the boss. A team of five AI agents, each with its own role and running in its own Herdr pane, turns one customer request into a full weekly meal prep package. The same request also goes to a single AI in one prompt, and both results are scored with the same checklist.

## The request

> Make a 5-day lunch and dinner meal prep plan for a college student. Budget is $50 total, about 1,800 calories a day, at least 120g protein a day, and all cooking done in one Sunday session under 2.5 hours.

The hard rules QA scores against are in [`checklist.md`](checklist.md).

## The team

| Agent | Tool | Job | Reads | Writes |
|---|---|---|---|---|
| **Manager** (coordinator) | Claude Code | Turns the request into task files, dispatches agents, routes QA failures, reports to Yunis | `request.md`, `checklist.md`, `reviews/` | `tasks/*.md` |
| **Nutritionist** | Claude Code | Picks 5 meals, sets portions and macros, totals each day | `tasks/nutritionist.md` | `output/nutrition-plan.md` |
| **Chef** | Claude Code | Recipes, ingredient master list, Sunday prep schedule | `output/nutrition-plan.md` | `output/recipes.md`, `output/prep-schedule.md` |
| **Shopper** | Gemini CLI | Prices the master list as a grocery list and totals it with a script | `output/recipes.md` | `output/grocery-list.md` |
| **QA Reviewer** | Claude Code | Recomputes every rule, writes PASS or FAIL with numbers and fixes | everything in `output/` | `reviews/round-N.md` |

Yunis talks only to the Manager. The Manager wakes each agent with `herdr agent prompt`, and agents report back the same way. The messages are one line that points at a file. All the actual work moves through files.

```mermaid
flowchart LR
    Y[Yunis] <--> M[Manager]
    M -->|tasks/*.md| N[Nutritionist]
    N -->|nutrition-plan.md| C[Chef]
    C -->|recipes.md| S[Shopper]
    S -->|grocery-list.md| Q[QA]
    Q -->|reviews/round-N.md| M
    M -.->|needs-revision| N & C & S
```

### Task status

Line 1 of every task file is `status: todo | in-progress | done | needs-revision`. The Manager sets `todo` and `needs-revision`. Each agent sets its own `in-progress` and `done`, and only after passing its own quality bar.

### Review loop

When QA fails a rule, the Manager sets the owner's task to `needs-revision`, copies QA's fix into the task's Revision notes, and resets every agent after it in the chain so changes flow down. The chain then runs again to QA. Every round leaves a file in `reviews/`, so the loop is on record. The loop stops after round 3.

## Team configuration

| Agent | Tool | Model | Effort | Why |
|---|---|---|---|---|
| Manager | Claude Code | `sonnet` | `medium` | Splitting the request and tracking status is structured work. It needs to be reliable, not deep. |
| Nutritionist | Claude Code | `sonnet` | `medium` | Calorie and protein math against clear targets |
| Chef | Claude Code | `sonnet` | `medium` | Writing recipes and a schedule from a fixed plan |
| Shopper | Gemini CLI | `gemini-3.5-flash-lite` | default | Simple list building with the math done by a script. On the free tier it allows 500 requests a day, while Gemini 3.8 Flash allows 20, and an agent uses several requests per round |
| QA Reviewer | Claude Code | `haiku` | default | Checking six rules is arithmetic against a fixed checklist, so a fast, cheap model keeps each review round short |

The Shopper runs on a different company's model (Google Gemini) to meet the two-tool requirement. All launch settings live in [`start-team.sh`](start-team.sh), so every run starts the same way.

## How to run it

Prerequisites: [Herdr](https://herdr.dev), Claude Code, Gemini CLI with a free API key from [Google AI Studio](https://aistudio.google.com/apikey), and `jq`.

First time only: run `claude` and `gemini` once in this folder and accept the folder trust prompt in each.

You open one pane. The Manager builds the rest of the team.

1. **Open Herdr** with one pane in this folder.
2. **Start the Manager:** `claude --model sonnet --effort medium`
3. **Place the order.** Paste this into the Manager:

   ```
   Read agents/manager.md and checklist.md. They define your role for this session. Then set up the team, brief everyone, and run the order in request.md.
   ```

4. **Watch.** The Manager runs `start-team.sh`, which splits its pane into five, starts each agent with its model, and names them `manager`, `nutritionist`, `chef`, `shopper`, and `qa`. Handoffs depend on those exact names. Then the Manager briefs each agent, writes the task files, and starts the chain, posting one line per handoff and a final report when QA passes.

From here on, talk only to the Manager. You'll still approve permission prompts in the other panes when they pop up.

| Agent | Launch command (set in `start-team.sh`) |
|---|---|
| manager | `claude --model sonnet --effort medium` (you start this one) |
| nutritionist | `claude --model sonnet --effort medium` |
| chef | `claude --model sonnet --effort medium` |
| qa | `claude --model haiku` |
| shopper | `gemini -m gemini-3.5-flash-lite` |

## The app: Sunday Shift

`web/` is a Next.js app that runs the same team without Herdr. You type a meal prep request, and the app runs each agent headless (`claude -p` for the Manager, Nutritionist, Chef and QA, `gemini -p` for the Shopper, with the models from the table above). It shows the relay live as a departures board, then shows the finished plan: the week, the Sunday prep timeline, recipes, and a shopping list you can check off.

```
cd web
npm install
npm run dev          # real agents, http://127.0.0.1:3000
npm run dev:fake     # fake agents, no tokens: round 1 fails, round 2 passes
npm test             # parsers, review routing, and the whole relay with fake agents
```

Prerequisites: `claude` and `gemini` installed and signed in. A real run takes roughly 15 to 45 minutes and uses your Claude and Gemini usage. Only one run goes at a time.

How it maps to the team:
- **Intake:** the Manager agent reads the request and follows "App mode: intake" in `agents/manager.md`. It writes this run's `checklist.md` with the request's numbers (defaults fill any gaps), plus `targets.json` and the four task files. If the request isn't meal prep, it writes `rejected.md` instead.
- **Relay and review routing:** the app does the Manager's steps 3 to 6 in code (`web/lib/pipeline.ts`, `web/lib/review.ts`). It runs the chain, checks each task's status and Deliver files, parses QA's review, and sends failures back to their owners with the fix copied word for word, up to round 3.
- **Each run** gets its own folder in `runs/<id>/` (gitignored), with a snapshot of `agents/` and `checklist.md`, its own `tasks/`, `output/` and `reviews/`, plus `run.json` (state) and `events.jsonl` (the activity feed).
- **Permissions:** Claude agents may edit files and run only `python3`. The Shopper runs with Gemini's `auto_edit` mode plus `web/agent-policy/shopper.toml`, which also allows only `python3`. The server listens on 127.0.0.1 only.

## Prompt engineering techniques

| Technique | manager | nutritionist | chef | shopper | qa | Where it shows up |
|---|---|---|---|---|---|---|
| Role prompting | ✓ | ✓ | ✓ | ✓ | ✓ | Each file opens with a role ("an auditor," "a batch-cooking pro") |
| Explicit numeric constraints | ✓ | ✓ | ✓ | ✓ | ✓ | `checklist.md` rules, plus margins like "aim 1,750 to 1,850 kcal" |
| Output templates | ✓ | ✓ | ✓ | ✓ | ✓ | An "Output format" section with an exact Markdown layout |
| Step-by-step instructions | ✓ | ✓ | ✓ | ✓ | ✓ | A numbered "Steps" section, from reading the task to reporting done |
| Example of good output | ✓ | ✓ | ✓ | ✓ | ✓ | Each template is filled with realistic example values |
| Self-check before done | ✓ | ✓ | ✓ | ✓ | ✓ | A "Quality bar" checklist the agent must clear before `status: done` |
| Clear scope | ✓ | ✓ | ✓ | ✓ | ✓ | "Your lane" lists what the agent owns and names who owns the rest |
| Show your work | | | | ✓ | ✓ | Shopper pastes script output, and QA writes a "Work shown" section |
| Single source of truth | ✓ | ✓ | ✓ | ✓ | ✓ | All hard rules live in `checklist.md`, so the agents and the baseline are scored the same way |

## Results

TBD after the real run. See [`comparison.md`](comparison.md) for the team vs baseline scorecard, [`reviews/`](reviews/) for every QA round, and [`baseline/`](baseline/) for the single-prompt run.

## Repo layout

```
request.md       the customer request
checklist.md     the six hard rules and who owns each
agents/          one instruction file per role
start-team.sh    run by the Manager: opens, starts, and names the four worker agents
tasks/           written by the Manager, status updated by agents
output/          the final deliverables (Herdr runs)
web/             the Sunday Shift app (Next.js)
runs/            one folder per app run (gitignored)
reviews/         QA feedback, one file per round
baseline/        the single-prompt prompt and result
comparison.md    team vs baseline scorecard and write-up
```
