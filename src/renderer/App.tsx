import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from './components/ui/Button';
import { Input } from './components/ui/Input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from './components/ui/Card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from './components/ui/Dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from './components/ui/Sheet';
import { TerminalView } from './components/TerminalView';
import { DynamicIsland } from './components/DynamicIsland';
import { DiscussionRoom } from './components/DiscussionRoom';
import { BrowserPanel } from './components/BrowserPanel';
import { CanvasEditor } from './components/CanvasEditor';
import { KnowledgeBase } from './components/KnowledgeBase';

const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.08, duration: 0.2, ease: 'easeOut' },
  }),
};

export function App() {
  const [version, setVersion] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [discussionOpen, setDiscussionOpen] = useState(false);
  const [browserOpen, setBrowserOpen] = useState(false);
  const [canvasOpen, setCanvasOpen] = useState(false);
  const [knowledgeOpen, setKnowledgeOpen] = useState(false);

  useEffect(() => {
    void window.minitok.app.getVersion().then(setVersion).catch(() => {});
    const splash = document.getElementById('mt-splash');
    if (splash) {
      splash.setAttribute('data-hidden', 'true');
      setTimeout(() => splash.remove(), 160);
    }
  }, []);

  return (
    <div className="flex h-screen flex-col bg-bg-surface text-text-primary">
      <DynamicIsland />
      <header className="flex items-center justify-between border-b border-separator px-6 py-3">
        <motion.h1
          className="text-lg font-semibold"
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.2 }}
        >
          Minitok Desktop
        </motion.h1>
        <div className="flex items-center gap-3">
          <Input
            placeholder="Search..."
            className="w-48"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
          />
          <Button variant="ghost" size="sm" onClick={() => setTerminalOpen((v) => !v)}>
            Terminal
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setDiscussionOpen((v) => !v)}>
            Discuss
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setBrowserOpen((v) => !v)}>
            Browser
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setCanvasOpen((v) => !v)}>
            Canvas
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setKnowledgeOpen((v) => !v)}>
            Knowledge
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setSheetOpen(true)}>
            Panel
          </Button>
          <Button variant="primary" size="sm" onClick={() => setDialogOpen(true)}>
            Action
          </Button>
        </div>
      </header>

      <main className="flex-1 overflow-auto p-6">
        <motion.div
          className="grid gap-6 md:grid-cols-2 lg:grid-cols-3"
          initial="hidden"
          animate="visible"
          variants={{ visible: { transition: { staggerChildren: 0.08 } } }}
        >
          <motion.div variants={fadeUp} custom={0}>
            <Card className="h-full">
              <CardHeader>
                <CardTitle>Design System</CardTitle>
                <CardDescription>Apple HIG benchmark tokens</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <Button variant="default" size="sm">Default</Button>
                  <Button variant="primary" size="sm">Primary</Button>
                  <Button variant="ghost" size="sm">Ghost</Button>
                  <Button variant="destructive" size="sm">Destructive</Button>
                </div>
                <div className="flex gap-2">
                  <Button size="sm">SM</Button>
                  <Button size="md">MD</Button>
                  <Button size="lg">LG</Button>
                </div>
                <Input placeholder="Input field" />
              </CardContent>
            </Card>
          </motion.div>

          <motion.div variants={fadeUp} custom={1}>
            <Card className="h-full">
              <CardHeader>
                <CardTitle>Dark Mode</CardTitle>
                <CardDescription>Auto-switches via prefers-color-scheme</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-text-secondary">
                  OS theme is automatically reflected without manual toggle.
                  Change your system appearance to see tokens update in real time.
                </p>
                <div className="mt-4 grid grid-cols-3 gap-2">
                  <div className="h-8 rounded-sm bg-bg-surface border border-separator" title="surface" />
                  <div className="h-8 rounded-sm bg-bg-elevated border border-separator" title="elevated" />
                  <div className="h-8 rounded-sm bg-accent" title="accent" />
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div variants={fadeUp} custom={2}>
            <Card className="h-full">
              <CardHeader>
                <CardTitle>MCP Integration</CardTitle>
                <CardDescription>Model Context Protocol ready</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-text-secondary">
                  SDK-based client, server, and registry modules in src/main/mcp/.
                </p>
                <div className="mt-4">
                  <Button variant="default" size="sm" onClick={() => setDialogOpen(true)}>
                    Open Dialog
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div variants={fadeUp} custom={3}>
            <Card className="h-full">
              <CardHeader>
                <CardTitle>Typography</CardTitle>
                <CardDescription>SF Pro Text + scale</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-xs text-text-tertiary">Tertiary / XS</p>
                <p className="text-sm text-text-secondary">Secondary / SM</p>
                <p className="text-base text-text-primary">Primary / Base</p>
                <p className="text-lg font-semibold">Semibold / LG</p>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div variants={fadeUp} custom={4}>
            <Card className="h-full">
              <CardHeader>
                <CardTitle>Radius Tokens</CardTitle>
                <CardDescription>Apple 8/12/16/20px</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-3">
                <div className="h-12 w-12 bg-accent/20 border border-accent rounded-sm flex items-center justify-center text-xs">SM</div>
                <div className="h-12 w-12 bg-accent/20 border border-accent rounded-md flex items-center justify-center text-xs">MD</div>
                <div className="h-12 w-12 bg-accent/20 border border-accent rounded-lg flex items-center justify-center text-xs">LG</div>
                <div className="h-12 w-12 bg-accent/20 border border-accent rounded-xl flex items-center justify-center text-xs">XL</div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div variants={fadeUp} custom={5}>
            <Card className="h-full">
              <CardHeader>
                <CardTitle>Shadows</CardTitle>
                <CardDescription>macOS system elevation</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-4">
                <div className="h-16 w-16 rounded-md bg-bg-surface shadow-card flex items-center justify-center text-xs text-text-secondary">Card</div>
                <div className="h-16 w-16 rounded-md bg-bg-surface shadow-popover flex items-center justify-center text-xs text-text-secondary">Popover</div>
                <div className="h-16 w-16 rounded-md bg-bg-surface shadow-modal flex items-center justify-center text-xs text-text-secondary">Modal</div>
              </CardContent>
            </Card>
          </motion.div>
        </motion.div>
      </main>

      {terminalOpen && (
        <div className="h-64 border-t border-separator">
          <TerminalView />
        </div>
      )}

      {discussionOpen && (
        <div className="h-96 border-t border-separator">
          <DiscussionRoom />
        </div>
      )}
      {browserOpen && (
        <div className="h-96 border-t border-separator">
          <BrowserPanel />
        </div>
      )}
      {canvasOpen && (
        <div className="h-[32rem] border-t border-separator">
          <CanvasEditor />
        </div>
      )}
      {knowledgeOpen && (
        <div className="h-[32rem] border-t border-separator">
          <KnowledgeBase />
        </div>
      )}

      <footer className="flex items-center justify-between border-t border-separator px-6 py-2 text-xs text-text-secondary">
        <span>v{version || '0.1.0'}</span>
        <span>Ready</span>
      </footer>

      <AnimatePresence>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent role="dialog" aria-modal="true">
            <DialogHeader>
              <DialogTitle>Confirm Action</DialogTitle>
              <DialogDescription>
                This dialog uses framer-motion for entry animation and follows Apple HIG spacing.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button variant="primary" onClick={() => setDialogOpen(false)}>Confirm</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </AnimatePresence>

      <AnimatePresence>
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen} side="right">
          <SheetContent>
            <SheetHeader>
              <SheetTitle>Side Panel</SheetTitle>
              <SheetDescription>
                Slide-over sheet with backdrop dismiss.
              </SheetDescription>
            </SheetHeader>
            <div className="p-6 space-y-3">
              <Input placeholder="Filter..." />
              <Button variant="default" className="w-full">Apply</Button>
            </div>
          </SheetContent>
        </Sheet>
      </AnimatePresence>
    </div>
  );
}
