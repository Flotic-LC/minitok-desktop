import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ShieldAlert, ShieldCheck, X, Play, CheckCircle2 } from 'lucide-react';

interface ApprovalRequest {
  runId: string;
  gateId: string;
  tool: string;
  args: string;
  level: string;
  reason: string;
}

export function ApprovalGateDialog() {
  const [queue, setQueue] = useState<ApprovalRequest[]>([]);
  const [responding, setResponding] = useState(false);
  const pending = queue[0] ?? null;

  useEffect(() => {
    const off = window.minitok.agent.onApprovalRequest((req) => {
      setQueue((prev) => (prev.some((item) => item.gateId === req.gateId) ? prev : [...prev, req]));
    });
    return off;
  }, []);

  const respond = async (decision: 'approve' | 'deny' | 'always') => {
    if (!pending || responding) return;
    const gateId = pending.gateId;
    setResponding(true);
    try {
      await window.minitok.agent.approve(gateId, decision);
    } finally {
      setQueue((prev) => prev.filter((item) => item.gateId !== gateId));
      setResponding(false);
    }
  };

  const formatArgs = (raw: string): string => {
    try {
      return JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
      return raw;
    }
  };

  return (
    <AnimatePresence>
      {pending && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[2147483647] flex items-center justify-center bg-black/40 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 8 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 8 }}
            transition={{ type: 'spring', stiffness: 300, damping: 28 }}
            className="w-full max-w-lg rounded-xl border border-separator bg-bg-elevated p-6 shadow-modal"
          >
            <div className="mb-4 flex items-start gap-3">
              <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-orange-500/15 text-orange-500">
                {pending.level === 'critical' ? <ShieldAlert size={20} /> : <ShieldCheck size={20} />}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-text-primary">
                  {pending.level === 'critical' ? 'Critical Action Requires Approval' : 'Guarded Action'}
                </h3>
                <p className="mt-0.5 text-xs text-text-secondary">{pending.reason}</p>
              </div>
              <button
                onClick={() => respond('deny')}
                disabled={responding}
                className="shrink-0 rounded-md p-1 text-text-tertiary hover:bg-separator hover:text-text-primary disabled:opacity-50"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mb-4 rounded-lg border border-separator bg-bg-surface p-3">
              <div className="mb-1.5 flex items-center gap-2 text-xs font-medium text-text-secondary">
                <Play size={12} />
                {pending.tool}
              </div>
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all font-mono text-xs leading-relaxed text-text-primary">
                {formatArgs(pending.args)}
              </pre>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => respond('deny')}
                disabled={responding}
                className="flex-1 rounded-lg border border-separator px-3 py-2 text-xs font-medium text-text-secondary transition-colors hover:bg-separator disabled:opacity-50"
              >
                Deny
              </button>
              <button
                onClick={() => respond('always')}
                disabled={responding}
                className="flex-1 rounded-lg border border-separator px-3 py-2 text-xs font-medium text-text-secondary transition-colors hover:bg-separator disabled:opacity-50"
              >
                Always Allow
              </button>
              <button
                onClick={() => respond('approve')}
                disabled={responding}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <CheckCircle2 size={14} />
                Approve
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
