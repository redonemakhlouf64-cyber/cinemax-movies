# TMDB id verification

Generated: 2026-12-07T17:41:45.882Z

- Mappings checked: 18
- Verified (exact title + exact year): 18
- Title/year mismatch: 0
- Missing/failed: 0

## Method

Each selected published mapping was fetched live from TMDB with `/movie/{id}` or `/tv/{id}`. A mapping is **VERIFIED** only when the normalized catalogue title equals the TMDB title or original title **and** the catalogue year equals the TMDB release/first-air year exactly. A one-year difference is reported as a mismatch here, even though the resolver job keeps its existing one-year release-date tolerance for discovery.

| Title id | Catalogue title | Year | Type | TMDB id | TMDB title | TMDB year | Title | Year | Status |
| --- | --- | ---: | --- | ---: | --- | ---: | --- | --- | --- |
| `a-11757` | Sword Art Online | 2012 | tv | 45782 | Sword Art Online | 2012 | yes | yes | VERIFIED |
| `a-1535` | Death Note | 2006 | tv | 13916 | Death Note | 2006 | yes | yes | VERIFIED |
| `a-20` | Naruto | 2002 | tv | 46260 | Naruto | 2002 | yes | yes | VERIFIED |
| `a-21` | ONE PIECE | 1999 | tv | 37854 | One Piece | 1999 | yes | yes | VERIFIED |
| `a-21087` | One-Punch Man | 2015 | tv | 63926 | One-Punch Man | 2015 | yes | yes | VERIFIED |
| `a-21459` | My Hero Academia | 2016 | tv | 65930 | My Hero Academia | 2016 | yes | yes | VERIFIED |
| `m-128` | Princess Mononoke | 1997 | movie | 128 | Princess Mononoke | 1997 | yes | yes | VERIFIED |
| `m-345887` | The Equalizer 2 | 2018 | movie | 345887 | The Equalizer 2 | 2018 | yes | yes | VERIFIED |
| `m-369885` | Allied | 2016 | movie | 369885 | Allied | 2016 | yes | yes | VERIFIED |
| `m-379` | Miller's Crossing | 1990 | movie | 379 | Miller's Crossing | 1990 | yes | yes | VERIFIED |
| `m-597` | Titanic | 1997 | movie | 597 | Titanic | 1997 | yes | yes | VERIFIED |
| `m-7453` | The Hitchhiker's Guide to the Galaxy | 2005 | movie | 7453 | The Hitchhiker's Guide to the Galaxy | 2005 | yes | yes | VERIFIED |
| `m-843` | In the Mood for Love | 2000 | movie | 843 | In the Mood for Love | 2000 | yes | yes | VERIFIED |
| `t-2714` | Ties That Bind | 2015 | tv | 63610 | Ties That Bind | 2015 | yes | yes | VERIFIED |
| `t-4129` | George Lopez | 2002 | tv | 3308 | George Lopez | 2002 | yes | yes | VERIFIED |
| `t-5544` | Hunting Season | 2012 | tv | 68151 | Hunting Season | 2012 | yes | yes | VERIFIED |
| `t-82` | Game of Thrones | 2011 | tv | 1399 | Game of Thrones | 2011 | yes | yes | VERIFIED |
| `t-86` | Stalker | 2014 | tv | 60796 | Stalker | 2014 | yes | yes | VERIFIED |

## Security

No credential is written to this report or the JSON evidence. The job uses `TMDB_API_READ_ACCESS_TOKEN` or `TMDB_API_KEY` from the environment.
