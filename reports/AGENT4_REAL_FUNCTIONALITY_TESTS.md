# AGENT4 — Real Functionality Tests

- **Date:** 2026-12-06
- **Runner:** local Chromium through Playwright (`scripts/lib/browser.mjs`)
- **Device:** Android/Termux, Node `v22.23.5`, npm `10.9.9`
- **Overall:** all executable local suites pass. Live OAuth and live database
  behavior remain blocked on credentials.

## Commands and results

| Command | Result | What it proves |
| --- | --- | --- |
| `npm run typecheck` | Pass | TypeScript project compiles |
| `npm run lint` | 0 errors, 7 warnings | Only pre-existing `react-refresh/only-export-components` warnings |
| `npm run build` | Pass | Production bundle builds; `postbuild: base=/ sitemaps=4 titles=87227 people=20000` |
| `npm run test:auth` | **19/19 pass** | Config validation, secret-key rejection, return-path safety, OAuth error mapping |
| `npm run test:i18n` | **Pass** | 335 used keys exist in both languages (481 en / 481 ar) |
| `npm run test:secrets` | **Pass** | No service-role/secret/private-key material in tracked files |
| `npm run test:auth-ui` | **17/17 pass** | Unconfigured build: honest setup notices, anonymous browsing, watchlist, verified playback |
| `npm run test:auth-ui:configured` | **21/21 pass** | Configured build: real Google button, OAuth request shape, playback gate |
| `PORT=4187 npm run test:site` | **53/53 pass** | Full catalogue, search, details, series, player, subtitles, mobile, screenshots |

## Auth unit tests (`scripts/test-auth.mjs`)

Runs with `node --experimental-strip-types` against the real config/redirect
modules.

- Valid hosted HTTPS Supabase URL accepted.
- `http://localhost` and `127.0.0.1` accepted for development.
- Non-HTTP, malformed and empty URLs rejected.
- Legacy anon JWT accepted; `service_role` JWT rejected.
- `sb_publishable_*` accepted; `sb_secret_*` rejected.
- Short/garbage keys rejected.
- Playback gating defaults to true when configured, false when not.
- Explicit `VITE_REQUIRE_AUTH_FOR_PLAYBACK` values parsed correctly.
- Callback URL is built under the project base path.
- `returnTo` rejects external URLs, protocol-relative URLs, backslashes, and
  auth routes; consumes the saved destination once.
- OAuth callback errors read from query and fragment; friendly messages map
  redirect mismatch, provider disabled, expiry and access denied.

## Unconfigured browser acceptance (`AUTH_TEST_MODE=unconfigured`)

Runs against the built `dist/` with no Supabase variables.

| Check | Result |
| --- | --- |
| Homepage HTTP 200 and heading | Pass |
| Title details load while signed out (`/title/m-45745`, “Sintel”) | Pass |
| `/browse` opens while signed out | Pass |
| Real search dialog returns a result while signed out | Pass |
| “Add to watchlist” works signed out and survives a reload | Pass |
| Saved title appears on `/watchlist` signed out | Pass |
| `/login` shows the setup notice | Pass |
| `/login` has no fake Google button | Pass |
| `/account` explains accounts are unavailable | Pass |
| Verified playback remains available without auth | Pass |
| Verified source mounts a `<video>` element | Pass |
| Mobile home 390px no horizontal overflow | Pass (`0px`) |
| Mobile title 390px no horizontal overflow | Pass (`0px`) |
| No uncaught page errors | Pass |
| No console errors | Pass |

## Configured browser acceptance (`AUTH_TEST_MODE=configured`)

Starts Vite dev with a dummy public Supabase URL and a locally generated **anon**
JWT (no secret). The Google navigation is intercepted before network access, so
no real project is contacted.

| Check | Result |
| --- | --- |
| All anonymous catalogue/search/watchlist checks above | Pass |
| `/login` shows the real Google button | Pass |
| `/login` does not show a setup blocker | Pass |
| Clicking Google calls `/auth/v1/authorize` | Pass |
| Request uses `provider=google` | Pass |
| `redirect_to` is the app callback | Pass |
| Request uses PKCE | Pass (`code_challenge_method=s256`) |
| `/account` offers Google sign-in and stays a guest surface | Pass |
| `/watch/m-45745` gates playback | Pass (`data-testid="watch-auth-required"`) |
| Gate includes the Google button | Pass |
| Mobile overflow | Pass (`0px`) |
| No page/console errors | Pass |

Representative authorize URL observed:

```text
https://example.supabase.co/auth/v1/authorize
  ?provider=google
  &redirect_to=http%3A%2F%2F127.0.0.1%3A4177%2Fauth%2Fcallback
  &code_challenge=...&code_challenge_method=s256
  &prompt=select_account
```

## Full site suite (`scripts/validate-site.mjs`, 53 checks)

Covers:

- Home HTTP 200, title, hero, 38 content sections, primary navigation.
- Account menu opens and is honest about sign-in availability.
- 613 poster images; no broken visible images; 41 watchable badges.
- Watch route renders the internal player for `m-45745`.
- Media host is verified HTTPS (`archive.org`).
- Playback actually advances (`playing at 0.43s`).
- Keyboard seek advances playback (`0.5s → 5.5s`).
- Subtitle menu exposes 16 choices; Arabic subtitles render with `dir="rtl"`.
- Series season/episode UI and episode search.
- Unverified title (`m-603`) shows no watch button and one
  `playback-unavailable` state.
- Search dialog navigates to a real result.
- Rating widget is account-aware; community data is not fabricated.
- Mobile layouts and screenshots.
- Performance and console/page error checks.

The suite was updated where the product intentionally changed:

- Account menu is located by `data-testid="account-menu"` instead of the removed
  “Account” label, and asserts honest sign-in copy.
- The unverified-title check waits for the title heading and the
  `playback-unavailable` state instead of a fixed 1.2s sleep.
- The community-data regex accepts the new wording
  (“does not simulate community votes”).

## Test honesty notes

- The configured run uses a **dummy** Supabase origin and an **anon-role** JWT
  generated at runtime. It verifies request construction, not a live login.
- No test contacts Google, Supabase, or the network for auth.
- No test proves RLS. That requires applying the migration and using two real
  accounts against a real project.
- Screenshots are from the unconfigured build and therefore show setup notices.
- The full site suite needs a built `dist/` and a local Chromium. It is not run
  in GitHub Actions because the runner does not guarantee a matching browser
  binary; auth/i18n/secret tests run in CI.

## How to reproduce

```bash
npm ci
npm run test:auth
npm run test:i18n
npm run test:secrets
npm run typecheck
npm run build
npm run test:auth-ui            # unconfigured dist
npm run test:auth-ui:configured # dummy-configured dev server
PORT=4187 npm run test:site     # full catalogue/player suite
```

## Not tested / blocked

| Area | Reason |
| --- | --- |
| Real Google consent, code exchange, session | No Supabase project / Google client |
| Google profile name/avatar in the header | Requires real login |
| RLS isolation with two accounts | Migration not applied to a live database |
| Anon-key REST rejection | Requires live project |
| Production GitHub Pages behavior | No deployment performed |
| Email/password or magic-link auth | Not a product requirement; only Google is offered |
