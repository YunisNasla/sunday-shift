#!/usr/bin/env bash
# Spawns the Meal Prep Co team around the Manager's pane.
# The Manager runs this itself (step 1 of agents/manager.md), from the Claude
# session Yunis started in one Herdr pane. It splits that pane, starts the
# four workers with their models, and names all five agents.
#
# Layout:
#   | manager | nutritionist | chef |
#   |         | shopper      | qa   |
set -euo pipefail
cd "$(dirname "$0")"

[ "${HERDR_ENV:-}" = 1 ] || { echo "Run this from a pane inside Herdr."; exit 1; }

# Safe to run twice: a live team is left alone.
if herdr agent get chef >/dev/null 2>&1; then
  echo "Team already running."
  herdr agent list
  exit 0
fi

manager="$HERDR_PANE_ID"
herdr agent rename "$manager" manager >/dev/null

split() {
  herdr pane split --pane "$1" --direction "$2" --cwd "$PWD" --no-focus | jq -r '.result.pane.pane_id'
}
nutritionist=$(split "$manager" right)
chef=$(split "$nutritionist" right)
shopper=$(split "$nutritionist" down)
qa=$(split "$chef" down)

# Model and effort are set per session here, so Yunis's normal Claude defaults stay untouched.
herdr agent start nutritionist --kind claude --pane "$nutritionist" -- --model sonnet --effort medium
herdr agent start chef         --kind claude --pane "$chef"         -- --model sonnet --effort medium
herdr agent start qa           --kind claude --pane "$qa"           -- --model haiku
# Flash Lite: 500 free requests a day vs 20 for 3.8 Flash.
herdr agent start shopper      --kind gemini --pane "$shopper"      -- -m gemini-3.5-flash-lite

echo "Team is up:"
herdr agent list
