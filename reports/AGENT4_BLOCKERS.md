# AGENT 4 — blockers

Updated: 2026-12-05

## B-001 — Concurrent uncommitted work in the main worktree

The main worktree contains active playback, portrait-repair and Agent 2
research changes. They pass local tests but are not a coherent reviewed commit.
Do not release them until the owner finishes and the integration is reviewed.

**Unblocks when:** the owning session commits or explicitly hands over the work,
or those files are left out of the release.

## B-002 — 30 MB browse payload

`public/data/browse/all.json` is 30 MB raw. The page now paints quickly, but
filtering still waits for the full payload. This is a data-pipeline fix
(sharding or a compact columnar index), not a React-only fix.

**Unblocks when:** the import pipeline emits a small first-page index and the
client loads further shards on demand.

## B-003 — Google sign-in removed

Resolved on 2026-12-08. Google sign-in was permanently removed rather than
configured. The auth scaffold, modal, service, context, and watch gate no longer
exist. Browsing and playback are open without an account.

**Do not reintroduce** Google OAuth or any replacement login provider without
explicit product approval. See `reports/GOOGLE_LOGIN_REMOVAL.md`.

## B-004 — No verified HD/2K/4K source

All 26 verified sources measured SD. No authorized HD/2K/4K source has been
imported. A quality ladder must not be shown for a single progressive MP4.

**Unblocks when:** a rights-cleared source with measured renditions is added and
played in Chromium.

## B-005 — Subtitle coverage

Only 15 verified tracks (Sintel). No subtitle-provider credential is configured.
Do not claim broad multilingual subtitle coverage.

**Unblocks when:** a licensed provider or locally generated, reviewed tracks are
imported.

## B-006 — Playwright MCP unavailable; wrangler unusable on Android

The project’s own Playwright helper works. The Playwright MCP server exits with
code 1. `wrangler` cannot run because `workerd` has no Android arm64 binary.
`cf` is available but CINEMAX does not need Cloudflare.

**Impact:** none for GitHub Pages. Use the project’s browser scripts.
