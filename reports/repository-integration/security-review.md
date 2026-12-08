# Security review

Scope: the adapters added in this branch, and the supplied repositories as a
supply-chain risk.

## Findings in our own code

| ID | Issue | Status |
|---|---|---|
| S-1 | SSRF via provider URL | **Mitigated.** `validateRemoteUrl` blocks non-https, credentials in URL, loopback, RFC1918, link-local and `metadata.google.internal`. Tested. |
| S-2 | Unbounded fetch | **Mitigated.** `withDeadline`, 15 s default, 120 s hard cap, caller `AbortSignal` honoured. |
| S-3 | HTML interpreted as video | **Mitigated.** Content type gate; 200 + `text/html` is `BROKEN`. |
| S-4 | Subtitle injection into the DOM | **Mitigated.** Cue text escapes `&`, `<`, `>` and literal `-->`. |
| S-5 | Memory exhaustion from a huge subtitle file | **Open.** No size cap on `toWebVtt` input. Add a 5 MB guard before wiring the UI. |
| S-6 | Unicode bidi spoofing in cue text | **Open.** RTL is detected but bidi control characters are not stripped. Low risk, worth a filter. |
| S-7 | Malicious ffprobe JSON | **Mitigated.** Fields are type-checked; no `eval`, no dynamic keys. |

## Findings in the supplied repositories

- **Remote-instruction risk:** AniWorld-Downloader, zenshin, AniCh and MovieBox-Tui
  are scraping clients. Running any of them downloads content from providers with
  no rights grant, and updates can change providers silently. They stay out of
  the build, out of CI, and off the runner.
- **No licence (`NONE`)** on animos and AniCh: using the code is a legal risk
  regardless of technical quality.
- **Archived:** mangal (2025-04) and anime-downloader (2022-12) receive no
  security fixes.
- **Desktop GUI binaries** (Waifu2x-Extension-GUI) cannot be audited from here
  and must not be shipped to users.

## Supply chain rule adopted

No new runtime dependency was added. The four adapters are dependency-free.
`hls.js` is the only planned dependency; it must be pinned and reviewed with its
LICENSE text before merge.
