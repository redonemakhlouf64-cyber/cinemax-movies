# Installation and local development

## Requirements

- Node.js 22 LTS (Node 20.19+ should work; CI uses 22)
- npm 10+
- Roughly 1 GB of free space if you regenerate data (the raw cache is about 756 MB)
- Chromium/Chrome for browser validation (optional for normal development)

A fresh clone already contains `public/data/`, so the site can be built without downloading the raw datasets.

## Install and run

```bash
npm install
npm run dev
```

Vite prints the local URL. The default base path is `/`, so routes are `/browse`, `/title/m-603`, and so on.

## Production build

```bash
npm run typecheck
npm run lint
npm run build
npm run preview
```

`npm run build` runs TypeScript, Vite and `scripts/postbuild.mjs`. Postbuild:

- writes a base-path-aware `404.html` that restores deep links through `sessionStorage`;
- creates sitemap files plus a sitemap index;
- writes `robots.txt` with the sitemap location;
- adds `.nojekyll`.

## Testing

### Browser validation

```bash
npm run test:site
```

The script builds nothing by itself; run `npm run build` first. It starts `vite preview` on port 4175 using the base path detected from `dist/index.html`, launches Chromium through `scripts/lib/browser.mjs`, checks 32 behaviours, and writes:

- `reports/validation-report.md`
- `reports/validation-results.json`
- `reports/screenshots/*.png`

The validation covers homepage rendering, navigation labels, segmented search, a real search result, title and person routes, local watchlist, local rating persistence, filters, 404 handling, mobile overflow, mobile menu, console errors and failed app/data requests.

### Reference design audit

```bash
npm run audit:reference
```

This visits the public reference with an ordinary anonymous browser session. It does not bypass anti-bot checks, authenticate, or access paywalled content. Output:

- `reports/reference-design-audit.md`
- `reports/reference-audit.json`
- reference screenshot, or a blocked-page screenshot with an honest status.

### Chromium path

`scripts/lib/browser.mjs` checks:

1. `CHROMIUM_PATH`
2. Termux `chromium-browser`
3. common Linux Chrome/Chromium paths

On Android/Termux, Playwright does not officially support `process.platform === 'android'`. The helper changes only the platform string used for Playwright cache-path selection and launches the explicitly supplied system Chromium binary. This is an environment compatibility shim, not a browser or site security bypass.

Example:

```bash
CHROMIUM_PATH=/usr/bin/chromium npm run test:site
```

## Regenerating data

The pipeline is not needed for normal site development. It downloads large snapshots into the gitignored `.data-cache/`.

```bash
npm run data:fetch
npm run data:anime
npm run data:import
npm run data:validate
```

Individual scripts:

| Script | Purpose |
| --- | --- |
| `scripts/fetch-datasets.mjs` | Downloads and verifies TMDB, IMDb, TVmaze, AniList and credits snapshots. |
| `scripts/import-anime.mjs` | Applies the conservative anime safety policy and writes the audit log. |
| `scripts/import-movies.mjs` | Builds film, TV, anime and people records; writes packs, indexes, sitemaps inputs and homepage data. |
| `scripts/validate-data.mjs` | Verifies pack hashing, counts, provenance, credits, search shards and anime safety; writes `reports/data-validation.md`. |
| `scripts/postbuild.mjs` | Writes deployment artefacts after Vite. |

The import step is deterministic for the given snapshots. Generated `public/data/` is committed so CI does not need the 756 MB cache.

## Environment variables

| Variable | Used by | Purpose |
| --- | --- | --- |
| `BASE_PATH` | Vite, postbuild, preview | Project Pages base, e.g. `/cinemax-movies/`. Default `/`. |
| `SITE_URL` | postbuild | Canonical origin for sitemap/robots URLs. |
| `CHROMIUM_PATH` | browser scripts | Explicit Chromium/Chrome executable. |
| `PORT` | validation/audit scripts | Override preview ports 4175/4176. |
| `REFERENCE_URL` | reference audit | Override the reference URL. |

## Troubleshooting

- **Blank page on a project Pages URL** — the build must use `BASE_PATH=/cinemax-movies/`; `BrowserRouter` and postbuild both consume the Vite base.
- **Deep link 404** — GitHub Pages serves `404.html`; postbuild injects the correct base. Verify the deployed `404.html` contains your repository path.
- **Remote posters slow or missing** — images are referenced from source CDNs, not bundled. Run `npm run test:site` to see failed requests and broken visible images.
- **Playwright says unsupported platform** — use `scripts/lib/browser.mjs` rather than importing `playwright-core` directly on Android.
