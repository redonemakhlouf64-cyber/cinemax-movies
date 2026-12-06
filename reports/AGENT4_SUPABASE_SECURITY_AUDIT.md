# AGENT4 — Supabase Security Audit

- **Date:** 2026-12-06
- **Scope:** Auth configuration, user-data boundary, Postgres schema/RLS,
  OAuth redirect handling, secret exposure, CI guards
- **Result:** Design and client-side controls are in place and locally tested.
  **Live RLS enforcement is not yet verified** because the migration has not been
  applied to a real Supabase project.

## Threat model

| Asset | Threat | Control |
| --- | --- | --- |
| User watchlist, ratings, progress | Another signed-in user reads/writes it | RLS `auth.uid() = user_id` on every operation; no anon grants |
| Auth session | Token theft / replay | Supabase-managed session, PKCE, short-lived access token + refresh; no custom token storage |
| Google client secret / service role | Leaks into the public bundle | Secret never used client-side; validator rejects `service_role`/`sb_secret_*`; CI scan |
| OAuth return path | Open redirect after login | Same-app path sanitizer; refuses `//`, `\`, `/login`, `/auth/callback` |
| Profile fields | Stored XSS via display name/avatar | Values rendered as text/`src` attributes by React; no `dangerouslySetInnerHTML` |
| User identity | Forged client `user_id` | `user_id` defaults to `auth.uid()`; RLS `WITH CHECK` re-validates; service calls require `getUser()` match |
| Cross-account data resurrection | Local mirror re-imports deleted remote rows | After sync the local mirror is replaced by the merged account state; deletions are not re-imported on the next sign-in |

## Database schema

Migration:
`supabase/migrations/202612050001_agent4_profiles_and_user_data.sql`
(idempotent; safe to re-run).

| Table | Key | Purpose |
| --- | --- | --- |
| `public.profiles` | `id uuid PK → auth.users(id) on delete cascade` | Display name + avatar, created automatically |
| `public.watchlists` | `(user_id, title_id, kind) PK`, `kind in ('watchlist','favorite')` | Watchlist and favourites share one owner-scoped table |
| `public.user_ratings` | `(user_id, title_id) PK`, `score 1..10`, `review ≤ 4000` | Personal ratings |
| `public.watch_progress` | `(user_id, title_id, source_id) PK` | Continue Watching; position/duration ≥ 0 |
| `public.user_preferences` | `user_id PK` | Language/subtitle preferences |

All tables:

```sql
alter table public.<table> enable row level security;
revoke all on public.<table> from anon;
grant select, insert, update, delete on public.<table> to authenticated;
```

Policies are owner-only for `select`, `insert`, `update` and `delete`:

```sql
using (auth.uid() = user_id)          -- select/update/delete
with check (auth.uid() = user_id)     -- insert/update
```

For `profiles`, the owner column is `id`, so the policy uses `auth.uid() = id`.

### Triggers

- `cinemax_touch_updated_at()` sets `updated_at = now()` before update on
  profiles, ratings, progress and preferences.
- `cinemax_handle_new_user()` is `security definer` with
  `set search_path = public`, runs after insert on `auth.users`, and creates a
  profile from Google metadata (`full_name`/`name`, `avatar_url`/`picture`).
- A backfill insert creates profiles for users that existed before the migration.

### Constraints

- `profiles.display_name`: null or 1–80 characters.
- `user_ratings.score`: 1–10; review ≤ 4000 characters.
- `watch_progress.media_type`: `movie | series | anime`; position/duration ≥ 0.
- `watchlists.kind`: `watchlist | favorite`.
- Foreign keys cascade on user deletion.

## Client data boundary

`src/services/user-data.ts` is the only module that touches user tables.

- **No client-supplied owner IDs are trusted.** `assertUserId(expected)` calls
  `supabase.auth.getUser()` (server-validated) and requires it to match the UI's
  current user before any read/write. Result is cached for 30 seconds.
- **RLS remains the final authority.** Even if the UI passed a wrong id, the
  database would reject it.
- **Payloads are validated.** Watchlist items are checked with
  `isTitleSummary`; ratings are clamped/validated; rows are mapped explicitly.
- **Errors are surfaced** as `UserDataError`; the UI shows sync failures instead
  of pretending a write succeeded.

## Auth configuration boundary

`src/services/auth/config.ts`:

- Accepts only `https:` URLs (plus `http://localhost` / `127.0.0.1` for dev).
- Accepts legacy anon JWTs or `sb_publishable_*` keys.
- Rejects `service_role`, `sb_secret_*`, short/malformed keys.
- `configured` is true only when URL and public key are both valid.
- Playback gating defaults to `configured`.

