# AGENT 4 — decision log

## D-001 — Keep the existing architecture

**Decision:** Preserve React 18 + Vite 6 + TypeScript 5.7 + GitHub Pages. No
Next.js migration, no hosting move, no Cloudflare dependency.

**Evidence:** `package.json`, `vite.config.ts`, `.github/workflows/deploy.yml`.
The user’s master command explicitly forbids migration and paid/mandatory
infrastructure.

## D-002 — Fix first paint before adding more rails

**Decision:** Add `content-visibility: auto` and `contain-intrinsic-size: auto
900px` to the shared `.section` class instead of deleting catalogue rails or
reducing catalogue coverage.

**Reason:** The homepage lays out 38 sections / 613 cards before first paint.
The browser suite measured 22.8 s hero readiness on the available Android
device. The CSS feature defers off-screen layout while keeping every card
reachable, and degrades harmlessly in browsers that do not support it.

**Evidence:** Hero readiness fell to 6.05 s and CLS stayed 0 on home in the main
worktree measurement; browser suite 52/52 on this branch. The base accessibility
sampler reports 4 pre-existing timing warnings; the improved main-worktree audit
reports 17/17. Do not present the base sampler as a zero-issue pass.

## D-003 — Ignore generated audit output

**Decision:** Add `dist-a11y`, `dist-perf`, `dist-test`, `playwright-report` and
`test-results` to `.gitignore`.

**Reason:** `sync.yml` uses `git add -A`. Generated audit directories were
untracked and could enter a scheduled data commit. They are build artifacts, not
source.

## D-004 — Do not commit another agent’s unfinished work

**Decision:** Keep this branch limited to the independent performance,
gitignore and report changes. Do not stage the main worktree’s playback,
portrait or research work.

**Reason:** The main worktree was actively changing during this cycle
(`scripts/agent2-*.mjs`, `data-sources/agent2/`, `src/services/playback/`,
`public/data/people/*`). Committing it would freeze incomplete work and could
conflict with the owning agent.

## D-005 — No 4K or HD claim without a measured source

**Decision:** Keep the catalogue’s only quality claims at their measured values.
Do not add a quality selector for a single progressive MP4. Do not call a
publisher label “4K” evidence of 4K.

**Evidence:** Existing FFprobe measurements: m-45745 564×240, m-15856 640×480,
m-20246 640×480. All reachable verified sources are SD.

## D-006 — Treat portrait 404s as absent, not as broken UI

**Decision:** Accept the in-progress portrait-health pruning after review: a
URL whose HEAD request returns 404 is removed, and the person record keeps all
metadata. Do not substitute or invent a different portrait.

**Evidence:** Sampled dead URLs return 404 on both HEAD and GET; alive URLs
return 200/206. The health cache records the probe result.

## D-007 — Cloudflare remains optional

**Decision:** Do not add Cloudflare to the build, player, or deployment path.
`wrangler` is unusable on this Android arm64 host; `cf` exists but is not needed.
Document any future Cloudflare experiment with a fallback and a disable path.

## D-008 — Publish only after verification

**Decision:** A change may be merged only after typecheck, lint, data validation,
policy proofs, build and the browser suite pass. Unit tests are required when the
branch contains their harness; `e3b556a` does not, because that harness is
uncommitted Agent 2 work. Accessibility and performance audits must be reported
honestly: unavailable or warning-producing scripts are not described as clean
passes. Production is not “verified” until the deployed URL is opened and tested
after the Pages deployment completes.

## D-009 — The hero must not depend on below-the-fold data

**Decision:** Load `home.json` and `people/index.json` independently. The hero
renders from the home payload alone; the people strip appears when its own
request resolves, and is omitted rather than blocking the page if it fails.

**Reason:** The live cold-load h1 appeared at 53.5 s after `d85db22`. Browser
tracing showed the page was waiting on the 2.7 MB people index because both
payloads shared one `Promise.all`. A delayed-people test now renders the h1 at
6.97 s while the people request is still paused, so the hero is independent.

**Guardrail:** Do not add another blocking `Promise.all` to the homepage
above-the-fold path. Defer below-the-fold data or render it progressively.

## D-010 — Verified filters use a verified index

**Decision:** Generate `browse/watchable.json` from the verified playback list
and load it instead of `browse/all.json` whenever `watchable=1` or
`public_domain=1` is active.

**Reason:** The live watchable view downloaded 31.3 MB decoded / 7.5 MB
transferred to render 26 eligible titles; the first live card took 100.4 s. The
compact index is 10 KB and the same view painted in 4,021 ms locally; live
verification after deploy returned 48 title links and 24 watchable badges.

**Guardrail:** This does not fix general catalogue browse. Do not describe the
30 MB browse problem as solved until the all-titles path is sharded or
compacted. The verified filter must remain semantically identical: the index is
generated from the same `verifiedPlaybackIds` list.
