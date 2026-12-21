# TMDB id resolution

Generated: 2026-12-21T12:59:39.379Z

- Candidate movie/TV/anime records scanned this run: 250
- Newly resolved: 107
- Reused from cache: 0
- Strictly unmatched: 143
- Ambiguous: 0
- Failed requests: 0
- Total mapped titles now published: 286

## Method

Movies whose provenance is the TMDB snapshot already store their TMDB id in `sourceId`; this job verifies each sampled movie through `/movie/{id}` (and only falls back to IMDb `/find` or an exact search when needed). TV and anime records from TVmaze/AniList do not store a TMDB id, so this job resolves them through the official TMDB `/find` endpoint using the recorded IMDb id and then the TV search endpoint. A result is accepted only when the normalized title and release year match within the existing one-year release-date tolerance. No unresolved title is guessed.

## Unresolved samples

- `a-20954` — A Silent Voice (2016): No strict TMDB TV match
- `a-21519` — Your Name. (2016): No strict TMDB TV match
- `a-21856` — My Hero Academia Season 2 (2017): No strict TMDB TV match
- `a-100166` — My Hero Academia Season 3 (2018): No strict TMDB TV match
- `a-104276` — My Hero Academia Season 4 (2019): No strict TMDB TV match
- `a-199` — Spirited Away (2001): No strict TMDB TV match
- `a-97668` — One-Punch Man Season 2 (2019): No strict TMDB TV match
- `a-20594` — Sword Art Online II (2014): No strict TMDB TV match
- `a-101338` — Mob Psycho 100 II (2019): No strict TMDB TV match
- `a-112641` — Kaguya-sama: Love is War? (2020): No strict TMDB TV match
- `a-117193` — My Hero Academia Season 5 (2021): No strict TMDB TV match
- `a-20992` — HAIKYU!! 2nd Season (2015): No strict TMDB TV match
- `a-99750` — I Want to Eat Your Pancreas (2018): No strict TMDB TV match
- `a-21170` — Assassination Classroom Second Season (2016): No strict TMDB TV match
- `a-431` — Howl‘s Moving Castle (2004): No strict TMDB TV match
- `a-21698` — HAIKYU!! 3rd Season (2016): No strict TMDB TV match
- `a-106286` — Weathering With You (2019): No strict TMDB TV match
- `a-113936` — Dr. STONE: STONE WARS (2021): No strict TMDB TV match
- `a-142838` — SPY x FAMILY Cour 2 (2022): No strict TMDB TV match
- `a-108511` — That Time I Got Reincarnated as a Slime Season 2 (2021): No strict TMDB TV match
- `a-125367` — Kaguya-sama: Love is War -Ultra Romantic- (2022): No strict TMDB TV match
- `a-106625` — HAIKYU!! TO THE TOP (2020): No strict TMDB TV match
- `a-523` — My Neighbor Totoro (1988): No strict TMDB TV match
- `a-20698` — My Teen Romantic Comedy SNAFU TOO! (2015): No strict TMDB TV match
- `a-116742` — That Time I Got Reincarnated as a Slime Season 2 Part 2 (2021): No strict TMDB TV match
- `a-140439` — Mob Psycho 100 III (2022): No strict TMDB TV match
- `a-104157` — Rascal Does Not Dream of a Dreaming Girl (2019): No strict TMDB TV match
- `a-113538` — HAIKYU!! TO THE TOP Part 2 (2020): No strict TMDB TV match
- `a-6045` — Kimi ni Todoke: From Me to You (2009): No strict TMDB TV match
- `a-1689` — 5 Centimeters per Second (2007): No strict TMDB TV match
- `a-101474` — Overlord III (2018): No strict TMDB TV match
- `a-16782` — The Garden of Words (2013): No strict TMDB TV match
- `a-21679` — Bungo Stray Dogs 2 (2016): No strict TMDB TV match
- `a-100876` — Kakegurui xx (2019): No strict TMDB TV match
- `a-182255` — Frieren: Beyond Journey’s End Season 2 (2026): No strict TMDB TV match
- `a-185660` — DAN DA DAN Season 2 (2025): No strict TMDB TV match
- `a-21875` — No Game, No Life Zero (2017): No strict TMDB TV match
- `a-108489` — My Teen Romantic Comedy SNAFU Climax! (2020): No strict TMDB TV match
- `a-4181` — Clannad: After Story (2008): No strict TMDB TV match
- `a-100723` — My Hero Academia: Two Heroes (2018): No strict TMDB TV match

## Security

No credential is written to this report, the public JSON, or the browser bundle. The job uses `TMDB_API_READ_ACCESS_TOKEN` or `TMDB_API_KEY` from the workflow secret.