`src/services/supabase/client.ts` creates a single client with
`persistSession`, `autoRefreshToken`, `detectSessionInUrl`,
`flowType: 'pkce'` and `storageKey: 'cinemax-auth'`. It never reads a
server-side credential.

## Redirect and callback safety

`src/services/auth/redirect.ts`:

- `sanitizeReturnTo()` accepts only paths beginning with a single `/`.
- Rejects `//evil.example`, backslashes, absolute URLs, and the auth routes
  themselves.
- Strips the project base path so `/cinemax-movies/title/x` becomes
  `/title/x` before storage.
- `consumeReturnTo()` removes the stored path after use.
- `readAuthCallbackError()` reads errors from both query and fragment;
  `friendlyAuthError()` maps redirect mismatch, disabled provider, expiry and
  access denied.

## Secret handling and CI

- `.env`, `.env.*` ignored except `.env.example`.
- `scripts/scan-secrets.mjs` scans tracked source/config for `service_role`,
  `sb_secret_`, private keys, Google client secrets and long credential-looking
  strings. Current result: **passed**.
- `.github/workflows/deploy.yml` runs `test:auth`, `test:i18n` and
  `test:secrets` before building.
- Supabase build values are repository **variables**, not secrets, because the
  URL and anon/publishable key are public by design.
- The service-role key is never needed by this app. If an operator pastes one
  into `VITE_SUPABASE_ANON_KEY`, the build falls back to the honest setup notice
  rather than shipping it.

## Verified locally

| Check | Result |
| --- | --- |
| `npm run test:auth` | 19/19 pass (config validation, return-path safety, OAuth error mapping) |
| `npm run test:secrets` | Pass: no secret material found |
| `npm run test:i18n` | 335 used keys present in both languages (481/481) |
| Configured browser test | OAuth authorize uses `provider=google`, PKCE S256, correct callback |
| Unconfigured browser test | No fake Google button; setup notice shown |
| `npm run test:site` | 53/53 pass (catalogue, player, subtitles, mobile) |

## Not verified (blocked)

1. **RLS on a real database.** Static review cannot prove Postgres policy
   behavior. The migration must be applied and tested with two real accounts.
2. **Token exchange and session issuance.** Requires a real Supabase project and
   Google client.
3. **Anon access rejection.** Must be confirmed with the anon key against the
   live REST API.

### Recommended live acceptance test

1. Apply the migration.
2. Sign in as user A; add a watchlist item, rate a title, watch 10 seconds.
3. Sign in as user B in a private window; confirm B cannot see A's rows.
4. Using the anon key with no session, query each table and confirm an empty
   result / permission error.
5. Using user A's access token, attempt to insert a row with B's `user_id` and
   confirm the `WITH CHECK` rejection.
6. Delete a watchlist row and confirm it does not return after a reload.

Until those steps are run, the correct claim is **“RLS is implemented and
reviewed, not live-verified.”**

## Residual risks

- Preferences are modelled but not yet wired to the player.
- The local mirror keeps watchlist/progress/rating metadata in `localStorage`;
  it contains no tokens, but it is readable by anyone with device access.
- No user-facing account deletion/export flow yet (cascade delete exists).
- Google avatar URLs are third-party images; rendered with
  `referrerPolicy="no-referrer"` and no HTML injection.
- The public anon key is intentionally public; security depends on RLS and on
  keeping the service-role key out of the frontend.
