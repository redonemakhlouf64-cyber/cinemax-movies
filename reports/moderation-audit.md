# Anime moderation audit

Generated: 2026-12-04

## Required counts

| Status | Count | Public catalogue |
| --- | ---: | --- |
| SAFE | **1,838** | published |
| REVIEW | **616** | withheld |
| REJECTED | **546** | excluded |

The counts are exact and are checked against the manifest by
`scripts/validate-data.mjs`.

## Enforcement

- The anime importer writes only `safety === 'SAFE'` records into public title
  packs.
- REVIEW and REJECTED records are not linked from search, browse, home,
  people credits or direct title routes.
- The public manifest exposes `anime: 1,838`, `animeReview: 616` and
  `animeRejected: 546` as separate counts so the public total cannot be
  confused with the full moderation queue.
- The data validator fails if a published anime is not SAFE, if the SAFE count
  differs from the manifest, or if a credit points to unpublished people.

## Evidence

- `public/data/manifest.json`
- `public/data/moderation/summary.json`
- `reports/data-validation.md`
- `reports/validation-report.md`

The latest data validation passed with 0 errors and one intentional warning:
`Withheld anime: 616 REVIEW, 546 REJECTED`.
