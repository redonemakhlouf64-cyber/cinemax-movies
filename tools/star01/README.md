# STAR 01 — tool

Read-only source monitor for the CINEMAX playback registry.

```sh
python3 tools/star01/star01.py scan
python3 tools/star01/star01.py scan --limit 3 --emit-report
python3 tools/star01/star01.py report --format md
```

Local state lives in `tools/star01/data/` (gitignored) and never in `public/`.

`repair` is intentionally disabled. See `reports/star01-architecture.md` and
`reports/star01-operations.md`.

Requirements: Python 3.10+, stdlib only. `--ffprobe` additionally needs `ffmpeg`.

Exit codes: `0` all working · `1` at least one broken/expired/wrong · `2` error ·
`3` activation gate refused.
