export interface GoalAutonomousRunEvent {
  goalId: string;
  title: string;
  task: string;
  scheduledAt: number;
}

export function buildGoalTask(goal: { title: string; description?: string }): string {
  return [
    `Goal: ${goal.title}`,
    goal.description,
    'Work until this goal is achieved. Inspect the workspace with tools, make the necessary changes, and finish with a concise report of what you did and any remaining work.',
  ].filter(Boolean).join('\n\n');
}
