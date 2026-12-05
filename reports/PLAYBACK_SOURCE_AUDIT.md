# Playback source audit

Generated: 2026-12-05
Registry: `public/data/streaming/sources.json` · Policy: `config/public-domain-films.json`

---

## 1. Headline

| Metric | Count |
| --- | ---: |
| Registered playback sources | **26** |
| `INTERNAL_PLAYBACK_ALLOWED` | **26 (100%)** |
| `EXTERNAL_ONLY` | 0 |
| `PERMISSION_UNKNOWN` | 0 |
| `NOT_AUTHORIZED` | 0 |
| `BROKEN` | 0 |
| `UNAVAILABLE` | 0 |
| Sources with recorded licence evidence | **26 (100%)** |
| Sources with recorded rights holder | **26 (100%)** |
| Sources with ranged-request proof (HTTP 206) | **26 (100%)** |
| Titles publicly playable | **26 / 87,227** |

**Only sources that cleared every check are playable.** Nothing is playable by
default.

---

## 2. Licence breakdown

| Licence | Sources |
| --- | ---: |
| Public domain mark 1.0 | **24** |
| CC BY 3.0 | **1** (Sintel) |
| CC0 1.0 | **1** |
| **Total** | **26** |

| Provider | Sources |
| --- | ---: |
| Internet Archive | **25** |
| Blender Foundation open movie | **1** |

Every source is either public domain or Creative Commons. **No commercial,
restricted or unlicensed stream is registered.**

---

## 3. The gate — what a source must prove

From `config/public-domain-films.json` → `policy`:

> Only items whose Internet Archive item metadata declares a public-domain mark,
> public-domain licence, CC0 or CC BY licence are included. US public-domain
> status is recorded per item; users outside the stated jurisdiction must verify
> local law. No item is used as a substitute for an unverified copyrighted film.

### Evidence recorded per source

| Field | Purpose |
| --- | --- |
| `license` / `licenseUrl` | the licence itself, with a resolvable URL |
| `rightsHolder` | who owns the work |
| `jurisdiction` | where the public-domain claim applies |
| `allowedRegions` | territory restriction (`"*"` = worldwide for these) |
| `evidence.itemUrl` | the archive item the claim came from |
| `evidence.metadataLicense` | licence of the metadata itself |
| `evidence.fileMd5` | integrity check on the exact file |
| `evidence.fileSize` | expected byte size |
| `evidence.httpStatus` | **206** — proves ranged requests work |
| `evidence.finalUrl` | the resolved CDN URL after redirects |

### Technical verification

| Check | Result |
| --- | --- |
| URL is HTTPS | ✅ 26/26 |
| Ranged request succeeds (206) | ✅ 26/26 |
| Browser-compatible MIME (`video/mp4`) | ✅ 26/26 |
| File integrity (MD5 recorded) | ✅ 26/26 |
| Duration known | ✅ 26/26 |

---

## 4. Status semantics — and why the others are empty

| Status | Meaning | Count | Why zero |
| --- | --- | ---: | --- |
| `INTERNAL_PLAYBACK_ALLOWED` | licence + technical checks passed | **26** | — |
| `EXTERNAL_ONLY` | may link out, not embed | 0 | no source is merely link-only |
| `PERMISSION_UNKNOWN` | not yet assessed | 0 | nothing was registered unassessed |
| `NOT_AUTHORIZED` | assessed and refused | 0 | refused items are never registered |
| `BROKEN` | licence ok, technically fails | 0 | failing URLs are dropped at build |
| `UNAVAILABLE` | temporarily unreachable | 0 | checked at build time |

**The empty columns are the point.** A registry where every entry is
`INTERNAL_PLAYBACK_ALLOWED` means nothing was admitted without proof — not
that nothing was rejected. Rejections happen *before* registration, in
`import-movies.mjs` and the config gate.

---

## 5. What is NOT playable

| | Count |
| --- | ---: |
| Titles in catalogue | 87,227 |
| **Titles with internal playback** | **26** |
| **Titles without** | **87,201** |

For every one of those 87,201 titles the player renders:

> **"Not currently available for internal playback."**

### Explicitly not done

- **No pirate streaming site** was scraped, indexed or linked.
- **No DRM was bypassed.** No circumvention tooling exists in this repository.
- **No authentication or access control was circumvented.**
- **No geographical restriction was evaded.** `allowedRegions` is honoured as
  recorded.
- **A public URL was never treated as permission.** Reachability proves a file
  exists — the licence proves it may be redistributed. Both are required.
- **No playback URL was auto-published.** Every source carries licence evidence
  written by the build, not by a fetch.

---

## 6. Embedding policy

`src/services/streaming/embedding-permissions.ts` maintains an allowlist of
providers permitted to render inside CINEMAX:

```js
const KNOWN_INTERNAL_PROVIDERS = new Set([ … ])
```

A source is only embedded when:

1. `provider.internalPlayback` is true, **and**
2. `source.providerId === provider.id`, **and**
3. `source.type === 'native-video'` (our own `<video>` element, not a third-party iframe)

`embedding: "native"` on all 26 sources means CINEMAX serves the `<video>`
element itself — no third-party player, no tracking frame, no external
controls.

---

## 7. User-visible behaviour

| Situation | Rendered |
| --- | --- |
| Playable title | internal player, stays on CINEMAX |
| Non-playable title | *"Not currently available for internal playback."* |
| Resume / progress | stored locally per device |
| Subtitle selector | shown only when tracks exist (1 source) |
| Audio language selector | shown only when multiple tracks exist |

---

## 8. Recommendations

1. **Expand only along licence lines** — public-domain and CC-licensed works
   can be added without a per-title rights review.
2. **Re-verify `httpStatus` and MD5 periodically**; a source that stops
   supporting ranged requests must move to `BROKEN` and leave the player.
3. **Never promote a source to `INTERNAL_PLAYBACK_ALLOWED` on reachability
   alone.**
4. **Keep the playable count stated separately from the catalogue count** —
   26 playable of 87,227 must never be blended into a single number.
5. Record `jurisdiction` for every new public-domain claim; US public-domain
   status does not automatically hold worldwide.

---

## 9. Reproducing

```bash
npm run data:validate
npm run test:site
python3 -c "import json,collections;s=json.load(open('public/data/streaming/sources.json'));print(collections.Counter(x['status'] for x in s))"
```
