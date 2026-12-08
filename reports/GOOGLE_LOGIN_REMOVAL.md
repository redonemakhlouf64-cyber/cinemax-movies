# Google login removal — CINEMAX

Date: 2026-12-08
Branch: `agent4/remove-google-login`
Base: `origin/main` at `e35e98a`

## Summary

Google sign-in / Google OAuth was removed from the CINEMAX web application. It
was never a configured provider in this static release, but the frontend carried
a Google Identity Services modal and a watch-only login gate. Both are gone.

Visitors can browse and open the existing player without any account prompt.
The local watchlist and personal ratings remain device-local and unchanged.

## Removed

| File / surface | Change |
| --- | --- |
| `src/components/auth/SignInModal.tsx` | Deleted |
| `src/components/auth/SignInModal.module.css` | Deleted |
| `src/context/AuthContext.tsx` | Deleted |
| `src/services/auth/auth-service.ts` | Deleted |
| `src/App.tsx` | Removed `AuthProvider` wrapper |
| `src/pages/TitleDetails.tsx` | Removed `useAuth`, sign-in state, watch-link interrupt, and `SignInModal` |
| `src/i18n.ts` | Account copy now says no account is required; no sign-in wording |
| `package.json` | Added the no-Google regression test to the unit suite |

No Google OAuth callback, redirect, session-initiation route, client id, client
secret, GIS script tag, or Google button mount point remains.

## Provider-side configuration

- No Supabase authentication is used by this application.
- No Google OAuth client id or secret is read by the app or CI.
- No Google provider entry exists in the repository or deployment workflow.
- The live site is a static GitHub Pages build; there is no backend auth
  dashboard change to make.

## Tests

| Gate | Result |
| --- | --- |
| `npm run typecheck` | PASS |
| `npm run lint` | PASS, 0 errors (6 pre-existing fast-refresh warnings) |
| `npm run test:providers:unit` | PASS, 62/62 |
| `npm run data:validate` | PASS, 0 errors, 1 expected withheld-anime warning |
| `npm run test:policy` | PASS, 42/42 |
| `npm run build` | PASS |
| `npm run test:site` | PASS, 57/57 including no-Google checks |
| `npm run test:providers:browser` | PASS, 17/17 |

The browser suite now asserts:

- no Google sign-in UI on the homepage;
- no Google script or iframe;
- no Google identity network request;
- the account menu is local-only and contains no Google auth;
- the watch action opens `/watch/m-45745` without a sign-in dialog.

The built output was also scanned for `accounts.google.com`,
`google-signin-button`, `signInWithGoogle`, `Google Identity Services`,
`AuthProvider`, and `SignInModal`; none were present. Remaining `Google` strings
in the data files are catalogue/provider metadata such as “Google Play”, not
authentication.

## Deployment

- Commit: pending
- Merge / deployment run: pending
- Live URL: https://redonemakhlouf64-cyber.github.io/cinemax-movies/

Live verification will be recorded here after deployment.
