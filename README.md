# AntNess — Multi-AI Colony Harness

**AntNess** coordinates your subscribed AIs (Claude Pro, ChatGPT Plus, Gemini Pro, Perplexity, GitHub Copilot, Ollama) like an organized ant colony: specialized agents follow your shared rules, plan, build, critique, and hand off work inside one unified harness — with zero extra API keys required.

## Core Architecture

- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS v4 (`src/`)
- **Backend / Dev Bridge**: Express (`server.ts`, port `3000`) with Vite middleware in dev and static `dist/` serving in production
- **Persistence**: `localStorage` for chats, projects, skills, connectors, plans, and run history (ready to swap to Supabase / SQLite / Postgres when extending locally)

## Key Modules

| Path | Responsibility |
| --- | --- |
| `src/App.tsx` | Workspace shell state, project/chat CRUD, live automation status polling |
| `src/components/SidebarNav.tsx` | Left sidebar: New Chat, New Project, Skills, Connectors, collapsible per-project Progress Flow & inline progress pill |
| `src/components/ProjectWorkspaceView.tsx` | Project workspace tabs: Review Board, Workflow & Agents, Project Beta Knowledge & Artifacts, Run History |
| `src/components/ReviewBoardWorkspace.tsx` | Chat-first Review Board, mode-driven auto-switching agents, Lead Planning Threads, Nuphos choice/test confirmation cards |
| `src/components/ChatWorkspace.tsx` | Multimodal chat (photo, file, link), Skills/Connectors context drawer, automation-first live dispatch + inline Manual Backup fallback, 1-click Save to Artifacts |
| `src/components/LiveActivityVisual.tsx` | Interactive Workflow Mindmap editor (Sequential, Parallel Council, Debate, Router), embedded AI model cards, click-to-edit Agent Node Inspector |
| `src/components/ExportManifestModal.tsx` | Auto Bridge live detection matrix + downloads for `antness-runner.mjs` & Chrome MV3 Auto-Fill Extension (`antness-chrome-extension.zip`) |
| `src/lib/automationBridge.ts` | Live transport detection, Local CLI & Chrome Extension dispatch, in-browser PKZIP generator for the MV3 Chrome extension |
| `src/lib/workspaceLogic.ts` | Prompt compilation, GitHub Skill URL parser, Project Beta context assembly, mode-driven auto-switching & task advancement |
| `src/lib/harnessEngine.ts` | Topology planner, handoff packet builder, standalone `antness-runner.mjs` CLI daemon generator |
| `server.ts` | Secure allowlisted `/api/automation/status` and `/api/automation/cli-exec` endpoints (uses `execFile`, no shell injection) |

## Local Development (Antigravity Handoff)

```bash
npm install
npm run dev       # Starts Express + Vite on http://localhost:3000
npm run lint      # TypeScript type-check (tsc --noEmit)
npm run build     # Production build -> dist/
```

### Run Unit Tests

```bash
npx tsx --test src/lib/*.test.ts
```

### Automation Channels (Zero API Keys)

1. **Local CLI Auto-Relay**: Sign in once with your consumer subscription CLI (`claude login`, `codex login`, `gemini auth`) and run `npm run dev` locally — or run `node antness-runner.mjs --serve` on `127.0.0.1:4177`.
2. **Chrome Extension (Auto-Fill)**: Click **Auto Bridge → Chrome Extension** in the header, download `antness-chrome-extension.zip`, unzip, and load unpacked at `chrome://extensions`.
3. **Inline Manual Backup**: If neither automated bridge is detected for a provider, AntNess falls back to a clean inline backup card inside the chat stream.

## Suggested Next Steps in Antigravity

- Connect real GitHub / Supabase / Canva OAuth or MCP tool execution in `src/components/ConnectorsView.tsx` and `server.ts`.
- Add persistent database storage (Supabase or local SQLite) to replace `localStorage` keys in `src/App.tsx`.
- Expand `server.ts` `/api/automation/cli-exec` with streaming SSE tokens for real-time CLI output in `ChatWorkspace.tsx`.
