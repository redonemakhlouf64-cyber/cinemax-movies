# CINEMAX

A premium, IMDb-inspired entertainment discovery platform for films, television, anime and the people behind them. CINEMAX is an **original product** with its own name, visual identity, data pipeline and interface. IMDb is used only as a high-level interaction reference; no IMDb logos, trademarks, icons, source code, proprietary assets or database contents are used.

**Live site:** https://redonemakhlouf64-cyber.github.io/cinemax-movies/

![CINEMAX desktop homepage](reports/screenshots/home-desktop.png)

## What is included

- **40,015 titles** from three attributed source modules:
  - 27,610 films
  - 10,567 TV series
  - 1,838 anime approved by a conservative safety audit
- **20,000 people** generated from 82,245 discovered credits, with bidirectional title ↔ person links.
- Unified catalogue with genre, language, country, release year, decade, minimum rating, type, free-text and sort controls.
- Search dialog using **segmented letter shards**, not a full-catalogue download.
- Twelve homepage sections: trending films, popular TV, highest-rated films, highest-rated series, animation, approved anime, international drama, recently added, upcoming/new, genres, people and editorial recommendations.
- Title pages with backdrop, poster, synopsis, director, writers, producers, cast and crew, studio, country, language, ratings by source, similar titles and an explicit ratings area.
- Person pages with portrait, credited filmography including film/TV/anime labels, derived known-for, real frequent collaborators and a clear statement when biography data is unavailable.
- Real Google sign-in through Supabase, with private, per-user watchlists, favourites, 1–10 ratings/reviews and Continue Watching. Browsing stays open without an account, and signed-out data remains in the browser.
- English and Arabic interfaces with RTL support.
- Automated Playwright validation and a separate reference-design audit.
- GitHub Pages deployment with base-path-aware routing, deep-link recovery and sitemaps.

## Stack

React 18 · TypeScript · Vite 6 · React Router · CSS Modules · Lucide icons · Supabase Auth/Postgres · Node data pipeline · Playwright Core with local Chromium.

## Quick start

```bash
npm install
npm run dev
```

Production check:

```bash
npm run typecheck
npm run lint
npm run build
npm run preview
```

The committed `public/data/` directory is required. It contains generated JSON, not raw source datasets.

## Data and integrity

The counts above are generated from the source snapshots and are reported as-is. No titles, ratings, posters, biographies or birth dates are invented. Missing metadata is shown as missing or hidden.

- Anime audit: **1,838 SAFE**, **616 REVIEW**, **546 REJECTED**. Only SAFE records are published.
- People biography and birth data are **not** present in the licensed source, so those fields are omitted rather than guessed.
- No trailer is published unless a verified source provides one. The current sources do not, so trailer UI remains conditional.
- Images are remote references to attributed source CDNs; the repository does not redistribute image files.

See [DATA_SOURCES.md](DATA_SOURCES.md) for source modules, licences, provenance and the anime policy.

## Ratings and accounts — important

CINEMAX uses **Supabase Auth** for real Google sign-in and **Supabase Postgres with row-level security** for private user data.

- Signed-in users get watchlists, favourites, ratings/reviews, Continue Watching and preferences stored under their own account.
- Signed-out visitors keep a local-only experience; local data is merged into the account on first sign-in.
- Only the public Supabase URL and anon/publishable key ship in the browser. Service-role keys are rejected by the config guard and the CI secret scan.
- Community rating counts, averages and distributions are **not simulated**. Personal ratings are private.
- Verified internal playback can be gated behind sign-in; browse and title pages never require an account.

Setup and security details: [docs/AUTHENTICATION_SETUP.md](docs/AUTHENTICATION_SETUP.md) and [docs/RATINGS_ARCHITECTURE.md](docs/RATINGS_ARCHITECTURE.md).

## Audits and tests

```bash
npm run test:site        # local Chromium, screenshots + reports/validation-report.md
npm run audit:reference  # reference audit + reports/reference-design-audit.md
npm run data:validate    # pack, credit, search and safety integrity report
```

On Termux/Android the scripts use the installed `chromium-browser`; on desktop Linux set `CHROMIUM_PATH` if needed. The reference audit intentionally does **not** bypass anti-bot challenges, login walls or paywalls. At the time of writing, IMDb returned HTTP 403 to the anonymous headless session; this is recorded honestly in the report and blocked-page screenshot.

## Documentation

- [INSTALLATION.md](INSTALLATION.md) — local setup, data pipeline, browser tests.
- [DATA_SOURCES.md](DATA_SOURCES.md) — five logical source modules, provenance, licences, safety policy.
- [DEPLOYMENT.md](DEPLOYMENT.md) — GitHub Pages workflow, base paths, deep links, sitemaps.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — application and data architecture.
- [docs/AUTHENTICATION_SETUP.md](docs/AUTHENTICATION_SETUP.md) — Supabase project, Google provider, RLS and deployment variables.
- [docs/RATINGS_ARCHITECTURE.md](docs/RATINGS_ARCHITECTURE.md) — authenticated ratings and account data model.
- [reports/live-verification.md](reports/live-verification.md) — final deployed-site checks.
- [reports/validation-report.md](reports/validation-report.md) — automated local browser results.
- [reports/reference-design-audit.md](reports/reference-design-audit.md) — reference audit, including the honest HTTP 403 outcome.
- [reports/data-validation.md](reports/data-validation.md) — integrity checks.

## Licence and attribution

Application code is provided for this project. Catalogue metadata remains subject to its upstream terms: TMDB API terms and attribution, IMDb non-commercial dataset terms, TVmaze CC0 snapshot with attribution requested, and AniList API attribution. CINEMAX is not affiliated with IMDb, TMDB, TVmaze or AniList.
