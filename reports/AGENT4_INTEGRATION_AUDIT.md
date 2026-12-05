# AGENT 4 — integration audit

Updated: 2026-12-05
Scope: current branch plus the uncommitted main-worktree work reviewed read-only.

## 1. Branch changes

| File | Change | Risk | Verdict |
| --- | --- | --- | --- |
| `src/styles/global.css` | `content-visibility: auto` + intrinsic size on `.section` | Low; progressive enhancement | ACCEPT |
| `.gitignore` | Ignore generated audit/Playwright output | None | ACCEPT |
| `reports/AGENT4_*` | Execution records | None | ACCEPT |

No data, authentication, playback source, external media, or secret was added
by this branch.

## 2. Main-worktree work reviewed, not integrated here

### Playback integration

Files: `src/components/player/VideoPlayer.tsx`,
`src/components/player/VideoPlayer.module.css`, `src/services/playback/*`.

Observed behavior:

- Resolution is read from the actual `HTMLVideoElement` dimensions, not the
  publisher label; the UI marks it as measured.
- Subtitle tracks are filtered to verified VTT; invalid VTT is rejected.
- Resume only applies after the documented threshold; Start Over removes the
  progress entry.
- Progress writes are throttled; pause/ended write explicitly.
- The player still does not show a quality menu, because the catalogue has no
  multi-rendition source.

Local evidence from the main worktree: typecheck pass, lint 0 errors, 60/60
unit tests, 52/52 browser checks, a11y 17/17, build pass.

**Status:** REVIEW_REQUIRED. It must be committed by its owner or handed over
explicitly before release.

### Portrait pruning

Files: `data-sources/portrait-health.json`, `public/data/people/*`,
`scripts/import-movies.mjs`, `scripts/verify-portrait-urls.mjs`.

Observed behavior:

- 17,143 distinct portrait URLs probed.
- 14,463 returned 404 and were removed from people packs.
- 2,680 returned 200 and were preserved.
- Sampled dead URLs return 404 on both HEAD and GET; sampled live URLs return
  200/206.
- Person records keep id, name, department, roles, provenance.

**Status:** REVIEW_REQUIRED. The high dead rate is consistent with an old TMDB
snapshot, but the owner should confirm the health map was generated on a healthy
network before merging.

### Agent 3 worktree

Uncommitted `VideoPlayer.tsx`, `src/services/streaming/types.ts`, subtitle
service and series-discovery files exist in `cinemax-agent3`. Not reviewed or
merged here.

## 3. Security and rights checks

- No secret was read, printed, added, rotated or committed.
- No scraping, DRM bypass, cookie impersonation, or synthetic session was used.
- No new playback URL was introduced on this branch.
- No unlicensed media or subtitle file was added.
- Cloudflare is not in the critical path.
- The data prune only removes dead image URLs; it does not invent replacements.

## 4. Release decision

This branch is safe to publish independently of the main-worktree work. The
main worktree is **not** safe to publish until its owner finishes and the
playback/portrait changes are reviewed as one coherent commit.
