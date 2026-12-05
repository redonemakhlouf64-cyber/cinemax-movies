# AGENT 4 — model and tool orchestration

Updated: 2026-12-05

## 1. OpenCode environment actually inspected

| Item | Observed value |
| --- | --- |
| OpenCode CLI | `opencode vv2.0.32-android-termux.1` |
| Model IDs listed | 395 across 5 provider namespaces |
| Provider namespaces | `openrouter` (354), `google` (23), `opencode` (12), `ai-router` (5), `9router` (1) |
| Credentials stored | `AI-ROUTER`, `browser-run`, `cloudflare` (2 entries), `Google`, `OpenRouter`, `sentry`, `supabase` |
| MCP connected | `browser-run`, `cloudflare`, `context7`, `sentry`, `supabase` |
| MCP unavailable | `github` needs authentication; `playwright` MCP exited with code 1 |
| Skills present | 25 in `~/.config/opencode/skills`, including Cloudflare, frameworks, security, web-perf, unslop |

**Do not claim all 395 models are usable.** Listing a model ID does not prove
the provider is authenticated, funded, or reachable. Only the providers listed
above have stored credentials in this environment.

## 2. Roles used in this cycle

| Role | Worker | Work |
| --- | --- | --- |
| Coordinator / implementation | Current session (`opencode/deepseek-v4.1-flash-free`) | Repository audit, content-visibility fix, gitignore, release records |
| Independent review | `general` subagent | Read-only review of the main worktree’s uncommitted playback/data diff |
| Verification | Local Node 22 + Chromium via Playwright | Typecheck, lint, 60 unit tests, 52/52 browser checks, a11y, perf |
| Data / research | Existing Agent 2 and Agent 3 sessions | Playback modules, portrait pruning, series/subtitle discovery |

No model was given permission to publish independently. This session remains
the release coordinator.

## 3. Tool results

- `gh` 2.106.0 is authenticated as `redonemakhlouf64-cyber` with `repo`,
  `workflow`, `read:org` and `gist` scopes. GitHub GraphQL timed out once during
  inspection; the REST-backed `gh run list` succeeded.
- `wrangler` fails on Android arm64 because `workerd` has no supported binary.
  `cf` 1.0.0-rc.6 is installed. Neither is required for CINEMAX.
- Local Chromium through the project’s helper is the working browser path. The
  Playwright MCP server is not usable, so the project’s own `playwright-core`
  helper was used.

## 4. Coordination boundary

The main worktree was being modified by another session during this cycle. The
following were treated as owned by that session and were **not** committed on
this branch:

- `src/services/playback/*`
- `src/components/player/VideoPlayer.tsx` and `.module.css`
- `public/data/people/*` and `data-sources/portrait-health.json`
- `scripts/agent2-*.mjs`, `scripts/verify-portrait-*.mjs`
- Agent 2 research under `data-sources/agent2/`

The `cinemax-agent3` worktree also has uncommitted subtitle/player work. It was
left untouched.
