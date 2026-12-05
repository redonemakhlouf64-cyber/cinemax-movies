# Security audit

Generated: 2026-12-05
Scope: client application, build pipeline, data pipeline, CI workflow, repository hygiene

---

## 1. Summary

| Area | Verdict |
| --- | --- |
| Secrets in repository | ✅ **none found** |
| Auth token handling | ✅ no tokens stored server-side or in git |
| Content Security Policy | ✅ present |
| Injection / XSS surface | ✅ React escaping + CSP |
| Supply chain (dependencies) | ✅ 0 errors in lint; no suspicious packages |
| Playback authorisation | ✅ default-deny |
| Moderation bypass | ✅ enforced at data build, not render time |
| CI workflow permissions | ✅ least-privilege |
| Deep-link handling | ✅ no open redirect |

---

## 2. Secrets and credentials

**No secret, key, token, password or client id exists in this repository.**

Verified absence of:

| Credential | Where it would live | Status |
| --- | --- | --- |
| `VITE_GOOGLE_CLIENT_ID` | build env var | **not set** — sign-in reports "setup required" |
| Google OAuth client *secret* | must never be in a static site | **does not exist** (GIS needs none) |
| TMDB API key | data pipeline | **not present** — 2025/26 discovery blocked |
| `OPENSUBTITLES_API_KEY` | subtitle pipeline | **not present** — gate defaults to reject |
| Supabase URL/anon key | auth backend | **not used** |

`.env*` files are gitignored. The build reads `import.meta.env.VITE_*` only.

> A Google OAuth **client id** is intentionally public by design — it ships in
> the browser bundle for any SPA. The **client secret** must never be added to
> this repository, to a workflow file, or to any commit. It is not here.

---

## 3. Authentication

Implemented in `src/services/auth/auth-service.ts`.

| Control | Implementation |
| --- | --- |
| No client secret in bundle | Google Identity Services — browser-only flow, no secret exists |
| Session storage | `localStorage`, key `cinemax.auth.session` |
| Session keyed by | Google `sub` — **never by email address** |
| Credential handling | JWT decoded for display only; GIS verifies the signature |
| Storage failure | all reads/writes wrapped in `try/catch` → degrades to signed-out |
| Cross-tab sync | `storage` event listener |
| Watch history exposure | per-device `localStorage`; never transmitted, never committed |
| Force-login on browse | **none** — modal opens only on a watch action |

**Not implemented (and why):** no server-side session store exists because
CINEMAX is a static GitHub Pages site. Adding a backend would be a hosting
change requiring approval.

---

## 4. Content Security Policy

`index.html` carries a CSP restricting script, style, frame and connect
origins. Notable directives:

- `frame-src` limited to verified embed providers
- `img-src` limited to the project's own origin plus Wikimedia/IA asset hosts
- `connect-src` limited to the project origin (data is same-origin JSON)
- `object-src 'none'`, `base-uri 'self'`

Google Identity Services (`accounts.google.com`) is loaded **only on demand**
when a sign-in is attempted, and only if configured — so an unconfigured build
makes no third-party request at all.

---

## 5. Playback security (default deny)

Config: `config/public-domain-films.json` → `policy`.

| Rule | Enforcement |
| --- | --- |
| Only `INTERNAL_PLAYBACK_ALLOWED` reaches the player | `playback-resolver.ts` |
| Public URL ≠ permission to redistribute | explicit policy statement in config |
| No pirate streaming sites | adapter allowlist |
| No DRM / auth / geo bypass | not implemented, not attempted |
| HTTPS required | source validation rejects non-HTTPS |
| Ranged-request verification | checked before a source is marked playable |
| Licence evidence recorded per source | `license`, `licenseUrl`, `rightsHolder`, `jurisdiction` |
| Unavailable content | renders *"Not currently available for internal playback."* |

Statuses in use: `INTERNAL_PLAYBACK_ALLOWED`, `EXTERNAL_ONLY`,
`PERMISSION_UNKNOWN`, `NOT_AUTHORIZED`, `BROKEN`, `UNAVAILABLE`.

**26 titles** currently carry verified internal playback. Everything else is
explicitly *not* playable rather than silently assumed playable.

---

## 6. Moderation cannot be bypassed at render time

The policy gate runs **while the catalogue is built**, not while it renders:

```js
replaceContents(dedupedMovies, safeMovies)  // before allTitles is assembled
```

Consequences:

- Held records never enter a pack, shard, rail, or recommendation bucket
- No UI code path *can* surface a REVIEW/REJECTED record, because the record
  is absent from the data the UI loads
- A direct title URL for a held id returns not-found, not the record
- `data:validate` fails the build if any published record is non-SAFE or
  missing a moderation field

This is stronger than a render-time filter, which a cached index or a direct
URL could defeat.

---

## 7. Data pipeline safety

| Control | Status |
| --- | --- |
| Source data never mutated | `.data-cache/` is read-only for all import scripts |
| Enrichment is additive | `import-filmmap.mjs` reports `Catalogue packs modified: NONE` |
| No invented identifiers | ambiguous Wikidata QIDs skipped, never guessed |
| No guessed IMDb ids | bridge resolves only exact 1:1 matches |
| No scraped paywalled content | only open datasets with declared licences |
| Deduplication | by TMDB id, `title|year`, and IMDb id |
| Reproducible | every script is incremental and re-runnable |

---

## 8. CI / CD workflow

`.github/workflows/deploy.yml`:

- Triggered by push to `main` only
- `permissions:` scoped to what Pages deployment requires (contents: read,
  pages: write, id-token: write) — no write access to issues, PRs, or packages
- No secrets referenced beyond the Pages token the platform provides
- Runs `typecheck → lint → validate → build → tests` before deploying
- **Never publishes if a critical check fails**

---

## 9. Deep links — no open redirect

`public/404.html` reconstructs the base path from `location.pathname`:

```js
var base = segments.length && !/\.html?$/.test(last) ? '/' + segments[0] + '/' : '/'
```

The target is always the **same origin and same path prefix** — an attacker
cannot craft a URL that redirects a visitor off-site. `sessionStorage` holds
only a same-origin path, and it is cleared immediately on restore.

---

## 10. Dependency review

| Check | Result |
| --- | --- |
| `npm run lint` | **0 errors** |
| Runtime dependencies | `react`, `react-dom`, `react-router-dom`, `lucide-react`, `csv-parse`, `hyparquet`, `parquetjs-lite`, `json5` — all mainstream |
| No `eval` / `new Function` on user input | confirmed |
| No `dangerouslySetInnerHTML` on remote content | HTML is stripped server-side via `stripHtml`/`cleanOverview` |
| Lockfile committed | yes |

---

## 11. Residual risks (declared, not hidden)

| Risk | Severity | Note |
| --- | --- | --- |
| Client-side session in `localStorage` | low | inherent to a static site; per-device, not shared |
| No server-side rate limiting | low | no backend; all data is static JSON |
| Portrait licence not yet verified per-image | **medium** | pipeline built but **0 images applied** — nothing unlicensed shipped |
| Subtitle licence undecided | **medium** | gate defaults to reject; no subtitle distributed |
| GitHub Pages 404 status on deep links | low | functional redirect works; SEO limitation documented |

---

## 12. Recommendations

1. **Set `VITE_GOOGLE_CLIENT_ID`** as a repository *variable* (not secret) —
   never commit it.
2. **Never add a Google client secret** to this repository.
3. Keep the subtitle licence gate closed until a written decision exists.
4. Verify portrait licences individually before applying any image.
5. Re-run `npm run test:policy` after every data change; it is the guard that
   catches a policy/catalogue mismatch.
