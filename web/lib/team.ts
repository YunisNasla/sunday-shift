// Who runs on what. Mirrors start-team.sh: change both together.

export const CHAIN = ['nutritionist', 'chef', 'shopper', 'qa'] as const;
export type Worker = (typeof CHAIN)[number];
export type AgentName = 'manager' | Worker;
export const AGENTS: AgentName[] = ['manager', ...CHAIN];

export interface AgentConfig {
  tool: 'claude' | 'gemini';
  model: string;
  effort?: string;
  title: string; // shown in the UI
  job: string;
  modelLabel: string;
}

export const TEAM: Record<AgentName, AgentConfig> = {
  manager: { tool: 'claude', model: 'sonnet', effort: 'medium', title: 'Manager', job: 'Reads your request, sets the targets', modelLabel: 'Claude Sonnet' },
  nutritionist: { tool: 'claude', model: 'sonnet', effort: 'medium', title: 'Nutritionist', job: 'Picks meals, portions and macros', modelLabel: 'Claude Sonnet' },
  chef: { tool: 'claude', model: 'sonnet', effort: 'medium', title: 'Chef', job: 'Writes recipes and the prep schedule', modelLabel: 'Claude Sonnet' },
  shopper: { tool: 'gemini', model: 'gemini-3.5-flash-lite', title: 'Shopper', job: 'Prices the grocery list', modelLabel: 'Gemini Flash Lite' },
  qa: { tool: 'claude', model: 'haiku', title: 'QA', job: 'Checks every rule with its own math', modelLabel: 'Claude Haiku' },
};

// What each agent must leave behind before it counts as done (its task's Deliver list).
export const DELIVERS: Record<Worker, (round: number) => string[]> = {
  nutritionist: () => ['output/nutrition-plan.md'],
  chef: () => ['output/recipes.md', 'output/prep-schedule.md'],
  shopper: () => ['output/grocery-list.md'],
  qa: (round) => [`reviews/round-${round}.md`],
};

export const MAX_ROUNDS = 3;
