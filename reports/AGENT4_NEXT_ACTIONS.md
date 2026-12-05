# AGENT 4 — next actions

Updated: 2026-12-05

## Immediate (`agent4/hero-split`)

1. Land `src/pages/Home.tsx`: the hero must render from `home.json` alone and
   must not wait for `people/index.json`.
2. Run typecheck, lint, data validation, policy proofs, build and the browser
   suite. Targeted proof: delay `people/index.json` by 8 s and confirm the h1
   renders before the delayed request resumes.
3. Push the branch, open a PR, merge after the local gates and deploy.
4. Re-run `npm run verify:live` on the new deployment. If the 30 s h1 wait still
   fails, record the measured live timing and treat cold-network latency as the
   remaining blocker.
5. Perform the manual route/player check on the live site.

## Completed in the previous cycle

- `agent4/first-paint` merged as `d85db22`; Pages run `47569744188` succeeded.
- `.gitignore`, `content-visibility` CSS and the AGENT4 records are on `main`.
- Live debugging found the people-index dependency and the 53.5 s cold h1.

## Integration (when the main worktree owner finishes)

6. Review the playback integration diff as one unit:
   `VideoPlayer.tsx`, `VideoPlayer.module.css`, `src/services/playback/*`,
   `scripts/test/*`.
7. Review the portrait prune: confirm `data-sources/portrait-health.json` was
   generated on a healthy network; spot-check live/dead URLs; confirm metadata
   is intact.
8. Decide whether to commit the regenerated people packs only, or all generated
   data. Do not commit timestamp-only churn in title packs.
9. Run the full gates again after integration.

## Next engineering cycle

10. Shard `/browse` so first page and facets do not require the 30 MB
    `browse/all.json`.
11. Wire the Google sign-in gate to Watch/Play Episode/Continue Watching, or
    explicitly defer it and keep the current honest boundary.
12. Add a CI workflow for PRs that runs typecheck, lint, unit tests, data
    validation, policy proofs and build. Browser tests can remain a local or
    manual gate until CI Chromium setup is stable.
13. Research a lawful HD/2K/4K source with explicit internal-hosting permission.
    Do not import a source just because its URL resolves.
14. Add a local subtitle-validation/generation path only after licence and model
    review.

## Stop conditions

- Another agent is editing the same files.
- A gate fails and the failure is not understood.
- A change would require a secret, paid resource, DNS change, or hosting move.
- A claim cannot be backed by a measurement or a rights record.
