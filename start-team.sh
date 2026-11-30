#!/usr/bin/env bash
# Starts Meal Prep Co: one Herdr workspace, five agents, each in its own pane.
# Run it from a shell pane inside Herdr:  ./start-team.sh
#
# Layout:
#   | manager | nutritionist | chef |
#   |         | shopper      | qa   |
set -euo pipefail
cd "$(dirname "$0")"

[ "${HERDR_ENV:-}" = 1 ] || { echo "Run this from a pane inside Herdr."; exit 1; }

ws=$(herdr workspace create --cwd "$PWD" --label meal-prep-co --focus)
manager=$(jq -r '.result.root_pane.pane_id' <<<"$ws")

split() {
  herdr pane split --pane "$1" --direction "$2" --cwd "$PWD" --no-focus | jq -r '.result.pane.pane_id'
}
nutritionist=$(split "$manager" right)
chef=$(split "$nutritionist" right)
shopper=$(split "$nutritionist" down)
qa=$(split "$chef" down)

# Model and effort are set per session here, so your normal Claude defaults stay untouched.
herdr agent start manager      --kind claude --pane "$manager"      -- --model sonnet --effort medium
herdr agent start nutritionist --kind claude --pane "$nutritionist" -- --model sonnet --effort medium
herdr agent start chef         --kind claude --pane "$chef"         -- --model sonnet --effort medium
herdr agent start qa           --kind claude --pane "$qa"           -- --model opus --effort high

# Flash Lite: 500 free requests a day vs 20 for 3.8 Flash.
herdr agent start shopper      --kind gemini --pane "$shopper"      -- -m gemini-3.5-flash-lite

# Every agent learns its role from its own instruction file.
for a in manager nutritionist chef shopper qa; do
  herdr agent prompt "$a" "Read agents/$a.md and checklist.md now. They define your role for this whole session. Reply with one line: '$a ready', then wait for instructions."
done

echo "Team is up. Give your request to the manager pane only."
