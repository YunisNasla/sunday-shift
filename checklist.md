# QA checklist

In the app, the Manager writes a copy of this file for each run, with the numbers from that run's request. The numbers below are the defaults, for `request.md`.

These are the six hard rules every package is judged by. Every agent reads this file. QA scores each rule PASS or FAIL with the number it measured, and the single-prompt baseline is scored with the same rules.

| # | Rule | PASS when | Measured from | Default owner |
|---|---|---|---|---|
| 1 | Budget | Grocery total is $50.00 or less | Line costs in `output/grocery-list.md`, re-added by QA | Shopper |
| 2 | Calories | Every day is 1,700 to 1,900 kcal (1,800 plus or minus 100) | Lunch plus dinner in `output/nutrition-plan.md` | Nutritionist |
| 3 | Protein | Every day has 120 g protein or more | Lunch plus dinner in `output/nutrition-plan.md` | Nutritionist |
| 4 | List matches recipes | Every recipe ingredient is on the grocery list, and every grocery item is used in a recipe | Ingredient master list in `output/recipes.md` vs `output/grocery-list.md` | Shopper |
| 5 | Prep time | The Sunday session is 150 minutes or less, start to finish, including portioning and cleanup | Last end time in `output/prep-schedule.md` | Chef |
| 6 | Variety | No meal appears more than twice across the 10 meals | Week table in `output/nutrition-plan.md` | Nutritionist |

## Picking the owner

The owner is whoever has to change their file for the rule to pass. Start from the default owner and move upstream when the root cause sits there:

- Rule 1 fails and no cheaper package or swap on the list closes the gap: the meals cost too much, so the owner is the Nutritionist.
- Rule 2 or 3 fails because a recipe's per-serving portion differs from the plan: the owner is the Chef.
- Rule 4 fails because a recipe uses an ingredient missing from the Chef's master list: the owner is the Chef.
