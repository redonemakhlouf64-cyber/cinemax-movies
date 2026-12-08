# Repository integration — architecture

Status: **adapters implemented and unit-tested; no provider integrated; no source verified this cycle.**

## Boundary

GitHub Pages is static. It cannot run Python, Go, FFmpeg, Anime4K shaders or a
background process. So the system is split in two, and the split is enforced by
where code lives:

```
src/integrations/            runs in the browser bundle (TypeScript, no Node APIs)
scripts/ + tools/            runs in Termux or GitHub Actions (Node/Python)
```

Nothing under `src/` may import `node:*`, `child_process` or `fs`. Nothing under
`tools/` may claim a browser capability.

## Adapter contracts

`src/integrations/shared/types.ts` defines one result shape for everything:

```ts
type AdapterResult<T> =
  | { ok: true;  value: T; diagnostics: Diagnostic[] }
  | { ok: false; diagnostics: Diagnostic[] }
```

Adapters never throw for expected failure. `Diagnostic.code` uses the mission's
vocabulary (`HTTP_ERROR`, `NETWORK_TIMEOUT`, `EMBED_BLOCKED`, `WRONG_CONTENT`,
`NO_VIDEO_FRAMES`, `PERMISSION_UNKNOWN`, `NOT_AUTHORIZED`, …) so a UI can render
a precise reason instead of "something went wrong".

Implemented adapters:

| Adapter | File | Tested |
|---|---|---|
| `subtitle.webvtt` | `src/integrations/subtitles/convert.ts` | 9 cases |
| `playback.capability` | `src/integrations/playback/capability.ts` | 3 cases |
| `diagnostics.source-health` | `src/integrations/diagnostics/source-health.ts` | 7 cases |
| quality measurement | `src/integrations/quality/measure.ts` | 3 cases |
| shared validation | `src/integrations/shared/validation.ts` | 3 cases |

## Rules the code enforces

- **No fabricated capability.** `capabilityFor()` returns `unknown` for a
  malformed MIME type or a throwing host, `unsupported` for a real `''`.
- **No invented quality.** `honestQualityLabel(claim, measured)` returns the
  *lower* of the claim and the measurement, and `UNKNOWN` when nothing was
  decoded. A 480p file labelled 1080p displays as `SD`.
- **200 is not success.** `source-health` requires video content type, range
  support and a readable container before `WORKING`, and even then caps identity
  at `VERIFIED_WITH_SECONDARY_SOURCE`.
- **SSRF is blocked before the request.** `validateRemoteUrl` rejects non-https,
  embedded credentials, loopback, RFC1918 and link-local metadata addresses. The
  test asserts the fake fetch is never called.
- **Deadlines are mandatory.** `withDeadline` aborts at 15 s by default (max
  120 s) and distinguishes timeout from other network failure.

## What is deliberately absent

- No provider adapter. Every supplied "downloader" targets sources whose rights
  CINEMAX does not hold; adding one would create exactly the fake-playable
  catalogue the mission forbids.
- No torrent/debrid path.
- No Anime4K in the browser. Anime4K is a GLSL shader set that needs a video
  pipeline; on a static site it can only be an optional local worker.
- No AI subtitle generation on the web path.

## Next integration that is actually safe

1. `hls.js` for HLS-native public-domain archives (license field on GitHub reads
   `NOASSERTION`; verify Apache-2.0 text before shipping).
2. Wire `sourceHealthAdapter` into STAR 01 as the shared classification source,
   so the Termux tool and the site cannot disagree.
3. FFmpeg/ffprobe worker emitting `processing-benchmarks.json` from real runs.
