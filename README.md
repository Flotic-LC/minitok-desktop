# minitok

AI development workbench for desktop. Open-source, fully local, and free.

## Features

- **Multi-provider inference**: BYO API key, local Ollama, or self-hosted proxy — all via OpenAI-compatible API
- **Approval gate**: safe/guarded/critical risk classification with pre-execution approval dialog
- **Evolution knowledge**: agent learns from past successes and failures across sessions
- **Native design language**: micro-interactions, spring animations, dark/light mode
- **i18n**: Korean/English with Pretendard font
- **Auto-updater**: electron-updater with GitHub Releases channel (lazy-loaded)
- **Skill system**: `.skill`/`.zip` archive install, `/command` picker
- **Workspace tools**: file explorer, Monaco editor, xterm terminal, git integration
- **Agent mode**: autonomous coding agent with tool execution, sub-agent delegation, code review
- **Memory**: durable preferences and project facts with relevance search
- **Hooks**: lifecycle commands on agent/tool events
- **Voice input**: 16kHz WAV STT via whisper.cpp or OpenAI-compatible endpoint
- **Goals scheduler**: croner-based recurring task execution
- **Plugin system**: skills dirs, hooks, MCP servers, commands
- **MCP client/server**: Model Context Protocol registry
- **Mobile relay**: LAN pairing server for phone dashboard access
- **Document viewer**: PDF, DOCX, XLSX, PPTX
- **Archives**: workspace snapshot creation and restoration
- **Discussions**: local discussion threads
- **Desktop pet & Dynamic Island**: status indicators (opt-in)

## Architecture

```
src/
├── main/           # Electron main process
│   ├── boot.ts     # 2-stage boot: single-instance lock + env whitelist
│   ├── main.ts     # Window creation, IPC registration
│   ├── inference/  # OpenAI-compatible streaming client + proxy support
│   ├── policy.ts   # Risk classification (safe/guarded/critical)
│   ├── evolution.ts # Success/failure knowledge store
│   ├── keychain.ts # OS keychain (keytar) + AES-256-CBC fallback
│   ├── updater.ts  # Lazy-loaded electron-updater wrapper
│   └── ...         # goals, hooks, memory, skills, plugins, etc.
├── preload/        # Context bridge (IPC + keychain + updater)
├── renderer/       # React 19 + Vite 6 + Tailwind 4
│   ├── components/ # Workbench panels, UI primitives
│   ├── styles/     # Design tokens
│   └── locales/    # ko/en i18n JSON
└── shared/         # Types, IPC channels
```

## Prerequisites

- Node.js 22+
- Electron 43.x
- Ollama (for local inference) or API key (for BYO/proxy)

## Development

```bash
npm install
npm run dev          # Start main + renderer in watch mode
npm run build        # Production build
npm start            # Launch packaged app
```

## Build

```bash
npm run dist         # Build installer (nsis/dmg/AppImage)
```

Output goes to `release/` directory.

## Configuration

Settings are stored in `userData/settings.json`. API keys are saved to OS keychain via `keytar` (with AES-256-CBC encrypted file fallback).

### Inference Providers

| Mode | Description | Cost |
|------|-------------|------|
| `local` | Ollama at `http://127.0.0.1:11434` | Free (local hardware) |
| `byo` | Bring-your-own API key (OpenRouter, OpenAI, etc.) | User pays |
| `proxy` | Self-hosted relay server | Operator pays |

### Environment Variables

- `MINITOK_OLLAMA_URL` — Override local Ollama URL
- `HTTPS_PROXY` / `HTTP_PROXY` / `ALL_PROXY` — Corporate proxy support (auto-detected by inference client)

## License

Copyright (c) 2026 Flotic LC. All rights reserved. Proprietary commercial software — see [LICENSE](LICENSE).
