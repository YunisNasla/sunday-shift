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
| **Shopper** | Antigravity CLI (Gemini) | Prices the master list as a grocery list and totals it with a script | `output/recipes.md` | `output/grocery-list.md` |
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
| Shopper | Antigravity CLI | Gemini Flash | default | Simple list building, and a light model saves the free weekly limit |
| QA Reviewer | Claude Code | `opus` | `high` | QA is where mistakes get caught, so it gets the strongest model and the most thinking |

The Shopper runs on a different company's model (Google Gemini) to meet the two-tool requirement. All launch settings live in [`start-team.sh`](start-team.sh), so every run starts the same way.

## How to run it

Prerequisites: [Herdr](https://herdr.dev), Claude Code, Antigravity CLI (`agy`) signed in on the free Individual plan, and `jq`.

1. First time only: run `claude` and `agy` once in this folder and accept the folder trust prompt in each.
2. Open Herdr, and in a shell pane run `./start-team.sh`. It creates the `meal-prep-co` workspace, starts all five agents, and has each one read its instruction file.
3. In the Manager pane, type: `New order: request.md`.
4. Watch the chain run. The Manager posts one line per handoff and a final report when QA passes.

To pin the Shopper's model, run `agy models`, then `AGY_MODEL="<model name>" ./start-team.sh`.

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
start-team.sh    launches the Herdr workspace and all five agents
tasks/           written by the Manager, status updated by agents
output/          the final deliverables
reviews/         QA feedback, one file per round
baseline/        the single-prompt prompt and result
comparison.md    team vs baseline scorecard and write-up
```
