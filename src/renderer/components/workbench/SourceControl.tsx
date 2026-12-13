import { useState } from 'react';
import { Camera, FolderTree, GitBranch } from 'lucide-react';
import { GitPanel } from './GitPanel';
import { CheckpointPanel } from './CheckpointPanel';
import { WorktreePanel } from './WorktreePanel';

type Tab = 'changes' | 'checkpoints' | 'worktrees';

export function SourceControl() {
  const [tab, setTab] = useState<Tab>('changes');

  return (
    <div className="sc-panel">
      <div className="sc-tabs">
        <button className={tab === 'changes' ? 'active' : ''} onClick={() => setTab('changes')}>
          <GitBranch size={12} /> Changes
        </button>
        <button className={tab === 'checkpoints' ? 'active' : ''} onClick={() => setTab('checkpoints')}>
          <Camera size={12} /> Checkpoints
        </button>
        <button className={tab === 'worktrees' ? 'active' : ''} onClick={() => setTab('worktrees')}>
          <FolderTree size={12} /> Worktrees
        </button>
      </div>
      <div className="sc-body">
        {tab === 'changes' && <GitPanel />}
        {tab === 'checkpoints' && <CheckpointPanel />}
        {tab === 'worktrees' && <WorktreePanel />}
      </div>
    </div>
  );
}
