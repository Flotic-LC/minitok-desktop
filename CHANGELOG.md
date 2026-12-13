# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-12

### Added
- **Core Workbench**: File explorer, editor, terminal, search, Git integration
- **AI Features**: Chat panel with Ollama backend, autonomous agent mode with tool execution
- **Skills System**: User and workspace skills with `/command` syntax
- **Memory**: Long-term memory storage with relevance-based retrieval
- **Goals**: Task tracking with auto-run capability
- **Issues**: Bug/feature tracking with labels and priorities
- **Plugins**: External plugin folder support with hooks and MCP servers
- **Browser**: In-app browser with URL normalization and security guards
- **Archives**: Workspace snapshot creation and restoration
- **Discussions**: Local discussion threads with message history
- **Mobile**: LAN pairing server for phone dashboard access
- **Agent Team**: Parallel sub-agent delegation (2-4 members)
- **Code Review**: Heuristic diff review tool
- **Document Preview**: PDF, DOCX, XLSX, PPTX support
- **Voice Input**: STT integration (whisper.cpp / OpenAI-compatible)
- **Desktop Pet & Dynamic Island**: Status indicators with Apple-style animations
- **Apple Design System**: SF Pro typography, iOS color palette, spring animations
- **Custom Monaco Theme**: `minitok-dark` with Apple ANSI colors
- **xterm Theme**: 16-color Apple palette with `#0a84ff` cursor
- **Branding**: `</>` geometric icon with blue-to-purple gradient

### Security
- WebView sandbox with `will-attach-webview` guard
- `javascript:` and `file://` URL blocking in browser panel
- `git push` blocked in agent tool execution
- Token-gated mobile LAN server
- Permission request handler allowing only `media`

### Performance
- Vite manual chunks: monaco/xterm/pdf/docs/react/vendor split
- Lazy view rendering (visited set pattern)
- Apple design tokens with `prefers-reduced-motion` support

### Build
- Electron 35 + React 19 + TypeScript 5.8
- NSIS installer for Windows (131MB)
- asar packaging with node-pty unpacked
- Zero trading modules in shipped bundle
