# STAR 01 — operations

Status: **dry-run**. Production source replacement is disabled by the activation gate.
Updated: 2026-12-08

## Install (Termux)

```sh
pkg install python git
cd cinemax-movies
python3 tools/star01/star01.py --help
```

Optional, for container/duration evidence:

```sh
pkg install ffmpeg
```

No pip packages are required. No credential is required for `scan` or `report`,
because the registry is a local JSON file.

## Commands

```sh
# read-only health scan of all registered sources
python3 tools/star01/star01.py scan

# only one provider
python3 tools/star01/star01.py scan --provider blender-open-movies

# write a markdown report alongside the json
python3 tools/star01/star01.py scan --emit-report

# aggregate the local history, no network
python3 tools/star01/star01.py report --format json
python3 tools/star01/star01.py report --format md

# repair is refused until the gate is opened
python3 tools/star01/star01.py repair
```

Exit codes: `0` all sources `WORKING`; `1` at least one `BROKEN/EXPIRED/WRONG`
in the *new* break set; `2` tool/config error; `3` gate refusal.

## The activation gate

`repair` refuses unless `tools/star01/config.json` contains

```json
{ "activation": { "playback_pilot_passed": true } }
```

**Do not set this until** the CINEMAX playback pilot has produced real playback
evidence in Chromium (video element `readyState >= 2`, `currentTime > 0`,
correct title confirmed) and the owner has approved.

Setting it does not by itself mutate anything: even then, `repair` only builds a
patch on a new branch and prints the exact `git` commands. Merging is manual.

## Scheduling (future, off by default)

```sh
termux-job-scheduler --period-ms 86400000 --job-id star01-scan \
  --script "$HOME/cinemax-movies/tools/star01/scan.sh"
```

Weekly repair proposals are a separate job and must never run on the same cadence
as scans. Do not enable either job until the gate is open.

## Recovery

- Scan history is append-only in `tools/star01/data/audit.db`. Delete it to reset;
  nothing else depends on it.
- Because repairs are branches, rollback is `git revert <merge-sha>` or simply
  not merging the PR.
- `public/data/streaming/sources.json` is never written by this tool.

## What to check after each run

1. `report --format md` — did the total source count stay at 26?
2. Did any provider drop entirely (all sources of one provider failing →
   suspect provider outage, not 25 broken films)?
3. Did any `UNVERIFIED` appear where `WORKING` used to be? That is usually
   rate-limiting, not a dead file — re-run before acting.
4. Any `WRONG_CONTENT`? Treat as high priority; record the evidence JSON before
   touching the registry.

## Limits of the current scanner

- Identity is `VERIFIED_WITH_SECONDARY_SOURCE` at best for bare MP4s. It proves
  a video plays at that URL, not that the film is the right one.
- `ffprobe` is optional; without it, duration is taken from `Content-Length` and
  container headers only.
- No browser stage. If a future provider needs iframe verification, that is a
  separate Playwright tool and it must not be described as working until it
  actually observes `currentTime > 0`.
