# Security review — repository integration

Scope: the new `src/integrations/` adapter layer, the external worker scripts, and the integration reports. The existing player, catalogue and provider code were not modified.

## Trust boundaries

| Boundary | Input | Control |
| --- | --- | --- |
| Browser → static site | Catalogue, source URLs, subtitle files | HTTPS source rule; no secrets; no new network calls |
| Browser → subtitle parser | Untrusted VTT/SRT text | Markup stripped; timestamps validated; no HTML execution |
| Browser → source classification | Provider/authorization fields | Native/embed/external/unverified gate; evidence required |
| Build/test → worker | Local file path and job JSON | No remote URL; no shell string from browser; tool chosen by worker |
| Worker → ffprobe | Local media file | `execFile` argument array; no shell; 60 s timeout; 16 MiB output cap |
| Registry audit → catalogue | Existing JSON | Read-only; output written under `reports/`, never `public/` |
| CI/browser test | Live site | Read-only navigation; no credentials; no form submission |

## Findings

### F-01 — No credentials in the new code (pass)

The adapter modules contain no API keys, tokens, cookies, service-role keys or provider secrets. The FFprobe worker uses only a local path.

### F-02 — No new provider or auth flow (pass)

No login, OAuth, session, Google sign-in or replacement auth was added. The existing no-Google regression test remains in the unit suite.

### F-03 — Source classification rejects unverified playback (pass)

`classifySource` requires HTTPS, the correct authorization state, licence, licence URL, rights holder, health and recorded playback evidence before returning `NATIVE_PLAYBACK`. An iframe can only be `OFFICIAL_EMBED`, never native. This directly addresses the risk of an embed shell being presented as a working film.

### F-04 — Subtitle markup is sanitized (pass)

`parseWebVtt` strips tags, converts `<br>` to a newline and decodes only a small entity allow-list. It does not inject HTML. Malformed timings are rejected.

### F-05 — Worker command injection surface is small (pass)

`probe-media.ts` uses `execFile('ffprobe', [...])` with an argument array, rejects a path beginning with `-`, and never uses a shell. The job contract contains no command field.

### F-06 — Registry cannot publish on HTTP alone (pass)

The registry audit intentionally marks all 26 existing sources `UNVERIFIED` when no decoded-frame evidence exists, even though the catalogue has HTTP 206 evidence. Two sources were promoted only after live decoded-frame, clock and audio checks. This is a conservative failure mode.

### F-07 — Identity collisions are rejected (pass)

A conflicting TMDB/IMDb/AniList/MAL/TVDB identifier produces `REJECT`. The matcher never merges solely on a title and requires compatible type/year for fuzzy matches.

### F-08 — Worker output stays outside the web bundle (pass)

The generated registry and benchmark files are under `reports/repository-integration/`. No native binary, model, API key or worker output was written to `public/`.

## Residual risks

1. **Existing catalogue provenance.** The 87k-title catalogue relies on third-party snapshots and TMDB/TVmaze terms. This work did not relicense or revalidate that data.
2. **External media availability.** Internet Archive URLs can change. STAR 01 and future frame tests are needed; a 200/206 response is not playback proof.
3. **Player ownership conflict.** The active player is being modified in another worktree. The new capability and subtitle modules are not wired in, so no player regression was introduced, but no runtime benefit is visible yet.
4. **Upscaler licences.** Optional AI upscalers have mixed MIT/GPL/AGPL/personal-use terms. None are enabled.
5. **CSP/iframe policy.** No provider iframe was added. If one is added later, frame-ancestors/CSP and provider terms must be reviewed.
6. **Node type-stripping flag.** The integration tests use `--experimental-strip-types` on Node 22. The CI uses Node 22. A future Node change must keep this working or move the modules to a compiled test target.

## Security test evidence

| Check | Result |
| --- | --- |
| `npm run test:providers:unit` (includes no-secrets and no-Google) | pending final run in this branch |
| `npm run test:integrations` | 11/11 passed |
| `npm run data:validate` | pending final run |
| `npm run test:policy` | pending final run |
| Production bundle secret scan | pending final build |
| Live no-Google / no-auth check | previously passed; not changed by this branch |

## Recommendation

Merge only after the full branch gates pass. Keep the adapter layer unwired until the player owner accepts a handoff, and do not activate upscaling or new providers without a separate licence, provenance and playback review.
