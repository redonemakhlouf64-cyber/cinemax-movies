# AGENT4 — Critical Product Audit

- **Date:** 2026-12-06
- **Branch:** `agent4/critical-product-repair`
- **Base commit:** `e3b556a` (`feat: expand catalogue to 87,227 titles under mandatory content policy v2.1`)
- **Worktree:** `/data/data/com.termux/files/home/cinemax-agent4` (isolated from Agent 1/2/3 worktrees)
- **Environment:** Node `v22.23.5`, npm `10.9.9`, local Chromium via Playwright, Android/Termux

## Verdict

The deployed product was **not a working account product**. Google sign-in was a
local-storage stub whose OAuth client ID was empty, and every piece of “account”
data lived only in the browser. The catalogue and verified internal player were
real and were preserved.

This branch replaces the stub with a real Supabase Auth + Google OAuth flow, an
authenticated user-data boundary, owner-only Postgres RLS, a real account
surface, playback gating, and honest setup states. Local browser verification
passes. **A real Google login and live RLS enforcement are still unverified**
because no Supabase project URL/key or Google OAuth credentials were supplied,
and nothing was deployed.

## Method

1. Fetched the live GitHub Pages document and entry bundle
   (`assets/index-BYfoyJuJ.js`, 82,130 bytes) and searched the shipped code.
2. Audited the baseline source at `e3b556a` and the uncommitted worktree.
3. Implemented the repair without touching Agent 1/2/3 worktrees.
4. Built the app and exercised it in real Chromium in two modes:
   unconfigured (the safe fallback) and a dummy-configured build used only to
   verify the OAuth request shape and the playback gate.
5. Ran the existing catalogue/player suite plus new auth, i18n and secret tests.

## Baseline findings

| ID | Severity | Finding | Evidence |
| --- | --- | --- | --- |
| A4-01 | P0 | Google sign-in could never start. The live bundle ships an empty client ID and only tests `length > 0`. | Live bundle: `Ie=""`, `we="https://accounts.google.com/gsi/client"`, `Me(){return Ie.trim().length>0}` |
| A4-02 | P0 | “Signed-in” identity was fabricated from `localStorage` and trusted any object with a `sub` field. | Live bundle: `Oe(){...localStorage.getItem(Y)...JSON.parse(e)...o?.sub?o:null}` |
| A4-03 | P0 | No Supabase client, SDK, session or OAuth exchange existed in the live product. | `grep -c -i supabase` on the live entry bundle returned `0` |
| A4-04 | P0 | Watchlist, favourites, ratings and progress were browser-only, with no account isolation or cross-device sync. | Live keys `cinemax-watchlist-v1`, `cinemax-favorites-v1`, local rating/progress storage |
| A4-05 | P1 | The UI presented a “Local profile” and explained that accounts were unavailable, contradicting the product promise. | Live copy: `"account.title":"Local profile"`, `"account.body":"Accounts are not configured for this static release..."` |
| A4-06 | P1 | There was no account page, login route, OAuth callback route, session restoration or intended-destination redirect. | Baseline `src/App.tsx` route table; no Supabase dependency |
| A4-07 | P1 | Ratings were stored locally while the interface implied an account capability; no import path existed. | Baseline `RatingWidget` and local rating keys |
| A4-08 | P1 | Playback of verified sources was not gated behind a verified session. | Baseline `src/pages/Watch.tsx` had no auth state |
| A4-09 | P2 | The browser suite asserted the old “local-only boundary” instead of real account behavior. | Baseline `scripts/validate-site.mjs` line checking “Accounts are not configured…” |
| A4-10 | P2 | No secret scanning, no auth configuration documentation, and no CI variables for Supabase. | Baseline `.github/workflows/deploy.yml`, `README.md` |

### What was already good and was preserved

- 87,227-title catalogue and 20,000 people records.
- 26 titles with verified internal playback sources and licence evidence.
- Internal player with subtitles, RTL rendering, keyboard seek and series episodes.
- English/Arabic interface, responsive layouts, deep-link fallback for GitHub Pages.

