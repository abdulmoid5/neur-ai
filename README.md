# Neur

A local-first AI chat assistant for the desktop. Neur is a [Tauri 2](https://tauri.app) app (React 19 + TypeScript front end, Rust back end) that talks to an LLM server running on your own machine. Conversations are stored in a local SQLite database, and nothing leaves your computer except the web searches you opt into.

> **Platform:** developed and tested on macOS (Apple Silicon). Biometric unlock, the Spotlight-style overlay's always-on-top behaviour, and the default MLX model server are macOS-specific. See [Platform notes](#platform-notes).

## Features

**Chat**
- Streaming responses with a live tokens-per-second indicator
- Conversation branching: edit a previous message or fork from any point
- Folders and tags to organise conversations
- Full-text search across every conversation (`Cmd/Ctrl+Shift+F`)
- Personas (custom system prompts) and prompt templates (`Cmd/Ctrl+T`)
- Export a conversation to Markdown, HTML, PDF or CSV, or batch-export many as a zip

**Intelligence**
- Web search / RAG with DuckDuckGo (no key), Brave (API key), or a self-hosted SearXNG
- Built-in tools the model can call: `calculator`, `datetime`, `convert` (units), `random`
- Document ingestion: attach PDFs and plain-text files (txt, md, csv, json, ...) to a chat
- Context-window management per model

**Desktop integration**
- Spotlight-style quick-ask overlay on a global hotkey (`Cmd/Ctrl+Shift+Space`)
- Menu-bar / tray icon with Open, New Chat, Spotlight and Quit
- Closing the window hides it to the tray; use the tray's **Quit Neur** to exit
- Optional Touch ID / device-passcode unlock on macOS
- Command palette (`Cmd/Ctrl+K`)

## Prerequisites

| Tool | Version | Notes |
| --- | --- | --- |
| [Node.js](https://nodejs.org) | 20+ | Developed on Node 22 |
| [pnpm](https://pnpm.io) | any recent | The Tauri config runs `pnpm dev` / `pnpm build` |
| [Rust](https://rustup.rs) | 1.77.2+ | Plus the [Tauri system dependencies](https://tauri.app/start/prerequisites/) for your OS |
| An LLM server | see below | Neur does not bundle a model |

### An LLM server

Neur connects to a local server at **`http://localhost:8090`** by default. It supports two API styles:

- **OpenAI-compatible** (`/v1/models`, `/v1/chat/completions`): used automatically when the endpoint contains `8080`, `8090` or `/v1`. This is the path the app is tuned for, e.g. [`mlx_lm.server`](https://github.com/ml-explore/mlx-lm).
- **Ollama** (`/api/tags`, ...): used for any other endpoint.

The model catalogue in `src/lib/models.ts` is written in Ollama model IDs (`mistral:7b`, `llama3.1:8b`, `gemma3:4b`, `phi4:14b`, `qwen2.5:14b`, ...) and surfaces them under friendly names such as "Neur General".

## Quick start

```bash
git clone <this-repo> neur-ai
cd neur-ai
pnpm install

# 1. Start an LLM server on port 8090 (see "Running a model" below), then:
pnpm tauri dev
```

The first run compiles the Rust back end, so expect a few minutes. After that, hot reload is fast.

### Running a model

**Option A: let Neur start it (macOS, Apple Silicon).** On launch, if nothing is listening on port 8090, the app tries to run:

```bash
source ~/.venv/mlx/bin/activate && \
  mlx_lm.server --model mlx-community/Qwen2.5-14B-Instruct-4bit --port 8090
```

This only works if you have created that virtualenv with `mlx-lm` installed:

```bash
python3 -m venv ~/.venv/mlx
~/.venv/mlx/bin/pip install mlx-lm
```

The first request downloads the model (several GB). Failures are silent (output is discarded), so if Neur shows no models, start the server yourself and read its logs.

**Option B: start it yourself.** Run any OpenAI-compatible server on port 8090, or point Neur at a different server under **Settings → AI Server Endpoint**.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm tauri dev` | Run the full desktop app with hot reload |
| `pnpm dev` | Front end only, in a browser at `localhost:5173` (Tauri APIs such as SQLite, file access and search will not work) |
| `pnpm build` | Type-check (`tsc`) and build the front end into `dist/` |
| `pnpm tauri build` | Produce a distributable app bundle |
| `pnpm preview` | Preview the built front end |

There is currently no test or lint script.

## Configuration

Everything is configured in the app under **Settings** (`Cmd/Ctrl+,`):

| Setting | Default | Purpose |
| --- | --- | --- |
| AI Server Endpoint | `http://localhost:8090` | Address of your LLM server |
| Search provider | DuckDuckGo | `duckduckgo`, `brave`, or `searxng` |
| Brave API key | none | Required only for Brave ([get a free key](https://brave.com/search/api)) |
| SearXNG endpoint | `http://localhost:8888` | Required only for SearXNG |

Settings are stored in the local database / `localStorage`; there are no `.env` files.

### Web search is outbound

The app's HTTP permissions (`src-tauri/capabilities/default.json`) allow requests only to DuckDuckGo, the Brave Search API, and `localhost` / `127.0.0.1`. If you host your LLM or SearXNG elsewhere, add its URL to that allow-list.

## Keyboard shortcuts

`Cmd` on macOS, `Ctrl` elsewhere.

| Shortcut | Action |
| --- | --- |
| `Cmd+Shift+Space` | Toggle the Spotlight overlay (works system-wide) |
| `Cmd+K` | Command palette |
| `Cmd+N` | New conversation |
| `Cmd+T` | Template picker |
| `Cmd+Shift+F` | Search all conversations |
| `Cmd+,` | Settings |
| `/` | Focus the message box (when not typing) |
| `Esc` | Close the top overlay, or stop a streaming response |

## Project layout

```
src/                    React front end
  pages/                Chat, Models, Personas, Templates, Settings, Auth screens
  components/           UI (command palette, search, export dialog, spotlight, ...)
  stores/               Zustand state (chat, models, personas, templates, UI, folders/tags)
  lib/                  LLM client, tools, web search, export, database access
  spotlight.tsx         Entry point for the Spotlight overlay window
src-tauri/              Rust back end
  src/lib.rs            App setup: plugins, tray, global shortcut, windows
  src/search.rs         Web search + page-text extraction
  src/documents.rs      PDF and text extraction
  src/auth.rs           First-launch flag and macOS biometric unlock
  migrations/           SQLite schema (001-005)
  capabilities/         Tauri permission allow-list
```

## Data and privacy

- Conversations, messages, personas, templates, folders, tags and ingested documents live in a local SQLite database (`neur.db`) in the app's data directory (`~/Library/Application Support/com.neur.app/` on macOS).
- The model runs locally. The only outbound traffic is web search (and the pages it fetches), and only when search is triggered, either by a live-data keyword in your message or an explicit "search for ..." request.

## Platform notes

- **Biometric unlock** shells out to `swift` to call macOS LocalAuthentication, so it needs the Xcode command-line tools. On other platforms it is unavailable.
- **`launch-neur.sh` and `Neur Launcher.app`** are a macOS convenience launcher. The script is hard-coded to `cd "$HOME/projects/neur"`, so edit that path if your checkout is named differently (this repo is `neur-ai`).
- The bundle identifier is `com.neur.app`.

## Contributing

Work is tracked as numbered features and merged via pull requests (see `git log`). Branch from `main`, keep commits scoped to one feature, and run `pnpm build` before opening a PR so type errors are caught.
