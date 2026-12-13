# Changelog

All notable changes to Minitok Desktop.

## [0.1.0] - 2026-12-13

### Architecture
- 2-stage boot: lightweight `boot.ts` (single-instance lock, startup env whitelist) → dynamic `main.ts` import
- Startup environment whitelist: 64KB cap, forbidden names (TOKEN/SECRET/NODE_OPTIONS/LD_PRELOAD/DYLD_*), NUL rejection
- Apple HIG splash screen: 3-layer logo animation (72px, breathe + sweep), prefers-reduced-motion support
- `proper-lockfile` single-instance guard with stale detection (30s) and retry logic

### Inference
- OpenAI-compatible unified inference abstraction (BYO key / local Ollama / server proxy)
- `streamChatCompletions` SSE parser with tool_calls accumulation
- Multi-provider settings schema with legacy `ollamaUrl` migration
- API key storage via OS keychain (`keytar`) with AES-256-CBC encrypted file fallback
- `undici` + `socks` proxy support (auto-detects HTTPS_PROXY/HTTP_PROXY/ALL_PROXY)
- `OllamaModelInfo` → `ModelInfo` rename (provider-agnostic)

### Approval Gate
- Risk classification: safe (read-only) / guarded (file mutation) / critical (deploy/push/delete)
- Pre-execution approval dialog with Deny / Always Allow / Approve actions
- Failure analysis: retry (transient errors) / rollback (checkpoint available) / manual (permission errors)
- Evolution knowledge: success/failure recording (200-entry cap), injected into system prompt

### Features
- i18n: Korean/English with `i18next` + `react-i18next`, system language auto-detection
- Font: `@fontsource/pretendard` (400/500/600) bundled locally
- Auto-updater: `electron-updater` with check/download/install IPC and renderer events
- Skill archive install: `.zip`/`.skill` extraction via `fflate` into userData/skills
- Croner goal scheduler: `scheduleGoal`/`unscheduleGoal` with auto-unsubscribe on pause/done
- Virtualized chat scroll: `@tanstack/react-virtual` with dynamic height measurement
- Workspace tools: list_dir, read_file, write_file, search_files, run_command, delegate_task, delegate_team, review_changes, open_browser
- Monaco editor with file explorer sidebar
- xterm.js terminal integration (node-pty)
- Git operations: status, diff, stage, unstage, commit, branches, checkout, hunks, checkpoints, worktrees
- Memory system: global/project scoped durable preferences with relevance search
- Hooks system: tool-before/tool-after/agent-start/agent-end lifecycle commands
- Voice input: 16kHz WAV STT via whisper.cpp or OpenAI-compatible endpoint
- Dynamic Island status indicator with agent state
- Desktop pet companion (opt-in)
- Companion activity feed (opt-in)
- Quick Note overlay (Ctrl+Alt+N)
- Command palette and keyboard shortcuts
- Skills discovery and execution with `/skill-name` picker
- Plugin system: skills dirs, hooks, MCP servers, commands
- Archive and restore workspace snapshots (.gitignore aware)
- Mobile relay server with token auth
- Discussion threads
- In-app browser panel
- Document viewer: PDF, DOCX, XLSX, PPTX
- MCP client/server registry
- Collaboration peer-relay for local multi-session orchestration
- Self-test suite (--selftest flag)

### Design
- Apple HIG design tokens: surface/elevated/separator/accent/text colors, radius scale, shadow elevation
- Micro-interactions: button press scale(0.92), spring animations (stiffness 300, damping 28)
- Chat message slide-up entrance animation
- Settings section hover border-color shift + subtle shadow elevation
- Dark/light mode via `prefers-color-scheme`
- Typography hierarchy: 13px base, Pretendard primary font family

### Dependencies
- electron 43.x, react 19, vite 6, tailwindcss 4, typescript 5.8
- framer-motion 15, lucide-react, zod, ws
- @modelcontextprotocol/sdk, monaco-editor, @xterm/xterm
- pdfjs-dist, mammoth, exceljs, jszip
- i18next, react-i18next, @fontsource/pretendard
- keytar, electron-updater, fflate, yauzl, yazl
- yaml, jsonc-parser, ignore, croner, proper-lockfile
- @tanstack/react-virtual, undici, socks, pac-resolver
