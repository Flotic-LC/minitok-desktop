import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../lib/utils';
import { Button } from './ui/Button';
import { Input } from './ui/Input';

interface MemoryEntry {
  id: string;
  content: string;
  tags: string[];
  scope: 'global' | 'project';
  createdAt: number;
  updatedAt: number;
}

export function KnowledgeBase() {
  const [entries, setEntries] = useState<MemoryEntry[]>([]);
  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [editTags, setEditTags] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newTags, setNewTags] = useState('');
  const [showAdd, setShowAdd] = useState(false);

  const loadEntries = useCallback(async () => {
    const result = await window.minitok?.memory?.list(query || undefined).catch(() => []);
    if (Array.isArray(result)) setEntries(result as MemoryEntry[]);
  }, [query]);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  const handleSearch = useCallback(() => {
    void loadEntries();
  }, [loadEntries]);

  const handleAdd = useCallback(async () => {
    if (!newContent.trim()) return;
    const tags = newTags.split(',').map((t) => t.trim()).filter(Boolean);
    await window.minitok?.memory?.add({ content: newContent.trim(), tags }).catch(() => null);
    setNewContent('');
    setNewTags('');
    setShowAdd(false);
    void loadEntries();
  }, [newContent, newTags, loadEntries]);

  const handleUpdate = useCallback(async () => {
    if (!editingId || !editContent.trim()) return;
    const tags = editTags.split(',').map((t) => t.trim()).filter(Boolean);
    await window.minitok?.memory?.update(editingId, { content: editContent.trim(), tags }).catch(() => null);
    setEditingId(null);
    setEditContent('');
    setEditTags('');
    void loadEntries();
  }, [editingId, editContent, editTags, loadEntries]);

  const handleDelete = useCallback(async (id: string) => {
    await window.minitok?.memory?.remove(id).catch(() => false);
    void loadEntries();
  }, [loadEntries]);

  const startEdit = useCallback((entry: MemoryEntry) => {
    setEditingId(entry.id);
    setEditContent(entry.content);
    setEditTags(entry.tags.join(', '));
  }, []);

  const filtered = tagFilter
    ? entries.filter((e) => e.tags.some((t) => t.toLowerCase().includes(tagFilter.toLowerCase())))
    : entries;

  const allTags = [...new Set(entries.flatMap((e) => e.tags))].sort();

  return (
    <div className="flex h-full gap-4 p-4">
      <div className="w-48 flex-shrink-0 space-y-3 border-r border-separator pr-4">
        <h3 className="text-sm font-semibold text-text-primary">Tags</h3>
        <Input
          placeholder="Filter tags..."
          value={tagFilter}
          onChange={(e) => setTagFilter(e.target.value)}
          className="text-xs"
        />
        <div className="flex flex-wrap gap-1">
          {allTags.map((tag) => (
            <button
              key={tag}
              onClick={() => setTagFilter(tagFilter === tag ? '' : tag)}
              className={cn(
                'rounded-full px-2 py-0.5 text-[10px] transition-colors',
                tagFilter === tag
                  ? 'bg-accent text-white'
                  : 'bg-bg-elevated text-text-secondary hover:bg-accent/20',
              )}
            >
              {tag}
            </button>
          ))}
          {allTags.length === 0 && (
            <p className="text-xs text-text-tertiary">No tags yet</p>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3">
        <div className="flex items-center gap-2">
          <Input
            placeholder="Search memories..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleSearch(); }}
            className="flex-1"
          />
          <Button variant="ghost" size="sm" onClick={handleSearch}>Search</Button>
          <Button variant="primary" size="sm" onClick={() => setShowAdd(!showAdd)}>+ Add</Button>
        </div>

        <AnimatePresence>
          {showAdd && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden rounded-md border border-separator bg-bg-elevated p-3"
            >
              <textarea
                placeholder="Memory content..."
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                className="mb-2 w-full resize-none rounded border border-separator bg-bg-surface p-2 text-sm text-text-primary placeholder:text-text-tertiary focus:border-accent focus:outline-none"
                rows={3}
              />
              <div className="flex items-center gap-2">
                <Input
                  placeholder="Tags (comma-separated)"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                  className="flex-1 text-xs"
                />
                <Button variant="primary" size="sm" onClick={() => void handleAdd()}>Save</Button>
                <Button variant="ghost" size="sm" onClick={() => setShowAdd(false)}>Cancel</Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex-1 space-y-2 overflow-auto">
          {filtered.map((entry) => (
            <motion.div
              key={entry.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-md border border-separator bg-bg-surface p-3"
            >
              {editingId === entry.id ? (
                <div className="space-y-2">
                  <textarea
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    className="w-full resize-none rounded border border-separator bg-bg-elevated p-2 text-sm text-text-primary focus:border-accent focus:outline-none"
                    rows={3}
                  />
                  <div className="flex items-center gap-2">
                    <Input
                      value={editTags}
                      onChange={(e) => setEditTags(e.target.value)}
                      placeholder="Tags"
                      className="flex-1 text-xs"
                    />
                    <Button variant="primary" size="sm" onClick={() => void handleUpdate()}>Save</Button>
                    <Button variant="ghost" size="sm" onClick={() => setEditingId(null)}>Cancel</Button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="mb-1 flex items-start justify-between gap-2">
                    <p className="text-sm whitespace-pre-wrap text-text-primary">{entry.content}</p>
                    <div className="flex flex-shrink-0 gap-1">
                      <Button variant="ghost" size="sm" onClick={() => startEdit(entry)}>Edit</Button>
                      <Button variant="ghost" size="sm" onClick={() => void handleDelete(entry.id)}>Del</Button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {entry.tags.map((tag) => (
                      <span key={tag} className="rounded-full bg-accent/10 px-1.5 py-0.5 text-[10px] text-accent">
                        {tag}
                      </span>
                    ))}
                    <span className="ml-auto text-[10px] text-text-tertiary">
                      {entry.scope} · {new Date(entry.updatedAt).toLocaleDateString()}
                    </span>
                  </div>
                </>
              )}
            </motion.div>
          ))}
          {filtered.length === 0 && (
            <p className="py-8 text-center text-sm text-text-tertiary">
              {query ? 'No matching memories found' : 'No memories yet. Add one to get started.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
