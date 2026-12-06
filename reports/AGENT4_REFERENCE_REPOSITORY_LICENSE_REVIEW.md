# Agent 4 — Reference repository license and reuse review

Generated: 2026-12-06
Scope: the three repositories named in the master integration mission.

Each repository was cloned at `--depth 1` and its license file, manifest
declaration and source layout were read directly. No code from any of the three
repositories was copied into CINEMAX. Every capability described below was
implemented independently from observed behaviour and documented concepts.

---

## Summary

| Repository | Declared license | License file | Code copied into CINEMAX | Decision |
| --- | --- | --- | --- | --- |
| `php-tmdb/api` | MIT | `LICENSE` (MIT) | **None** | Concepts translated to native TypeScript |
| `truelockmc/streambert` | GPL-3.0 | `LICENSE` (GPL v3) | **None** | Independently implemented; copyleft not accepted |
| `ErickLimaS/anime-website` | CC BY-NC-SA 4.0 | `LICENSE.md` | **None** | Independently implemented; NC + SA incompatible |

---

## 1. `php-tmdb/api` — MIT

**Verified:** `composer.json` declares `"license": "MIT"` and `LICENSE` is the
MIT text carrying:

```
Copyright (c) 2013 Michael Roterman
Copyright (c) 2013 Matt Humphrey
Copyright (c) 2012 KnpLabs
Copyright (c) 2010 Thibault Duplessis
```

**What it is:** a PHP wrapper for the TMDB API v4. Source lives under `lib/`,
with `examples/<domain>/{api,model}` organised by domain — `account`,
`authentication`, `certifications`, `changes`, `collection`, `companies`,
`configuration`, `credits`, `discover`, and others. It ships an `ImageHelper`
for building image URLs, caching interfaces, pagination, language/region
filtering and adult-content filtering.

**Compatibility:** MIT is permissive and would permit reuse provided the
copyright notice and permission notice are reproduced. CINEMAX is React +
Vite + TypeScript on GitHub Pages.

**Decision: no code reused.** The library is PHP; CINEMAX has no PHP runtime
and must not gain one. Introducing a PHP dependency to satisfy a TypeScript
build would be a worse outcome than the small amount of logic involved.

**What was taken instead — concepts only, reimplemented natively:**

| Concept in `php-tmdb/api` | CINEMAX implementation |
| --- | --- |
| Domain-organised API/model split | `src/services/providers/tmdb/{client,types,images,normalize}.ts` |
| `ImageHelper` image URL construction | `src/services/providers/tmdb/images.ts` |
| Language/region filtering | `language` option on `createTmdbClient` |
| Adult-content filtering | `include_adult: false` on search calls |
| Caching interfaces | build-job caching in `scripts/lib/tmdb.mjs` |
| Error handling / status mapping | `TmdbApiError` with status + endpoint, no URL or credential in the message |
| Pagination | `pageInfo` handling in search results |

**License obligation if code were ever copied:** reproduce the MIT copyright
notice above. Not currently triggered, because nothing was copied.

---

## 2. `truelockmc/streambert` — GPL-3.0

**Verified:** `package.json` declares `"license": "GPL-3.0"` and `LICENSE` is
the full GNU General Public License v3.

**What it is:** an Electron desktop application. Its `PLAYER_SOURCES` export
in `src/utils/api.js` is a declarative source table where each entry carries
`id`, `label`, capability flags (`supportsProgress`, `progressViaFrames`,
`sourceSupportsAnime`, …) and URL builders:

