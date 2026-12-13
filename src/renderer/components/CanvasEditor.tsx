import { useState, useRef, useCallback, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Button } from './ui/Button';
import { cn } from '../lib/utils';

interface CanvasNode {
  id: string;
  x: number;
  y: number;
  label: string;
  width: number;
  height: number;
}

interface CanvasEdge {
  id: string;
  from: string;
  to: string;
}

interface CanvasData {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}

const GRID_SIZE = 20;

function snapToGrid(v: number): number {
  return Math.round(v / GRID_SIZE) * GRID_SIZE;
}

export function CanvasEditor() {
  const [nodes, setNodes] = useState<CanvasNode[]>([
    { id: 'n1', x: 100, y: 100, label: 'Start', width: 120, height: 60 },
    { id: 'n2', x: 300, y: 200, label: 'Process', width: 120, height: 60 },
  ]);
  const [edges, setEdges] = useState<CanvasEdge[]>([
    { id: 'e1', from: 'n1', to: 'n2' },
  ]);
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragStart = useRef<{ x: number; y: number; nodeX: number; nodeY: number } | null>(null);

  const addNode = useCallback(() => {
    const id = `n${Date.now()}`;
    setNodes((prev) => [
      ...prev,
      { id, x: snapToGrid(200 - pan.x / zoom), y: snapToGrid(200 - pan.y / zoom), label: `Node ${prev.length + 1}`, width: 120, height: 60 },
    ]);
  }, [pan, zoom]);

  const handleMouseDown = useCallback((nodeId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedNode(nodeId);
    setDragging(nodeId);
    const node = nodes.find((n) => n.id === nodeId);
    if (node) {
      dragStart.current = { x: e.clientX, y: e.clientY, nodeX: node.x, nodeY: node.y };
    }
  }, [nodes]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (dragging && dragStart.current) {
      const dx = (e.clientX - dragStart.current.x) / zoom;
      const dy = (e.clientY - dragStart.current.y) / zoom;
      setNodes((prev) =>
        prev.map((n) =>
          n.id === dragging
            ? { ...n, x: snapToGrid(dragStart.current!.nodeX + dx), y: snapToGrid(dragStart.current!.nodeY + dy) }
            : n,
        ),
      );
    }
  }, [dragging, zoom]);

  const handleMouseUp = useCallback(() => {
    setDragging(null);
    dragStart.current = null;
  }, []);

  const exportJson = useCallback(() => {
    const data: CanvasData = { nodes, edges };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'canvas.json';
    a.click();
    URL.revokeObjectURL(url);
  }, [nodes, edges]);

  const importJson = useCallback(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const data = JSON.parse(ev.target?.result as string) as CanvasData;
          if (Array.isArray(data.nodes)) setNodes(data.nodes);
          if (Array.isArray(data.edges)) setEdges(data.edges);
        } catch { /* ignore parse errors */ }
      };
      reader.readAsText(file);
    };
    input.click();
  }, []);

  const getEdgePath = useCallback((edge: CanvasEdge) => {
    const from = nodes.find((n) => n.id === edge.from);
    const to = nodes.find((n) => n.id === edge.to);
    if (!from || !to) return '';
    const x1 = from.x + from.width / 2;
    const y1 = from.y + from.height / 2;
    const x2 = to.x + to.width / 2;
    const y2 = to.y + to.height / 2;
    return `M ${x1} ${y1} L ${x2} ${y2}`;
  }, [nodes]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-separator px-4 py-2">
        <Button variant="ghost" size="sm" onClick={addNode}>+ Node</Button>
        <Button variant="ghost" size="sm" onClick={exportJson}>Export JSON</Button>
        <Button variant="ghost" size="sm" onClick={importJson}>Import JSON</Button>
        <div className="ml-auto flex items-center gap-2 text-xs text-text-secondary">
          <button onClick={() => setZoom((z) => Math.max(0.25, z - 0.1))} className="px-2 hover:text-text-primary">-</button>
          <span>{Math.round(zoom * 100)}%</span>
          <button onClick={() => setZoom((z) => Math.min(3, z + 0.1))} className="px-2 hover:text-text-primary">+</button>
        </div>
      </div>

      <div
        className="relative flex-1 overflow-hidden bg-bg-elevated"
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        <svg
          ref={svgRef}
          className="h-full w-full"
          style={{ cursor: dragging ? 'grabbing' : 'default' }}
        >
          <defs>
            <pattern id="grid" width={GRID_SIZE * zoom} height={GRID_SIZE * zoom} patternUnits="userSpaceOnUse">
              <path d={`M ${GRID_SIZE * zoom} 0 L 0 0 0 ${GRID_SIZE * zoom}`} fill="none" stroke="currentColor" strokeWidth="0.5" className="text-separator opacity-30" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#grid)" />
          <g transform={`translate(${pan.x},${pan.y}) scale(${zoom})`}>
            {edges.map((edge) => (
              <path key={edge.id} d={getEdgePath(edge)} stroke="currentColor" strokeWidth="2" fill="none" className="text-accent" />
            ))}
            {nodes.map((node) => (
              <g
                key={node.id}
                transform={`translate(${node.x},${node.y})`}
                onMouseDown={(e) => handleMouseDown(node.id, e)}
                style={{ cursor: 'grab' }}
              >
                <rect
                  width={node.width}
                  height={node.height}
                  rx="8"
                  className={cn(
                    'fill-bg-surface stroke-separator stroke-[1.5]',
                    selectedNode === node.id && 'stroke-accent stroke-2',
                  )}
                />
                <text
                  x={node.width / 2}
                  y={node.height / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="fill-text-primary text-xs font-medium select-none"
                >
                  {node.label}
                </text>
              </g>
            ))}
          </g>
        </svg>
      </div>
    </div>
  );
}