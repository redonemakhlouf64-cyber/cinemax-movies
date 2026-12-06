# Authentication setup

CINEMAX uses **Supabase Auth** for Google sign-in and **Supabase Postgres**
for private user data. This document is the exact setup required before Google
sign-in or account sync can be claimed to work.

> Nothing in this repository invents credentials. If the steps below are not
> completed, the UI shows an honest “Google sign-in is not configured” notice
> instead of a fake account flow.

## 1. Create or choose a Supabase project

You need the project URL and the **public** anon / publishable key. Both are
safe to expose because row-level security protects the data. Never use the
`service_role` key or an `sb_secret_…` key in the browser.

## 2. Apply the database migration

Apply:

```
supabase/migrations/202612050001_agent4_profiles_and_user_data.sql
```

It is idempotent and creates:

| Table | Purpose |
| --- | --- |
| `profiles` | Display name and avatar per user |
| `watchlists` | Watchlist and favourites (`kind`) |
| `user_ratings` | Private 1–10 score and optional review |
| `watch_progress` | Continue Watching position |
| `user_preferences` | Language / subtitle preferences |

Every table has RLS enabled, anonymous access revoked, owner-only policies, and
`user_id` defaults to `auth.uid()`. A trigger creates a profile when a new auth
user appears, and a backfill handles pre-existing users.

Apply it with the Supabase CLI:

```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

Or paste it into the Supabase SQL editor once.

## 3. Configure Google as a provider

1. In Google Cloud Console → **APIs & Services → Credentials**, create an
   **OAuth client ID** of type **Web application**.
2. Add the authorized JavaScript origin(s):
   - `https://redonemakhlouf64-cyber.github.io`
   - `http://localhost:5173` (local development)
3. Add the authorized redirect URI that Supabase shows you:
   - `https://YOUR-PROJECT-ref.supabase.co/auth/v1/callback`
4. In Supabase → **Authentication → Providers → Google**, enable Google and
   paste the client ID and client secret. The secret stays in Supabase only.
5. In Supabase → **Authentication → URL Configuration**:
   - Site URL: `https://redonemakhlouf64-cyber.github.io/cinemax-movies/`
   - Redirect URLs add:
     - `https://redonemakhlouf64-cyber.github.io/cinemax-movies/auth/callback`
     - `http://localhost:5173/auth/callback`

The callback URL must match exactly, including the `/cinemax-movies/` base path
on GitHub Pages. A mismatch produces `redirect_uri_mismatch`.

## 4. Build variables

Local development — copy `.env.example` to `.env.local` and fill in:

```bash
VITE_SUPABASE_URL=https://YOUR-PROJECT-ref.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR-PUBLIC-ANON-OR-PUBLISHABLE-KEY
VITE_REQUIRE_AUTH_FOR_PLAYBACK=true
```

GitHub Pages — add repository **variables** (not secrets) under
**Settings → Secrets and variables → Actions → Variables**:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_REQUIRE_AUTH_FOR_PLAYBACK` (optional; defaults to true when configured)

The deploy workflow passes them to the build. They are public by design.

## 5. OAuth return path on GitHub Pages

The callback is `/<repo>/auth/callback?code=…`. GitHub Pages serves
`404.html`, which stores the full path and query in `sessionStorage`, redirects
to the app shell, and `index.html` restores the URL before React starts. The
Supabase client is created with PKCE and `detectSessionInUrl`, so it exchanges
the code and the session is restored.

The return destination is stored separately and sanitised: only same-app paths
are accepted, and `/login` and `/auth/callback` are blocked to prevent loops.

## 6. Verify honestly

Before claiming production is working:

1. `npm run typecheck && npm run lint && npm run build`
2. `npm run test:auth && npm run test:secrets`
3. Deploy, open the site in a private window, click **Continue with Google**,
   complete Google consent, and confirm:
   - the callback returns to the intended page;
   - the navbar shows the Google name/avatar;
   - refresh keeps the session;
   - a watchlist/rating/progress change appears in `/account`;
   - a second account cannot see the first account’s rows;
   - sign-out clears the session.
4. If any step fails, record the exact error in
   `reports/AGENT4_PRODUCTION_VERIFICATION.md` rather than describing it as done.

## Security notes

- The app refuses keys containing `service_role` or `sb_secret`.
- `scripts/scan-secrets.mjs` fails CI if a secret-looking value is committed.
- RLS is the authority; client-provided user ids are also checked against
  `auth.getUser()` before writes.
- No OAuth token or Google password is stored in a custom CINEMAX key.