```js
movieUrl: (id) => `https://…/embed/movie/${id}`,
tvUrl: (id, season, ep) => `https://…/embed/tv/${id}/${season}/${ep}`,
```

It also ships `episodeMappings.js`, `subtitles.js`, `ageRating.js`,
`tmdbFetch`, AniList helpers (`fetchAnilistData`, `isAnimeContent`,
`ANIME_DEFAULT_SOURCE`), watch history, and library/favourites management.

**Why no code was copied:** GPL-3.0 is strong copyleft. Copying its source
into CINEMAX would impose GPL-3.0 obligations on the combined distributed
work. CINEMAX is distributed as a public GitHub repository served over GitHub
Pages under its own terms; absorbing a GPL-3.0 component would either force
the whole project's license to change or place the project in breach. The
mission explicitly directs that independently implementing compatible
functionality from observed behaviour is preferred, and that is what was done.

**Deliberately not adapted at all** (out of scope regardless of license):

- Downloader / download modal functionality.
- Hoster aggregation, `NEEDS_INTERCEPT`, failover chains, hidden-link
  extraction, and user-agent spoofing (`CLEAN_USER_AGENT`).
- Ad-filtering and source-resolution mechanisms.

**Concepts taken and reimplemented independently:**

| Concept in `streambert` | CINEMAX implementation |
| --- | --- |
| Declarative source registry with URL builders | `src/services/providers/nexstream/embed.ts` (documented CodeSpecter routes only) |
| Separating provider capability flags from the player | `src/services/streaming/provider-registry.ts` (pre-existing) |
| TMDB client helper | `src/services/providers/tmdb/client.ts` |
| Anime detection separate from non-anime defaults | `src/services/providers/anilist/anime.ts` |
| Episode mapping utility | `resolveEpisodeIdentity` in `src/services/providers/anilist/anime.ts` |

The URL *shape* (`/embed/movie/{id}` and `/embed/tv/{id}/{season}/{ep}`) matches
the format CINEMAX's own provider documents. Only the single provider named in
the mission is registered — no hoster list was imported.

---

## 3. `ErickLimaS/anime-website` — CC BY-NC-SA 4.0

**Verified:** `LICENSE.md` is **Creative Commons Attribution-NonCommercial-
ShareAlike 4.0 International**. The README states at line 17:

> Please note that this project is strictly non-commercial. It is not
> permitted to generate revenue or include advertisements using this project.
> Violating this policy may result in legal actions by the respective owners
> of these intellectual properties.

**What it is:** an Express backend plus a Next.js frontend. AniList integration
lives in `backend/controllers/` — `anilistUtils/utils.js`,
`mediaInfo/anilist/mediaInfoController.js`,
`medias/anilist/mediasByParamsController.js`,
`search/anilist/searchController.js` — alongside routes for media info, media
by params and search.

**Why no code was copied:** two independent blockers.

1. **NC (NonCommercial).** The license forbids commercial use, and the
   project's own README forbids revenue and advertising outright. CINEMAX's
   licensing and future options must not be silently narrowed by a pasted
   file.
2. **SA (ShareAlike).** Derivative works must be licensed under the same
   terms, which would relicense CINEMAX's catalogue code.

Beyond the license, the project's stated restrictions are its own and were
**not** imported into CINEMAX — CINEMAX keeps its existing content policy and
is not bound by another project's non-commercial covenant.

**Also not taken:** its Next.js structure (CINEMAX stays on React + Vite) and
its Firebase authentication (CINEMAX keeps Google-only auth on the existing
provider).

**Concepts reimplemented independently in TypeScript:**

| Concept in `anime-website` | CINEMAX implementation |
| --- | --- |
| AniList metadata queries | `src/services/providers/anilist/client.ts` |
| Anime identification and title matching | `normalizeTitleForMatch`, `matchCandidate`, `selectAnimeMatch` |
| Romaji / English / native title handling | `AnimeTitleSet` in `anilist/types.ts` |
| Alternative titles | `synonyms` preserved and matched as `ALIAS` |
| Relations and sequels | `AnimeRelation` with the relation type preserved |
| Cast, staff and voice actors | `AnimeCharacterCredit`, `AnimeStaffCredit` |
| Watch progress and user lists | existing CINEMAX services (pre-existing, untouched) |

---

## Cross-cutting conclusions

1. **No PHP, no Electron, no Next.js, no Firebase** entered the project.
2. **No third-party code was copied**, so no attribution, notice-reproduction
   or copyleft obligation is currently triggered.
3. **GPL-3.0 and CC BY-NC-SA 4.0 were both assessed as unacceptable to
   import**, and the mission's guidance to reimplement independently was
   followed in both cases.
4. **MIT would have permitted reuse**, but the only candidate was PHP, which
   CINEMAX cannot host.
5. Every borrowed idea is listed above with its destination file, so the
   provenance of each design decision is auditable.
6. **No scraping, hoster aggregation, hidden-stream extraction, DRM
   circumvention or download machinery was adopted from any repository.**
