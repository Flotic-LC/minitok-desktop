import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../lib/utils';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from './ui/Sheet';

export interface IslandState {
  type: 'idle' | 'running' | 'success' | 'error';
  label: string;
  progress?: number;
  detail?: string;
}

const stateColors = {
  idle: 'bg-bg-elevated text-text-secondary',
  running: 'bg-accent/20 text-accent border-accent/40',
  success: 'bg-green-500/20 text-green-400 border-green-500/40',
  error: 'bg-red-500/20 text-red-400 border-red-500/40',
};

export function DynamicIsland() {
  const [state, setState] = useState<IslandState>({ type: 'idle', label: '' });
  const [expanded, setExpanded] = useState(false);
  const [autoHideMs, setAutoHideMs] = useState(2000);

  useEffect(() => {
    const apply = (s: AppSettings | null) => {
      if (s && typeof s.dynamicIslandAutoHideMs === 'number') setAutoHideMs(s.dynamicIslandAutoHideMs);
    };
    void window.minitok.settings.get?.().then(apply).catch(() => { /* ignore */ });
    const onChanged = (e: Event) => apply((e as CustomEvent<AppSettings>).detail ?? null);
    window.addEventListener('minitok:settings-changed', onChanged);
    return () => window.removeEventListener('minitok:settings-changed', onChanged);
  }, []);

  useEffect(() => {
    const cleanup = window.minitok?.dynamicIsland?.onUpdate((update) => {
      setState(update as IslandState);
      if (update.type === 'idle') {
        setTimeout(() => setState({ type: 'idle', label: '' }), autoHideMs);
      }
    });
    return cleanup;
  }, [autoHideMs]);

  if (state.type === 'idle' && !state.label) return null;

  const isCompact = state.type === 'idle';

  return (
    <>
      <motion.div
        className={cn(
          'fixed top-2 left-1/2 z-50 -translate-x-1/2 cursor-pointer rounded-full px-4 py-1.5 backdrop-blur-md transition-colors',
          'border border-transparent shadow-[0_2px_8px_rgba(0,0,0,0.08)]',
          stateColors[state.type],
        )}
        initial={{ opacity: 0, y: -20, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -10, scale: 0.95 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
        onClick={() => setExpanded(true)}
        layout
      >
        <div className="flex items-center gap-2">
          {state.type === 'running' && (
            <motion.div
              className="h-2 w-2 rounded-full bg-accent"
              animate={{ scale: [1, 1.4, 1] }}
              transition={{ repeat: Infinity, duration: 1.2 }}
            />
          )}
          <span className="text-xs font-medium">{state.label}</span>
          {state.progress != null && (
            <span className="text-[10px] tabular-nums opacity-70">
              {Math.round(state.progress * 100)}%
            </span>
          )}
        </div>
      </motion.div>

      <AnimatePresence>
        {expanded && (
          <Sheet open={expanded} onOpenChange={setExpanded} side="top">
            <SheetContent className="max-h-[60vh] overflow-auto">
              <SheetHeader>
                <SheetTitle>{state.label || 'Agent Activity'}</SheetTitle>
                <SheetDescription>
                  {state.detail || 'No additional details available.'}
                </SheetDescription>
              </SheetHeader>
              <div className="mt-4 space-y-3">
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'inline-block h-2.5 w-2.5 rounded-full',
                      state.type === 'running' && 'bg-accent',
                      state.type === 'success' && 'bg-green-400',
                      state.type === 'error' && 'bg-red-400',
                      state.type === 'idle' && 'bg-text-tertiary',
                    )}
                  />
                  <span className="text-sm capitalize text-text-primary">{state.type}</span>
                </div>
                {state.progress != null && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-bg-elevated">
                    <motion.div
                      className="h-full rounded-full bg-accent"
                      initial={{ width: 0 }}
                      animate={{ width: `${state.progress * 100}%` }}
                      transition={{ duration: 0.3 }}
                    />
                  </div>
                )}
              </div>
            </SheetContent>
          </Sheet>
        )}
      </AnimatePresence>
    </>
  );
}
