# AGENT4 — Production Verification

- **Date:** 2026-12-06
- **Live URL:** `https://redonemakhlouf64-cyber.github.io/cinemax-movies/`
- **Branch under test:** `agent4/critical-product-repair`
- **Review copy:** pushed as `origin/agent4/critical-product-repair`
  ([compare/PR](https://github.com/redonemakhlouf64-cyber/cinemax-movies/pull/new/agent4/critical-product-repair))
- **Result:** **NOT DEPLOYED — production is not verified.**
  The live site is still the old build. No merge or deployment was performed,
  and no Supabase/Google credentials were supplied.

## Honest status

| Item | Status |
| --- | --- |
| Live site reachable | Yes (HTTP 200) |
| Live site updated with this repair | **No** |
| Live Google sign-in works | **Not verified / known broken on live** |
| Live account data persisted | **No** (live still uses localStorage) |
| Live Supabase project configured | **No** |
| Migration applied | **No** |
| Real OAuth round trip tested | **No** |
| Production playback gate tested | **No** |

## Evidence from the live site

Fetched on 2026-12-06:

```text
GET https://redonemakhlouf64-cyber.github.io/cinemax-movies/
→ 200, 2,772 bytes, assets/index-BYfoyJuJ.js (82,130 bytes)
```

Searches of the shipped bundle:

| Probe | Live result | Meaning |
| --- | --- | --- |
| `supabase` | 0 matches | No Supabase SDK or auth |
| `VITE_GOOGLE_CLIENT_ID` | 1 match, assigned `""` | Google sign-in cannot start |
| `accounts.google.com/gsi/client` | present | Old GIS scaffolding remains |
| `localStorage.getItem(Y)` + `o?.sub` | present | Identity is read from browser storage |
| `"account.title":"Local profile"` | present | Account is a local stub |
| `"account.body":"Accounts are not configured for this static release..."` | present | Old static-only boundary |
| `cinemax-watchlist-v1`, `cinemax-favorites-v1` | present | Data is browser-only |

The live bundle therefore does **not** contain this branch's Supabase client,
OAuth callback, account page, RLS-backed data layer or playback gate.

## Why production is blocked

1. **No Supabase project URL or public anon/publishable key** was provided, so
   the deployed build cannot create a client.
2. **No Google OAuth client** (client ID + secret) was configured in a Supabase
   project.
3. **No migration was applied**, so there are no tables or RLS policies to use.
4. **No authorization to deploy** was given. The branch was kept isolated from
   Agent 1/2/3 work and from `main`.

Building without the variables is safe but does **not** produce working Google
login. It produces the honest setup state already tested:

- `/login` and `/account` show the setup notice.
- No fake Google button.
- Verified public-domain playback remains available.
- Anonymous watchlist remains browser-local.

## Deployment prerequisites

### 1. Supabase

- Create the project.
- Enable Google under Authentication → Providers.
- Add the Google client ID and secret.
- Set Site URL to `https://redonemakhlouf64-cyber.github.io/cinemax-movies/`.
- Add redirect URL
  `https://redonemakhlouf64-cyber.github.io/cinemax-movies/auth/callback`.
- Apply `supabase/migrations/202612050001_agent4_profiles_and_user_data.sql`.

### 2. Google Cloud

- Web application OAuth client.
- Authorized origin: `https://<project-ref>.supabase.co`.
- Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`.

### 3. GitHub repository variables

Under Settings → Secrets and variables → Actions → Variables:

```text
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon or sb_publishable_ key>
VITE_REQUIRE_AUTH_FOR_PLAYBACK=true
```

The workflow `.github/workflows/deploy.yml` already maps these into the build
and runs `test:auth`, `test:i18n` and `test:secrets` before building.

### 4. Deploy

After review/approval, merge the branch and let the Pages workflow run. Do not
force-push or rewrite `main`.

## Post-deploy verification checklist

Run each item against the **live** URL in a fresh private window.

| # | Check | Expected |
| --- | --- | --- |
| 1 | Hard-reload `/` | 200, new bundle hash, no console errors |
| 2 | Account menu | “Sign in to CINEMAX”, not “Local profile” |
| 3 | `/login` | Real “Continue with Google” button (not setup notice) |
| 4 | Click Google | Google consent screen for the configured client |
| 5 | Complete sign-in | Return to `/auth/callback`, then the intended page |
| 6 | Header | Google avatar/name visible |
| 7 | `/account` | Profile, Watchlist, Continue Watching, Ratings, Settings |
| 8 | Save watchlist item | Appears after reload; row exists in Supabase |
| 9 | Watch 10s of a verified title | Progress appears in Continue Watching |
| 10 | Rate a title | Rating persists after reload |
| 11 | `/watch/m-45745` signed out | Sign-in gate with Google button |
| 12 | Sign out | Session cleared; watchlist becomes local/browser view |
| 13 | Sign in again | Account watchlist restored |
| 14 | Second Google account | Cannot see first account's rows |
| 15 | Anon REST query | No access to user tables |
| 16 | Deep link `/title/m-45745` | Loads after GitHub Pages 404 redirect |
| 17 | Mobile 390px | No horizontal overflow |
| 18 | Secrets | No service-role/secret key in the deployed bundle |

**Claim “Google login works” only after checks 3–7 and 13–14 pass on the live
site.** Claim “RLS works” only after checks 8, 14 and 15 pass against the real
database.

## Rollback

- Revert the merge commit on `main` and let Pages redeploy the previous build.
- The migration is additive and idempotent; user tables can remain without
  affecting the catalogue or playback.
- Revoke/rotate the Supabase anon key and Google client secret if either was
  exposed.

## Current limitation statement

> CINEMAX now has a real Supabase/Google OAuth implementation and authenticated
> user-data layer in source, verified locally up to the Supabase authorize
> request. The public production site has **not** been rebuilt, has **no**
> working Google login, and has **no** server-backed accounts. Production
> verification is pending credentials, migration and an approved deployment.
