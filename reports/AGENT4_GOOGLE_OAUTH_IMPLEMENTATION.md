# AGENT4 — Google OAuth Implementation

- **Date:** 2026-12-06
- **Status:** Implemented and locally verified up to the OAuth redirect.
  **Full sign-in is blocked on credentials.**
- **Provider:** Supabase Auth brokering Google OAuth 2.0
- **Flow:** Authorization Code with PKCE, browser-managed session

## Why Supabase brokers the flow

GitHub Pages is a static host. It cannot hold an OAuth client secret or exchange
an authorization code. Supabase Auth is used as the trusted broker:

1. The browser asks Supabase to start Google OAuth.
2. Supabase redirects to Google with its own callback URL.
3. Google returns to Supabase, which validates state/PKCE and exchanges the code
   using the client secret held server-side.
4. Supabase redirects back to the CINEMAX `/auth/callback` page with a session.
5. The browser receives a short-lived session; no Google client secret and no
   service-role key ever reach the frontend.

## Implementation

| Concern | Implementation |
| --- | --- |
| Client | `@supabase/supabase-js` `createClient` with the **public anon/publishable** key |
| Persistence | `persistSession: true`, `autoRefreshToken: true`, `storageKey: 'cinemax-auth'` |
| Callback detection | `detectSessionInUrl: true` |
| Flow | `flowType: 'pkce'` |
| Initiation | `supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, queryParams: { prompt: 'select_account' } } })` |
| Callback URL | `new URL('auth/callback', base).toString()` so it works under `/cinemax-movies/` |
| Return destination | `sessionStorage['cinemax.auth.returnTo']`, same-app paths only |
| Session restore | `getSession()` on mount + `onAuthStateChange` subscription |
| Privileged identity check | `getUser()` (server-validated) before user-data reads/writes |
| Sign-out | `supabase.auth.signOut()` |
| Error mapping | Provider disabled, redirect mismatch, expiry, access denied, network |

### Files

- `src/services/supabase/client.ts` — single public client, config validation.
- `src/services/auth/config.ts` — URL/key validation, rejects `service_role` and
  `sb_secret_*`, playback-gating default.
- `src/services/auth/auth-service.ts` — OAuth initiation, session/user mapping,
  sign-out, auth-state subscription, friendly errors.
- `src/services/auth/redirect.ts` — callback URL builder, open-redirect
  prevention, OAuth error parsing, one-shot return destination.
- `src/context/AuthContext.tsx` — async auth state; no fabricated user.
- `src/components/auth/GoogleSignIn.tsx` — official-style Google button or an
  honest setup notice when unconfigured.
- `src/components/auth/SignInModal.tsx` — account entry modal; never shown on
  load; triggers real OAuth and preserves `returnTo`.
- `src/pages/Login.tsx` — dedicated sign-in page with benefits and return action.
- `src/pages/AuthCallback.tsx` — waits for the session, maps errors, redirects to
  the intended destination, and has a timeout/retry state.
- `src/App.tsx` — `/login`, `/auth/callback`, `/account` routes.

## Verified evidence

The configured-mode browser test starts a dummy public Supabase origin and
intercepts the navigation request before any network call. Clicking the real
Google button produced:

```text
https://example.supabase.co/auth/v1/authorize
  ?provider=google
  &redirect_to=http%3A%2F%2F127.0.0.1%3A4177%2Fauth%2Fcallback
  &code_challenge=JG3Zs2mCUeJMcbzLubfGGWb2_gF1afZBDFp8id24R3s
  &code_challenge_method=s256
  &prompt=select_account
```

This proves the frontend:

- calls Supabase's real `/auth/v1/authorize` endpoint,
- requests the `google` provider,
- sends the app's exact `/auth/callback` destination,
- uses PKCE (`S256`), not an implicit flow,
- does not contain or transmit a Google client secret.

The unconfigured-mode test confirms the opposite safety property: no fake Google
button is rendered, and the page explains which build variables are missing.

**What is not proven:** the Google consent screen, the Supabase code exchange,
the returned session, and profile/avatar retrieval from a real Google account.
Those require a real project and cannot be simulated honestly.

## Required configuration

### 1. Supabase project

1. Create a Supabase project.
2. Authentication → Providers → Google: enable it.
3. Paste the Google **Client ID** and **Client Secret** from Google Cloud.
4. Authentication → URL Configuration:
   - Site URL: `https://<account>.github.io/cinemax-movies/`
   - Redirect allow list: `https://<account>.github.io/cinemax-movies/auth/callback`
   - Development: `http://localhost:5173/auth/callback`

### 2. Google Cloud OAuth client

- Application type: **Web application**
- Authorized JavaScript origin: `https://<project-ref>.supabase.co`
- Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`

Google redirects to Supabase, not directly to GitHub Pages. The app callback is
configured in Supabase's redirect allow list.

### 3. Public build variables

Set these as GitHub Actions **repository variables** (not secrets — they are
public by design) or in a local `.env`:

```dotenv
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon or sb_publishable_ key>
VITE_REQUIRE_AUTH_FOR_PLAYBACK=true
```

`VITE_REQUIRE_AUTH_FOR_PLAYBACK` defaults to `true` whenever Supabase is
configured. Set it to `false` only if anonymous playback is an explicit product
decision.

The deploy workflow maps `vars.VITE_SUPABASE_URL`,
`vars.VITE_SUPABASE_ANON_KEY` and `vars.VITE_REQUIRE_AUTH_FOR_PLAYBACK` into the
build. `.env.example` documents the same names.

### 4. Database

Apply `supabase/migrations/202612050001_agent4_profiles_and_user_data.sql` to the
same project. It is idempotent. See
`reports/AGENT4_SUPABASE_SECURITY_AUDIT.md`.

## Safety properties

- **No client secret in the bundle.** Only the public anon/publishable key is
  accepted; the validator rejects `service_role`, `sb_secret_*`, and malformed
  JWTs.
- **No fabricated identity.** `AuthUser` is derived from Supabase's `User`
  object. There is no localStorage fallback that can mint a user.
- **No open redirect.** `sanitizeReturnTo` accepts only single-slash same-app
  paths and refuses `/login`, `/auth/callback`, `//host`, and backslashes.
- **No token in a custom app key.** Supabase owns session storage under
  `cinemax-auth`; the app only stores the one-shot return path.
- **Errors are surfaced.** Provider-disabled, redirect-mismatch, expired-link,
  denied-access and network failures have specific messages and a retry path.
- **Unconfigured builds stay honest.** They show a setup blocker, not a button
  that cannot work.

## Remaining work before claiming “Google login works”

1. Create the Supabase project and Google OAuth client.
2. Apply the migration.
3. Build with the three variables.
4. Sign in with a real Google account in a real browser.
5. Confirm the avatar/name appears in the header and `/account`.
6. Confirm a second account cannot see the first account's rows.
7. Confirm sign-out clears the session, and a reload restores it before sign-out.
8. Deploy and repeat the same checks on
   `https://redonemakhlouf64-cyber.github.io/cinemax-movies/`.
