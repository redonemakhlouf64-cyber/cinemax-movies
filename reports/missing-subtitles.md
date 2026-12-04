# Missing subtitles

Generated: 2026-12-04

## Coverage

| Measure | Count |
| --- | ---: |
| Catalogue titles | 40,015 |
| Titles with verified internal playback | 26 |
| Playable titles with verified subtitle tracks | 1 (*Sintel*) |
| Playable titles without verified subtitle tracks | 25 |
| Verified subtitle tracks | 15 |
| Playable episodes | 0 |
| Episodes with verified subtitles | 0 |

The 25 other playable films do not have a subtitle track that passed the
verification rules. They are still playable; the player says that no verified
subtitles are published for them. They are not given auto-generated captions
and no unverified download is presented as official.

## Verified language inventory

*Sintel* — 15 tracks, CC BY 3.0, Blender Foundation / Sintel community
translators:

| Code | Language | Format | Direction | Cues |
| --- | --- | --- | --- | ---: |
| ar | Arabic | VTT | RTL | 26 |
| en | English | VTT | LTR | 26 |
| fr | French | VTT | LTR | 26 |
| es | Spanish | VTT | LTR | 26 |
| de | German | VTT | LTR | 26 |
| it | Italian | VTT | LTR | 26 |
| pt | Portuguese | VTT | LTR | 26 |
| tr | Turkish | VTT | LTR | 26 |
| zh-Hant | Traditional Chinese | VTT | LTR | 26 |
| zh-Hans | Simplified Chinese | VTT | LTR | 26 |
| ja | Japanese | VTT | LTR | 26 |
| ko | Korean | VTT | LTR | 26 |
| ru | Russian | VTT | LTR | 26 |
| nl | Dutch | VTT | LTR | 26 |
| pl | Polish | VTT | LTR | 26 |

## Why coverage is limited

- Internet Archive subtitle sidecars were not consistently available, complete
  or tied to the exact media file. They were treated as unverified rather than
  shown as official captions.
- A subtitle is exposed only when it has a language, format, source, licence,
  cue parse result, sync check and explicit verification flag.
- The player supports VTT only. Other formats are not accepted without a
  conversion and a verification step.
- Arabic, Hebrew, Persian and Urdu tracks can be marked RTL. Only the verified
  Arabic track is currently used.

## What the UI does

- A playable title with no tracks shows “No verified subtitles published”.
- A series with no episode playback shows that playback and subtitle tracks are
  unavailable, rather than showing empty subtitle controls.
- The subtitle menu begins with “Off” and lists verified languages only.
- Font size, colour, background opacity, vertical position and delay are real
  player settings and persist locally.
- The player never claims that an audio track, subtitle or episode is available
  merely because metadata exists.
