# AGENT 4 — independent review findings

Reviewer: `general` subagent, read-only
Scope: the main worktree’s uncommitted playback, portrait, test and report changes
Date: 2026-12-05

These findings do **not** apply to this branch’s content-visibility change. They
are handed to the owning session before the uncommitted work is released.

## High

### F-001 — `verify-live.mjs` cannot fail its 404 check

`scripts/verify-live.mjs:194-210` classifies every `/title/`, `/watch/`,
`/person/`, `/browse` 404 as an expected GitHub Pages SPA redirect and hard-codes
the check result to `true`. It never verifies that the redirected route
eventually rendered. It also suppresses generic 404 console noise whenever no
“genuine” failure was recorded.

**Fix:** only excuse a 404 whose navigation ultimately rendered `main`/`h1`, and
make the check fail when the route does not render.

## Medium

### F-002 — Dutch subtitles regress to zero captions

`src/services/playback/subtitles.ts:121-159` rejects the entire VTT file if any
block is malformed. `public/subtitles/sintel/nl.vtt` has three malformed timing
lines; the old parser skipped those cues, while the new validator marks the whole
track invalid.

**Fix:** treat malformed blocks as warnings and fail only when `cues.length === 0`,
or repair the Dutch VTT.

### F-003 — Progress writes are not forced on page hide or seek end

`reports/CINEMAX_PLAYBACK_IMPROVEMENTS.md:80` claims forced writes, but there is
no `pagehide`/`visibilitychange` handler. `onSeeking`/`onSeeked` only update cues.
`onTimeUpdate` advances `lastSavedRef` even when `persist()` no-ops, delaying the
next real save.

**Fix:** force a write on page hide and seek end; update `lastSavedRef` only when
an entry was actually saved.

### F-004 — Resume position is not clamped to the real duration

`VideoPlayer.tsx:392-397` seeks to the stored resume position whenever it is > 0.
A stale entry with `duration: 0` can seek past the real end and immediately end
the film.

**Fix:** compare with `video.duration` and fall back to 0 when the position is
near or past the real end.

### F-005 — Reports contradict their artifacts

- `SECOND_AI_COLLABORATION_REPORT.md:264` and
  `CINEMAX_PLAYBACK_IMPROVEMENTS.md:174` still cite 12.6 s / 5.8 s browse LCP,
  while the newer audit records 2.852 s / 0.908 s and 110 KB transfer.
- `ACTOR_PORTRAIT_REPORT.md:45` names `.data-cache/portrait-health.json`; the code
  uses `data-sources/portrait-health.json`.
- `validation-report.md` says “no console errors”, while
  `validation-results.json:281-283` contains two `net::ERR_TIMED_OUT` entries
  (they are intentionally filtered).
- `live-verification.md` reports 6/7 and “none” for console/failed requests even
  though the run aborted at the screenshot before those checks ran.
- `CINEMAX_PLAYBACK_IMPROVEMENTS.md:38` says 1920×800 is not mislabelled 1080p,
  while `resolution.ts:115` classifies it as 1080p.

**Fix:** reconcile each report with the artifact, or explicitly state which
checks were not evaluated.

## Low

### F-006 — Subtitle URL validation and player URL construction disagree

`subtitles.ts:167-173` accepts absolute `https:` URLs and protocol-relative
`//host`, while `VideoPlayer.tsx:134` prepends `BASE_URL` and can construct a
broken URL.

**Fix:** use `new URL(track.url, window.location.origin)` and reject `//`.

### F-007 — Binary search misses overlapping cues

`subtitles.ts:245-257` can return `null` when an earlier long cue overlaps the
requested time. Current files do not overlap, but the helper is generic.

**Fix:** fall back to an interval search or the last cue with `start <= time`.

## Status

| Finding | Severity | Owner | Status |
| --- | --- | --- | --- |
| F-001 | High | Agent 2 | OPEN |
| F-002 | Medium | Agent 2 / Agent 3 | OPEN |
| F-003 | Medium | Agent 2 | OPEN |
| F-004 | Medium | Agent 2 | OPEN |
| F-005 | Medium | Report owners | OPEN |
| F-006 | Low | Agent 2 | OPEN |
| F-007 | Low | Agent 2 | OPEN |

No finding applies to the `content-visibility` change; the reviewer confirmed no
layout, accessibility or test regression from it.
