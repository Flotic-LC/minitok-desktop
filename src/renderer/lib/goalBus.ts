type GoalListener = (task: string) => void;

const listeners = new Set<GoalListener>();

export function runGoal(task: string): void {
  for (const listener of listeners) listener(task);
}

export function onRunGoal(listener: GoalListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
