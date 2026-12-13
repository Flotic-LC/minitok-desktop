# Minitok Desktop v0.1.0

**First public release** — A free, local-first AI development workbench inspired by Qoder.

## Highlights

### 🎨 Apple-Inspired Design
- SF Pro typography with iOS system colors
- Spring animations and generous corner radii
- Custom `minitok-dark` Monaco theme
- `</>` geometric brand icon with blue-to-purple gradient

### 🤖 AI-Powered Development
- **Chat**: Plain conversation with Ollama backend
- **Agent**: Autonomous mode with file read/write, search, command execution
- **Skills**: Type `/skill-name` to activate specialized workflows
- **Memory**: Long-term context that persists across sessions

### 🛠️ Complete Workbench
- File explorer with multi-root workspace support
- Monaco editor with diff view and hunk-level Git operations
- Integrated terminal with Apple ANSI color palette
- Git panel with branch management, commit generation, checkpoints, worktrees
- In-app browser with security guards
- Document preview (PDF, DOCX, XLSX, PPTX)

### 📱 Mobile Pairing
Start a local server and view workspace status on your phone. Token-gated for security.

### 🧩 Extensibility
- Plugin folders with hooks, MCP servers, and commands
- User and workspace skills directories
- MCP extension management UI

## Installation

1. Download `Minitok Desktop Setup 0.1.0.exe`
2. Run the installer (NSIS one-click)
3. Launch from Start Menu or Desktop shortcut

## Checksums

| File | SHA-256 |
|------|---------|
| `Minitok Desktop Setup 0.1.0.exe` | `1a283b0a8ee0f6d4898f5d0fb73af458d0c761777b881832d5ea9b9b6eb908df` |

## Requirements

- **OS**: Windows 10/11 (x64)
- **Ollama**: Required for AI features (https://ollama.ai)
- **Git**: Required for source control features

## Known Limitations

- No auto-update mechanism (manual download required for upgrades)
- Ollama must be running locally or accessible via `MINITOK_OLLAMA_URL`
- STT requires external whisper.cpp or OpenAI-compatible server
- No macOS/Linux installers yet (AppImage config present but untested)

## Checksums

```
SHA256: c3987951a7c8370863f3cc30a15551f00a383d7c1b2ce3e25a282facc965a3f2
File:   Minitok Desktop Setup 0.1.0.exe
Size:   131 MB
```

## What's Next

- [ ] Auto-update mechanism
- [ ] Command palette (Ctrl+Shift+P)
- [ ] Keyboard shortcuts overlay
- [ ] Agent session persistence
- [ ] macOS DMG and Linux AppImage builds
- [ ] Playwright E2E test suite

---

**Full Changelog**: [CHANGELOG.md](./CHANGELOG.md)
