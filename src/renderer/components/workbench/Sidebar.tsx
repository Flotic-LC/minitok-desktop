import { useCallback, useEffect, useState } from 'react';
import { Folder, File, ChevronRight, ChevronDown, RefreshCw, FolderPlus, X } from 'lucide-react';

interface FileNode {
  name: string;
  path: string;
  type: 'file' | 'directory';
  children?: FileNode[];
}

interface Props { viewMode: string; }

export function Sidebar({ viewMode }: Props) {
  const [roots, setRoots] = useState<string[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [trees, setTrees] = useState<Record<string, FileNode[]>>({});
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const loadDirectory = useCallback(async (dirPath: string): Promise<FileNode[]> => {
    try {
      return (await window.minitok.fs.readDir(dirPath)) as FileNode[];
    } catch (err) {
      console.error('Failed to read directory:', err);
      return [];
    }
  }, []);

  const refreshState = useCallback(async () => {
    const ws = await window.minitok.fs.getWorkspace();
    setRoots(ws.roots);
    setActive(ws.active);
    const next: Record<string, FileNode[]> = {};
    for (const root of ws.roots) {
      next[root] = await loadDirectory(root);
    }
    setTrees(next);
    const activeRoot = ws.active;
    if (activeRoot && !expanded.has(activeRoot)) {
      setExpanded((prev) => new Set(prev).add(activeRoot));
    }
  }, [loadDirectory, expanded]);

  useEffect(() => {
    void refreshState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectFolder = async () => {
    try {
      const picked = await window.minitok.fs.selectDirectory();
      if (!picked) return;
      const res = await window.minitok.fs.setWorkspace(picked);
      if (res.state) {
        setRoots(res.state.roots);
        setActive(res.state.active);
        const nodes = await loadDirectory(picked);
        setTrees((prev) => ({ ...prev, [picked]: nodes }));
        setExpanded((prev) => new Set(prev).add(picked));
      }
    } catch (err) {
      console.error('Failed to select folder:', err);
    }
  };

  const switchRoot = async (root: string) => {
    const res = await window.minitok.fs.setActiveWorkspace(root);
    if (res.state) {
      setActive(res.state.active);
    }
  };

  const removeRoot = async (root: string) => {
    const res = await window.minitok.fs.removeWorkspace(root);
    if (res.state) {
      setRoots(res.state.roots);
      setActive(res.state.active);
      setTrees((prev) => {
        const next = { ...prev };
        delete next[root];
        return next;
      });
    }
  };

  const toggleExpand = async (node: FileNode) => {
    const newExpanded = new Set(expanded);
    if (newExpanded.has(node.path)) {
      newExpanded.delete(node.path);
      setExpanded(newExpanded);
    } else {
      newExpanded.add(node.path);
      if (!node.children && node.type === 'directory') {
        const children = await loadDirectory(node.path);
        node.children = children;
      }
      setExpanded(newExpanded);
      setTrees({ ...trees });
    }
  };

  const renderNode = (node: FileNode, depth: number = 0) => {
    const isExpanded = expanded.has(node.path);
    const paddingLeft = depth * 16 + 8;
    return (
      <div key={node.path}>
        <div
          className="tree-node"
          style={{ paddingLeft }}
          role="button"
          tabIndex={0}
          aria-expanded={node.type === 'directory' ? isExpanded : undefined}
          onClick={() => {
            if (node.type === 'directory') {
              void toggleExpand(node);
            } else {
              void window.minitok.fs.openFile(node.path);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              if (node.type === 'directory') void toggleExpand(node);
              else void window.minitok.fs.openFile(node.path);
            } else if (event.key === 'ArrowRight' && node.type === 'directory' && !isExpanded) {
              event.preventDefault();
              void toggleExpand(node);
            } else if (event.key === 'ArrowLeft' && node.type === 'directory' && isExpanded) {
              event.preventDefault();
              void toggleExpand(node);
            }
          }}
        >
          {node.type === 'directory' && (
            isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />
          )}
          <span className={node.type === 'directory' ? 'icon-folder' : 'icon-file'}>
            {node.type === 'directory' ? <Folder size={14} /> : <File size={14} />}
          </span>
          <span className="node-name">{node.name}</span>
        </div>
        {isExpanded && node.children?.map(child => renderNode(child, depth + 1))}
      </div>
    );
  };

  const refreshRoot = async (root: string) => {
    const nodes = await loadDirectory(root);
    setTrees((prev) => ({ ...prev, [root]: nodes }));
  };

  return (
    <div className="workbench-sidebar">
      <div className="sidebar-header">
        <span>{viewMode === 'editor' ? 'EXPLORER' : viewMode.toUpperCase()}</span>
        <button onClick={selectFolder} title="Add Folder to Workspace" aria-label="Add folder to workspace">
          <FolderPlus size={14} />
        </button>
      </div>
      <div className="sidebar-content">
        {roots.length === 0 ? (
          <div className="sidebar-empty">
            <p>No folder opened</p>
            <button onClick={selectFolder}>Open Folder</button>
          </div>
        ) : (
          <div className="file-tree">
            {roots.map((root) => {
              const rootName = root.split(/[\\/]/).filter(Boolean).pop() || root;
              const isActive = root === active;
              return (
                <div key={root} className="workspace-root">
                  <div className={`workspace-root-head ${isActive ? 'active' : ''}`}>
                    <button
                      className="workspace-root-select"
                      onClick={() => void switchRoot(root)}
                      aria-current={isActive ? 'true' : undefined}
                      title={`Switch to ${rootName}`}
                    >
                      <Folder size={14} />
                      <span className="workspace-root-name">{rootName}</span>
                    </button>
                    <button
                      className="workspace-root-refresh"
                      onClick={() => void refreshRoot(root)}
                      title="Refresh"
                      aria-label={`Refresh ${rootName}`}
                    >
                      <RefreshCw size={12} />
                    </button>
                    <button
                      className="workspace-root-remove"
                      onClick={() => void removeRoot(root)}
                      title="Remove from Workspace"
                      aria-label={`Remove ${rootName} from workspace`}
                    >
                      <X size={12} />
                    </button>
                  </div>
                  {expanded.has(root) && trees[root]?.map((node) => renderNode(node, 1))}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
