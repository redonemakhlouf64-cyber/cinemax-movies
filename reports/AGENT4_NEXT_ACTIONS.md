# AGENT 4 — next actions

Updated: 2026-12-05

## Immediate (this branch)

1. Run the release gates on `agent4/first-paint`:
   `npm run typecheck`, `npm run lint`, `npm run test:units`,
   `npm run data:validate`, `npm run test:policy`, `npm run build`,
   `npm run test:site`, `npm run audit:a11y`, `npm run audit:perf`.
2. Commit only the branch files: `.gitignore`, `src/styles/global.css` and
   `reports/AGENT4_*`.
3. Push the branch and open a PR.
4. Confirm the GitHub Actions build. Merge only after it is green.
5. Verify the live Pages deployment with `npm run verify:live` and a manual
   route/player check.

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
