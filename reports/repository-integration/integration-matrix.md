# Integration matrix

| Supplied project | Category | Runtime | Direct integrate | Wrap as worker | Clean-room adapter | Reference only | Reject |
|---|---|---|---|---|---|---|---|
| AniWorld-Downloader | anime discovery | Python | | | | ✓ | ✓ |
| animos | anime discovery | TS/Electron | | | | | ✓ |
| zenshin | anime discovery | JS/Electron | | | | | ✓ |
| anime-downloader | anime discovery | Python | | | | ✓ | ✓ |
| animdl | anime discovery | Python | | | | ✓ | ✓ |
| mangal | manga | Go | | | | | ✓ |
| MovieBox-Tui | movies | Rust | | | | | ✓ |
| MALSync | tracking | TS | | | ✓ | | |
| miru-app | anime discovery | unknown | | | | ✓ | |
| Seanime | library | Go | | | | ✓ | |
| AniCh | anime discovery | Dart | | | | | ✓ |
| Anime4K | processing | GLSL | | ✓ | | | |
| Waifu2x-Extension-GUI | processing | C++ GUI | | | | ✓ | |
| QualityScaler | processing | Python | | ✓ | | | |

`✓` in two columns means the project is usable *for its ideas* and unusable *as
code* — that is the intended reading for the rejected downloaders.

## What "integrate" actually means here

Not one supplied project contributed a line of code. What was integrated is a
set of contracts derived from public specifications, plus the *decision* about
each project, recorded so no future agent re-litigates it.
