# AGENT 4 — next actions

Updated: 2026-12-05

## Immediate (`agent4/watchable-index`)

1. Land the compact `browse/watchable.json` index and the Browse selection.
2. Run typecheck, lint, data validation, policy proofs, build and the browser
   suite. Targeted proof: `/browse?watchable=1` must request only
   `watchable.json`, not `all.json`, and render verified cards.
3. Push the branch, open a PR, merge after the local gates and deploy.
4. Re-run `npm run verify:live`. Expect the browse checks to pass; the SPA 404
   accounting (F-001) may remain.
5. Perform the manual route/player check on the live site.

## Completed in the previous cycles

- `agent4/first-paint` merged as `d85db22`; Pages run `47569744188` succeeded.
- `agent4/hero-split` merged as `316cf23`; Pages run `47574018401` succeeded.
- Live h1 fell from 53.5 s to 9.94 s after the people-index split.
- `.gitignore`, `content-visibility` CSS and the AGENT4 records are on `main`.
- Live debugging found the 100.4 s general browse load, which created the
  watchable-index fix.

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

10. Shard or compact general `/browse` so first page and facets do not require
    the 30 MB `browse/all.json`. The verified/public-domain path is fixed.
11. Keep Google sign-in removed. Do not add an auth gate to Watch/Play Episode/
    Continue Watching unless the product explicitly reverses this decision.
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