## Repair delivered

| Area | Change | Key files |
| --- | --- | --- |
| OAuth | Real `signInWithOAuth({ provider: 'google' })` through Supabase with PKCE and `detectSessionInUrl` | `src/services/auth/*`, `src/services/supabase/client.ts` |
| Callback | Dedicated `/auth/callback`, error mapping, session wait, sanitized same-app return destination | `src/pages/AuthCallback.tsx`, `src/services/auth/redirect.ts` |
| Session | Async `AuthContext` with restore, `onAuthStateChange`, verified `getUser()` lookup | `src/context/AuthContext.tsx` |
| Data | Profile, watchlist/favourites, ratings, progress and preferences behind one authenticated service | `src/services/user-data.ts` |
| Database | Idempotent migration with triggers and owner-only RLS | `supabase/migrations/202612050001_agent4_profiles_and_user_data.sql` |
| Watchlist | Local → remote merge, local mirror, sync errors, no resurrection of deleted titles | `src/context/WatchlistContext.tsx` |
| Playback | Local → remote progress merge, mirroring, Continue Watching | `src/context/PlaybackContext.tsx` |
| Ratings | Server-backed ratings for signed-in users, anonymous ratings imported once, errors surfaced | `src/components/title/RatingWidget.tsx` |
| UX | Real account page, login page, signed-in/out menu, guest sync notices, mobile entry | `src/pages/Account.tsx`, `src/pages/Login.tsx`, `src/components/layout/Navbar.tsx` |
| Gating | Playback gate only when verified sources exist and auth is required | `src/pages/Watch.tsx` |
| Honesty | Unconfigured builds show a setup notice instead of a fake login button | `src/components/auth/GoogleSignIn.tsx` |
| Copy/i18n | Auth/account strings in English and Arabic; stale “no account/no streaming” copy removed | `src/i18n.ts` |
| Tests | Auth config/redirect tests, browser acceptance in two modes, i18n coverage, secret scan | `scripts/test-auth.mjs`, `scripts/test-auth-ui.mjs`, `scripts/test-i18n.mjs`, `scripts/scan-secrets.mjs` |
| CI/docs | Supabase build variables, guard steps, setup guide | `.github/workflows/deploy.yml`, `docs/AUTHENTICATION_SETUP.md` |

## Verification status

| Claim | Status | Evidence |
| --- | --- | --- |
| Live product had fake/local auth | **Verified** | Live bundle strings quoted above |
| New build contains the Supabase SDK and no fake client ID | **Verified** | `dist` contains Supabase chunks; zero `VITE_GOOGLE_CLIENT_ID` references |
| Clicking Google issues a real Supabase authorize request with PKCE | **Verified (request shape)** | Authorize URL contains `provider=google`, `redirect_to=.../auth/callback`, `code_challenge_method=s256` |
| Full Google login + token exchange | **Blocked** | No real Supabase project or Google OAuth client supplied |
| Real user isolation / RLS enforcement | **Blocked** | Migration reviewed but not applied to a live project |
| Production deployment of this branch | **Not done** | Branch pushed for review only; no merge/deploy. Live bundle is still the old one |

## Residual risks and follow-ups

1. **Preferences are not wired to the player.** The table and `fetchPreferences`/
   `savePreferences` helpers exist, but volume/subtitle changes remain local.
2. **Local mirror is metadata, not secrets.** Watchlist/progress/ratings are
   mirrored to `localStorage` for offline continuity. No tokens or keys are
   stored there; Supabase manages its own session storage key.
3. **No account deletion / data export UI yet.** Cascade deletes are defined in
   the schema, but there is no user-facing flow.
4. **Avatar URLs come from the Google profile.** They are rendered with
   `referrerPolicy="no-referrer"` and no HTML injection.
5. **Unconfigured builds intentionally keep verified playback available.** This
   preserves a usable product before credentials exist. Configured builds gate
   playback by default.
6. **The live product remains unchanged until the branch is reviewed, merged,
   configured and deployed.** Do not claim otherwise.
