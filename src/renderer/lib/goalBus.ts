export interface GoalRunOptions {
  goalId?: string;
  title?: string;
  autonomous?: boolean;
}

type GoalListener = (task: string, opts: GoalRunOptions) => void;

const listeners = new Set<GoalListener>();

export function runGoal(task: string, opts: GoalRunOptions = {}): void {
  for (const listener of listeners) listener(task, opts);
}

export function onRunGoal(listener: GoalListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
