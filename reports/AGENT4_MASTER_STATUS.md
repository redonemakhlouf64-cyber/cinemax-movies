# AGENT 4 — master status

Updated: 2026-12-05 (continuous improvement cycle, part 2)
Repository: `redonemakhlouf64-cyber/cinemax-movies`
Branches: `agent4/first-paint` (`d85db22`) → `agent4/hero-split` (`316cf23`) → `agent4/watchable-index`
Base commit for the first fix: `e3b556a` — *feat: expand catalogue to 87,227 titles under mandatory content policy v2.1*
Base commit for the hero split: `d85db22` — *perf: defer off-screen homepage section layout (#1)*
Base commit for the watchable index: `316cf23` — *fix: paint homepage hero without the people index (#2)*

## 1. Executive status

The project is healthy and the committed catalogue is intact. This cycle found a
real first-paint problem on the homepage (22.8 s hero on the available Android
device) and fixed it without changing the React + Vite + GitHub Pages
architecture. The fix was merged and deployed as `d85db22`; the live deploy was
confirmed to serve the new CSS.

Live verification then exposed a second, independent cause: `Home` fetched
`home.json` and the 2.7 MB `people/index.json` in one `Promise.all`, so the hero
could not paint until the people index had downloaded. On a cold mobile
connection the live h1 appeared at 53.5 s. `agent4/hero-split` separates those
requests so the hero paints on `home.json` alone; the live h1 fell from 53.5 s
to **9.94 s**.

Live verification also measured `/browse?watchable=1` at **100 s** to its first
card because it downloaded the full 30 MB `browse/all.json` to show 26 verified
titles. `agent4/watchable-index` adds a 10 KB `browse/watchable.json` and uses it
whenever the verified/public-domain filter is active. The browser suite, data
validation, content-policy proofs and production build pass. Unit-test and
performance-audit scripts are not part of the base commit; they live in the
active main worktree, where the same CSS change was exercised. This distinction
is recorded in §3.

A second engineering session is actively editing the main worktree
(`/data/data/com.termux/files/home/cinemax-movies`) with playback integration,
portrait repair and Agent 2 research. Those changes are **not committed here**
and must not be treated as released. This branch contains only the independent,
safe changes listed below.

## 2. What changed on this branch

| Change | File | Reason |
| --- | --- | --- |
| Defer off-screen section layout | `src/styles/global.css` | Homepage stacks 38 rails / 613 cards; first paint was ~22.8 s on the test device |
| Paint hero without the people index | `src/pages/Home.tsx` | Live h1 waited for the 2.7 MB `people/index.json`; split into independent requests |
| Compact verified-watchable browse index | `scripts/import-movies.mjs`, `src/services/data.ts`, `src/pages/Browse.tsx`, `public/data/browse/watchable.json` | `?watchable=1` downloaded 30 MB to show 26 verified titles; now uses a 10 KB index |
| Ignore generated audit builds | `.gitignore` | Prevent `dist-a11y`, `dist-perf`, `dist-test`, Playwright output from entering `git add -A` in the sync workflow |
| Persistent execution records | `reports/AGENT4_*.md/json` | Resumable state for the next cycle |

## 3. Evidence

### Gates actually run on `agent4/first-paint` (base `e3b556a`), `agent4/hero-split` (base `d85db22`) and `agent4/watchable-index` (base `316cf23`)

| Gate | Result | Evidence |
| --- | --- | --- |
| TypeScript | PASS | `tsc -b --pretty false` |
| ESLint | PASS | 0 errors, 7 pre-existing fast-refresh warnings |
| Data validation | PASS | 87,227 titles, 20,000 people, 0 orphan credits (`npm run data:validate`) |
| Content policy | PASS | 42/42 (`npm run test:policy`) |
| Production build | PASS | `BASE_PATH=/cinemax-movies/ npm run build` |
| Browser suite | PASS | 52/52 (`PORT=4180 npm run test:site`), including real playback at 0.61 s and RTL captions |
| Unit tests | NOT ON THIS BASE | `test:units` and its fixtures are uncommitted Agent 2 work; the script does not exist at `e3b556a` |
| Accessibility | 4 pre-existing reports | Base `node scripts/audit-accessibility.mjs` warns on home (1) and movies (3). Both routes pass in the browser suite; the warnings fire when the 2.2 s sampler lands before React has mounted. No issue is attributable to this CSS change |
| Performance | NOT ON THIS BASE | `scripts/audit-performance.mjs` is uncommitted Agent 2 work; measured numbers below come from the main worktree with the same CSS change |

The base accessibility sampler is **not** a clean zero-issue run. It is reported
as-is rather than suppressed. The improved audit in the active main worktree
waits for route readiness and reported 17/17 check groups; that script and its
fixtures are not copied into this branch because they belong to Agent 2's
uncommitted work.

The browser suite initially flaked twice on this Android host: one run hit a
stale preview server on port 4175, another had archive.org open too slowly. A
clean run on port 4180 passed all 52 checks.

Targeted proof for the hero split: a local Chromium run delayed
`people/index.json` by 8 s while recording request and paint times. The people
request started at 1,833 ms; the hero rendered at 6,970 ms (baseline 8,562 ms),
before the people request resumed. The hero no longer depends on that file.

Targeted proof for the watchable index: `/browse?watchable=1` requested only
`browse/watchable.json`, painted its first card in 4,021 ms and rendered 48
title links / 24 watchable badges. The 30 MB `browse/all.json` was not requested.

Measured on the main worktree with the same code change:

| View | Before | After |
| --- | ---: | ---: |
| Homepage hero readiness | 22,847 ms | 6,052 ms |
| Desktop home LCP | 2,048 ms* | 2,048 ms |
| Desktop browse LCP | 12,612 ms* | 2,852 ms |
| Mobile browse LCP | 5,808 ms* | 908 ms |

\*The “before” values are from the earlier audit report. The browser suite’s
hero-readiness number is the reliable like-for-like measure; the LCP audit also
changed because the audit ran against a newer build.

### Live deployments

| Item | `d85db22` | `316cf23` |
| --- | --- | --- |
| Pages run | `47569744188` — success | `47574018401` — success |
| Deployed HTML | `200`, correct title | `200`, correct title |
| Deployed CSS | `content-visibility` present | `content-visibility` present |
| Cold live hero | **53.5 s** | **9.94 s** |
| Stock `verify:live` | failed at the 30 s h1 wait | 19/23 checks |

The `316cf23` live verification passed the homepage, hero, detail, real
playback, 16 subtitle languages, Arabic RTL cue, series rows, mobile, landscape,
page exceptions and media-host checks. Its four failures were:

1. `/browse?watchable=1` had no cards within the script's 2.5 s settle because it
   was downloading the 30 MB `browse/all.json`. A direct measurement put the
   first live card at **100.4 s** (7.5 MB transferred, 31.3 MB decoded).
2. The same browse check then reported zero watchable badges.
3–4. The console/failed-request checks counted the expected GitHub Pages SPA
   fallback `404` responses for `/browse`, `/title/*` and `/watch/*`. The routes
   rendered correctly; this is the false-positive class described in F-001.

The watchable index removes cause 1–2. The SPA-404 accounting is already owned
by Agent 2's F-001; do not suppress it until the route-render check exists.

### Main worktree, observed but not committed here

The main worktree currently passes typecheck, lint, 60 unit tests, browser
checks, 17/17 accessibility groups and the build. It also contains uncommitted
playback integration (`src/services/playback/*`, `VideoPlayer.tsx`), portrait
pruning (`public/data/people/*`, `data-sources/portrait-health.json`) and Agent 2
research scripts. Those are owned by the active session and require its
completion before integration.

## 4. Catalogue and playback truth

- 87,227 titles; 20,000 people; 835,947 episodes; 31,454 seasons.
- 26 verified internal playback sources, all measured SD at the time of the
  earlier FFprobe audit. No 720p/1080p/1440p/2160p source is verified.
- 15 verified subtitle tracks on Sintel; no new subtitle provider is configured.
- No 4K claim is made anywhere in this branch.

## 5. Blockers

1. Concurrent uncommitted work in the main worktree must finish and be reviewed
   before any release that includes playback integration.
2. General `/browse` still downloads the monolithic `browse/all.json` (30 MB
   raw, measured 100.4 s to first card live). The verified/public-domain path is
   fixed with `browse/watchable.json`; the remaining catalogue-wide filter still
   needs sharding or a compact index.
3. Google sign-in is scaffolded but not wired to the Watch action; no credential
   is configured.
4. No HD/2K/4K authorized source is verified.
5. Cloudflare is optional and is not a dependency. `wrangler` cannot run on this
   Android/arm64 host; `cf` CLI is present but unnecessary for GitHub Pages.

## 6. Next actions

See `reports/AGENT4_NEXT_ACTIONS.md`.
