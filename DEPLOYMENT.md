# Deployment — GitHub Pages

## Live target

- Repository: `redonemakhlouf64-cyber/cinemax-movies`
- Project Pages URL: https://redonemakhlouf64-cyber.github.io/cinemax-movies/
- Base path: `/cinemax-movies/`
- Build output: `dist/` (committed source plus generated `public/data/`)

If the repository is renamed, update the base path and the sitemap origin.

## Automated workflow

`.github/workflows/deploy.yml` runs on pushes to `main` and manual dispatch:

1. Checkout.
2. Node 22 with npm cache.
3. `npm ci`.
4. `npm run lint`.
5. `npm run typecheck`.
6. `npm run build` with:
   - `BASE_PATH=/cinemax-movies/`
   - `SITE_URL=https://redonemakhlouf64-cyber.github.io`
   - `VITE_SUPABASE_URL` (repository variable)
   - `VITE_SUPABASE_ANON_KEY` (repository variable, public key only)
   - `VITE_REQUIRE_AUTH_FOR_PLAYBACK` (optional repository variable)
7. Upload `dist/` as a Pages artifact.
8. Deploy with GitHub Pages.

Enable **Settings → Pages → Build and deployment → Source: GitHub Actions** once.

## Authentication variables

Google sign-in and account sync require a Supabase project. Add the public
values as **repository variables** under **Settings → Secrets and variables →
Actions → Variables**:

| Variable | Required | Notes |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | for auth | `https://<ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | for auth | Public anon or `sb_publishable_…` key |
| `VITE_REQUIRE_AUTH_FOR_PLAYBACK` | optional | Defaults to `true` when Supabase is configured |

Never add `SUPABASE_SERVICE_ROLE_KEY`, an `sb_secret_…` key or a Google client
secret to this workflow. Apply
`supabase/migrations/202612050001_agent4_profiles_and_user_data.sql` and
configure the Google provider and callback URL first. Full instructions:
[docs/AUTHENTICATION_SETUP.md](docs/AUTHENTICATION_SETUP.md).

## Why the base path matters

Vite's `base`, React Router's `basename`, asset URLs, the deep-link `404.html`, sitemap URLs and the service worker-free static routing all depend on it.

Local default:

```bash
npm run build   # base "/"
```

Project Pages:

```bash
BASE_PATH=/cinemax-movies/ \
SITE_URL=https://redonemakhlouf64-cyber.github.io \
npm run build
```

## Deep links

GitHub Pages does not rewrite unknown paths to `index.html`. Postbuild writes `dist/404.html` with the configured base:

1. Save the requested path, query and hash in `sessionStorage`.
2. Redirect to the base path.
3. The app restores the saved route after boot.

Test a deployed deep link such as:

```text
https://redonemakhlouf64-cyber.github.io/cinemax-movies/title/m-603
```

It must survive the 404 redirect and render The Matrix, not the 404 screen.

## Sitemaps and robots

Postbuild reads generated title/person packs and writes:

- `sitemap-pages-*.xml`
- `sitemap-titles-*.xml` (split under 50k URLs)
- `sitemap-people-*.xml`
- `sitemap.xml` (index)
- `robots.txt` pointing to the sitemap index

`SITE_URL` must be the origin only, without a trailing slash.

## Custom domain / user Pages

For a root deployment:

```bash
BASE_PATH=/ SITE_URL=https://your-domain.example npm run build
```

For a custom domain, add `public/CNAME` containing the domain and update the workflow environment variables. Do not use the project base path with a root custom domain.

## Verification after deployment

The current deployment was checked on 2026-12-04: homepage HTTP 200, 14 H2 sections, 180 poster images; the `/title/m-603` deep link restored to The Matrix; cast, crew, producer and TMDB source labels rendered; a live search used shards with no failed shard requests; and the sitemap index was valid. See `reports/live-verification.md`.

Manual commands:

```bash
curl -I https://redonemakhlouf64-cyber.github.io/cinemax-movies/
curl -I https://redonemakhlouf64-cyber.github.io/cinemax-movies/assets/  # expect a representative asset path
curl -I https://redonemakhlouf64-cyber.github.io/cinemax-movies/title/m-603
```

Then run a browser check against the live URL:

```bash
CHROMIUM_PATH=/usr/bin/chromium BASE_URL=https://redonemakhlouf64-cyber.github.io/cinemax-movies/ npm run test:site
```

`scripts/validate-site.mjs` currently starts a local preview and reads `dist/index.html`; for live verification, use the same checks against the deployed URL or adapt the base constant. The report must distinguish local preview from live production.

## Repository size

Generated data is about 200+ MB. GitHub accepts it under normal repository limits and Pages limits, but first push/clone is large. Keep `.data-cache/` (about 756 MB) out of Git; it is already ignored.

## Rollback

Redeploy an earlier commit through **Actions → Deploy CINEMAX → Run workflow** after checking out/reverting, or revert the commit on `main`. Pages keeps the previous successful deployment until a new one completes.
