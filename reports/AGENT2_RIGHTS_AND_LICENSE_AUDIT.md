# Agent 2 — Rights and Licence Audit

Generated: 2026-12-05<br>
Machine-readable data: `data-sources/agent2/rights-audit.json`

## Scope

This audit separates five things that are often confused:

1. metadata permission;
2. image/poster permission;
3. video copyright/licence;
4. permission to host or redistribute;
5. technical ability to play the exact file.

A public URL is not a redistribution licence. A Creative Commons page for a film is not proof that a random mirror is the authorised file. No right is inferred from availability alone.

## Summary counts

| Category | Count |
|---|---:|
| Existing catalogue sources with recorded CC/public-domain evidence | 26 |
| New candidates with clear project-level CC licences | 3 |
| New candidates with item-level mirror caveat | 2 |
| New candidates cleared for immediate import | 0 |
| Discovery metadata records (TMDB terms only, no video licence) | 30,000 |
| Records with `NO_SOURCE_FOUND` | 30,000 |
| Records with `NOT_AUTHORIZED` | 0 |
| Records with `PERMISSION_UNKNOWN` | 0 |
| Records needing human review | 2 |

The zero `PERMISSION_UNKNOWN` count is not a claim that 30,000 films are authorised. It means no video permission analysis was started because no video asset was found. Those records are `NO_SOURCE_FOUND`.

## Existing catalogue: 26 sources

The existing streaming catalogue records:

- **24** Public Domain Mark 1.0 sources with US-jurisdiction evidence;
- **1** CC BY 3.0 source (Sintel);
- **1** CC0 1.0 source.

The catalogue's item evidence includes the Internet Archive item URL, metadata licence, file size, HTTP 206 response and check time. The audit exports those facts in `rights-audit.json`.

### Important limitation

The 24 public-domain records were already in the catalogue before this batch. This audit did **not** independently re-clear all 24 in every jurisdiction. Public Domain Mark 1.0 is not a worldwide legal conclusion, and the catalogue already carries a US-jurisdiction notice for them. A full territory-by-territory legal review remains human work.

## New authorised/open-film candidates

### Big Buck Bunny — CC BY 3.0

Official evidence:

- Project page: https://peach.blender.org/about/
- Licence: https://creativecommons.org/licenses/by/3.0/
- The page states the open movie is licensed under CC BY 3.0 and may be reused and distributed, including commercially, with proper attribution.

Candidate files:

| File | Measured | Audio | Rights status |
|---|---|---|---|
| Big Buck Bunny 1080p MP4 | 1920×1080 | AAC stereo | Project licence clear; mirror item has no licence metadata |
| Big Buck Bunny 2160p MP4 | 3840×2160 | AAC stereo | Project licence clear; mirror item has no licence metadata |

`commercial_use_allowed`: true<br>
`redistribution_allowed`: true<br>
`internal_hosting_allowed`: true under the project licence, subject to attribution<br>
`embedding_allowed`: true, subject to attribution<br>
`territory_restrictions`: none stated in CC BY 3.0; local law may differ

**Decision:** `NEEDS_HUMAN_REVIEW`, not imported. The blocker is exact-file provenance, not the film's licence. The archive item has no item-level licence metadata. Before import, either verify the file against an official Blender-published asset or re-host it with clear attribution.

Attribution should include: **Big Buck Bunny © 2008 Blender Foundation / peach.blender.org, CC BY 3.0.**

### Sintel — CC BY 3.0

Official evidence:

- Sharing page: https://durian.blender.org/sharing/
- Licence: https://creativecommons.org/licenses/by/3.0/
- The project permits reuse and commercial distribution with attribution.

Candidate:

- `Sintel.2010.1080p.mkv` on the Blender Foundation host
- Measured 1920×818, H.264, 24 fps, 10.56 Mbps
- Audio: AC-3 5.1, 640 kbps

**Decision:** `AUTHORIZED_SOURCE_NEEDS_TECHNICAL_TEST`, not imported. Rights are clear for the official host, but Chromium cannot decode the AC-3 audio. A proper AAC/Opus remux and licensed hosting are required before it can be a complete in-app movie.

Attribution: **Sintel © Blender Foundation / durian.blender.org, CC BY 3.0.**

### Tears of Steel — CC BY 3.0

Official evidence:

- Project page: https://mango.blender.org/about/
- Licence: https://creativecommons.org/licenses/by/3.0/

The film itself is CC BY 3.0, but the tested Internet Archive file named `tears_of_steel_1080p.mp4` measured only **864×360** and failed Chromium playback in this test.

**Decision:** `BROKEN_SOURCE`, rejected. The licence does not rescue a mislabeled/broken file. A different, measured and browser-tested rendition would need a fresh audit.

### Sintel — Internet Archive “1080p” MP4

The item is CC BY 3.0, but the file named `Sintel.2010.1080p.mp4` measured **1126×480**. It is not HD. Status: `INTERNAL_HOSTING_AUTHORIZED_NOT_IMPORTED` with import decision `DO_NOT_IMPORT_AS_HD`.

## Discovery dataset: 30,000 records

The discovery shards contain real TMDB metadata. Their licence fields say:

- `source_provider`: TMDB snapshot via cinemax-movies-data
- `license_name`: TMDB API Terms of Use (metadata only; not a video licence)
- `license_url`: https://www.themoviedb.org/documentation/api/terms-of-use
- `rights_evidence`: metadata record only; no video asset identified

Every record is `NO_SOURCE_FOUND`. Posters/backdrops retain TMDB attribution requirements; no poster is claimed as a CINEMAX-owned asset. No video file, stream, subtitle or playback permission is attached to these records.

## Things this audit did not do

- It did not scrape piracy sites.
- It did not bypass DRM.
- It did not treat a trailer or clip as a film.
- It did not use an unverified Internet Archive identifier.
- It did not infer a licence from a filename.
- It did not claim worldwide public domain for US public-domain records.
- It did not import any new media.
- It did not add a paid API, paid host, or subscription.

## Import rule for the next agent

Only import a source when all of these are true:

1. the work's licence is documented at the rights-holder/project level;
2. the exact file's provenance is known or the file is re-hosted by CINEMAX;
3. the file is directly playable in a browser with working video **and audio**;
4. dimensions and audio are measured, not inferred;
5. territory restrictions and attribution are displayed;
6. the catalogue owner approves the data change.

Big Buck Bunny 1080p/2160p can meet rule 1 immediately and rules 3–4 technically; rules 2 and 6 are still open. Sintel 1080p meets rule 1 but fails rule 3 for audio until remuxed.
