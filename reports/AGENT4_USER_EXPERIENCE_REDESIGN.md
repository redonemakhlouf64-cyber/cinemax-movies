# AGENT4 — User Experience Redesign

- **Date:** 2026-12-06
- **Focus:** Account entry, sign-in/callback states, watchlist sync, playback
  gating, mobile navigation, honest copy
- **Verification:** Chromium 1440×900 and 390×844; `53/53` site checks,
  `17/17` unconfigured auth checks, `21/21` configured auth checks

## Product problem

The old interface offered an account icon, a “Local profile”, and explanatory
copy saying accounts and streaming were not configured. It looked like a
streaming product but behaved like a demo: the Google button could not work, and
every saved item lived in one browser. The redesign makes account states
explicit and keeps browsing usable without an account.

## Design principles applied

1. **No fake affordances.** If Supabase is not configured, the UI says so and
   shows what an operator must set. It does not render a button that cannot
   authenticate.
2. **Browsing stays open.** Catalogue, search, details, player and watchlist
   remain usable signed out.
3. **Account state is visible.** Signed-in users see their Google avatar and a
   real menu; signed-out users see a clear sign-in entry.
4. **Sync is visible.** Watchlist and progress pages explain local-vs-account
   state and surface sync failures instead of silently “succeeding”.
5. **Return to intent.** Signing in from a watch page or watchlist returns there,
   not to the home page.
6. **Mobile first.** Account access is reachable from the mobile menu; no
   horizontal overflow at 390×844.

## Before → after

| Surface | Before | After |
| --- | --- | --- |
| Account button | “Local profile” with fabricated identity | Real Google avatar/name when signed in; “Sign in” entry when signed out |
| Sign-in | Button tied to an empty GIS client ID | Real Supabase OAuth button; setup notice when unconfigured |
| Account page | Did not exist | `/account` with Profile, Watchlist, Continue Watching, Ratings, Settings |
| Login | Did not exist | `/login` with benefits, return-to context, legal note |
| OAuth return | No callback route | `/auth/callback` with progress, timeout, friendly errors, retry |
| Watchlist | Browser-only, no explanation | Local list + “Sign in to sync” hint; error banner for failed sync |
| Playback | Played without an account requirement | Gate card with Google button when auth is required and sources are verified |
| Ratings | Local-only while implying account data | Server-backed for signed-in users; anonymous ratings imported and mirrored |
| Copy | “Accounts are not configured… stored only in this browser” | Honest auth availability, sync and privacy explanations |
| Mobile menu | Account entry inconsistent | Account/sign-in entry present |

## Key screens and states

### Signed out, unconfigured build

- Header account menu opens with “Sign in to CINEMAX”, the local-library note,
  and “Google sign-in is not configured”.
- `/login` explains the missing `VITE_SUPABASE_URL` and
  `VITE_SUPABASE_ANON_KEY`, links to the setup guide, and shows **no** Google
  button.
- `/account` is a guest surface with the same setup notice and zeroed counters.
- Verified playback remains available (deliberate fallback).

### Signed out, configured build

- `/login` shows the real “Continue with Google” button.
- `/account` offers Google sign-in and explains what an account unlocks.
- `/watch/m-45745` shows a gate card: “Sign in to watch”, Google button, and a
  note that playback stays inside CINEMAX.
- Clicking Google moves to Supabase's authorize endpoint with the app callback
  and PKCE.

### Signed in

- Header shows the Google avatar (or a fallback initial), name/email in the menu,
  links to Account and Watchlist, and Sign out.
- `/account` Profile tab shows identity and member-since data; Watchlist,
  Continue Watching and Ratings tabs read from Supabase; Settings can save a
  display name, switch language and sign out.
- Watchlist and progress writes optimistically update, roll back on failure, and
  show a visible sync error.

### OAuth callback

- Waits for the session, then navigates to the sanitized `returnTo`.
- Distinguishes provider-disabled, redirect-mismatch, expired-link, denied-access
  and network failures.
- Offers retry and back-home actions; never loops silently.

## Copy and i18n

- All new `auth.*` and `account.*` keys exist in English and Arabic.
- `npm run test:i18n` checks every `t('…')` literal used in `src/` against both
  dictionaries: **335 used keys, 481/481 keys in each language**.
- Removed the stale claims that accounts and streaming do not exist.
- The newsletter section remains explicitly unconfigured rather than showing a
  form that cannot submit.

## Accessibility and layout

- Account menu uses `aria-expanded`, `aria-haspopup`, `role="menu"` and menu
  items.
- Watchlist/favourite buttons use `aria-pressed`.
- Sync errors use `role="alert"`; callback status uses `aria-live="polite"`.
- Decorative icons are `aria-hidden`.
- Skip link retained.
- No horizontal overflow at 390×844 on home and title pages (`0px` measured).

## Evidence

| Check | Result |
| --- | --- |
| Home, title, search while signed out | Pass |
| Signed-out watchlist survives reload and appears on `/watchlist` | Pass |
| Unconfigured login shows setup notice, no fake Google button | Pass |
| Unconfigured account explains unavailable accounts | Pass |
| Configured login shows real Google button | Pass |
| Configured watch page gates playback | Pass |
| Mobile overflow (home, title) | `0px` |
| Console/page errors | None |

Screenshots regenerated by `npm run test:site` in `reports/screenshots/`:
home, title, playable title, player (desktop/mobile/landscape), subtitles,
search, watchlist, series episodes, person, mobile menu.

> Screenshots use the unconfigured build on purpose: they show the honest
> pre-credentials state. Configured screenshots require a real Supabase project
> and are not fabricated.

## Known gaps

1. Player volume/subtitle preferences are not yet persisted to
   `user_preferences`; they remain local.
2. No avatar upload or account-deletion UI.
3. No email notifications or marketing opt-in (out of scope; no fake forms).
4. Signed-in visuals with a real Google account are untested because no
   credentials were supplied.
