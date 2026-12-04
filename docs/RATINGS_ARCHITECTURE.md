# Ratings and accounts architecture

## What the static release actually does

- Personal score: integer 1–10.
- Optional short review, maximum 600 characters.
- Stored under `cinemax-ratings-v1` in the current browser's `localStorage`, keyed by title ID.
- Watchlist stored separately under `cinemax-watchlist-v1`.
- No network transmission.
- Clearing browser storage removes the data.
- No cross-device sync, account recovery or server moderation.

The interface states this on the title page and in the account menu.

## What it deliberately does not do

- It does not show a community average, vote count, histogram or “verified” badge.
- It does not treat local votes as community votes.
- It does not claim secure persistence on GitHub Pages.
- It does not implement client-side “duplicate-vote protection” as if it were a security control. One local record per title is replaced on edit; that is a local UX rule, not server-side ballot integrity.

## Adapter boundary

`src/services/ratings.ts` exposes:

```ts
interface LocalRating {
  titleId: string
  score: number
  review?: string
  updatedAt: string
}

getRating(titleId): LocalRating | null
saveRating(titleId, score, review?): LocalRating
removeRating(titleId): void
localDistribution(): number[]
```

A future backend should preserve the UI contract while changing the implementation:

- authenticated user identity and session;
- server-side validation of title ID and score range;
- one ballot per authenticated user per title, enforced server-side;
- moderation/rate limits for reviews;
- aggregate counts/averages returned only when they come from real stored votes;
- explicit loading/error states and privacy disclosure;
- no fabricated fallback numbers when the API fails.

## UI states

- No rating: prompt and 1–10 scale.
- Selected score: highlighted control, save enabled.
- Saved: confirmation plus existing score and remove action.
- Distribution: shown only from real **local** records, explicitly labelled “on this device.”
- Community panel: explanatory dashed panel stating no backend is configured.

## Why this approach

A static host cannot provide secure authentication or tamper-resistant voting. Pretending otherwise would mislead users. The release therefore offers a genuinely useful local feature and a clearly bounded architecture for a future service.
