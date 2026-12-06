# Ratings and account data architecture

## What the product does

- Personal score: integer 1–10, one record per user per title.
- Optional short review (stored alongside the score).
- Signed-in users write to Supabase; the row is owned by the authenticated user.
- Signed-out visitors write to a local adapter (`cinemax-ratings-v1`), and local data is imported into the account on first sign-in if the account has no rating for that title.
- Watchlist, favourites, ratings and playback progress all follow the same account-first / local-fallback model.
- No fictitious community average, vote count, histogram or “verified” badge is shown.

## Authenticated path

`src/services/user-data.ts` is the data boundary:

```ts
fetchProfile(userId)
updateDisplayName(userId, displayName)
fetchWatchlist(userId, kind)
addToWatchlist(userId, item, kind)
removeFromWatchlist(userId, titleId, kind)
fetchRatings(userId)
fetchRating(userId, titleId)
saveRemoteRating(userId, titleId, title, score, review?)
deleteRemoteRating(userId, titleId)
fetchProgress(userId)
saveRemoteProgress(userId, entry)
deleteRemoteProgress(userId, titleId, sourceId)
clearRemoteProgress(userId)
fetchPreferences(userId)
savePreferences(userId, preferences)
```

Before every privileged call, `assertUserId` asks Supabase Auth for the current server-validated user and refuses a mismatched client id. Row-level security is still the final authority:

- every table is owned by `auth.uid()`;
- `user_id` defaults to `auth.uid()`;
- insert, update and delete policies re-check ownership;
- anonymous roles are revoked;
- deleting the auth user cascades to their rows.

## Local fallback

`src/services/ratings.ts` remains the anonymous adapter:

```ts
getRating(titleId): LocalRating | null
saveRating(titleId, score, review?): LocalRating
removeRating(titleId): void
localDistribution(): number[]
```

Watchlists and progress use `localStorage` keys in their contexts. Signed-in state always takes precedence; if a remote request fails, the UI reports the error rather than silently pretending success.

## UI states

- No rating: prompt and 1–10 scale.
- Selected score: highlighted control, save enabled.
- Saving: disabled controls and a spinner.
- Saved: confirmation plus the existing score and a remove action.
- Account vs browser: the badge says “Saved to your account” or “Saved in this browser”.
- Failure: an inline error with a retry path; optimistic values are rolled back.
- Distribution: shown only from real local records, labelled as the user’s own distribution.
- Community panel: explains that no community votes are collected or simulated.

## Security invariants

- Only public Supabase values are shipped: URL plus anon/publishable key.
- Service-role, `sb_secret_…`, Google client secrets and private keys must never enter the repository; `npm run test:secrets` enforces this.
- The OAuth return destination is restricted to same-app paths and cannot loop back to `/login` or `/auth/callback`.
- No Google password or OAuth token is handled by CINEMAX code; Supabase manages the PKCE exchange and session.
