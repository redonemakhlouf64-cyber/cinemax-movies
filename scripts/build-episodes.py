#!/usr/bin/env python3
"""Build per-series episode metadata from the official IMDb episode/basics datasets.

The browser never downloads the full episode catalogue: a series detail page fetches
only episodes/<series-id>.json when it needs the season selector.
"""
import csv
import gzip
import glob
import json
import os
import sqlite3
import time
from pathlib import Path

ROOT = Path.cwd()
CACHE = ROOT / '.data-cache'
OUT = ROOT / 'public' / 'data' / 'episodes'
DB = CACHE / 'episodes.sqlite'
OUT.mkdir(parents=True, exist_ok=True)

series = {}
print('Scanning title packs for series IMDb ids...')
for file in sorted(glob.glob(str(ROOT / 'public' / 'data' / 'titles' / 'pack-*.json'))):
    with open(file, encoding='utf-8') as handle:
        for item in json.load(handle):
            if item.get('type') == 'series' and item.get('imdbId'):
                series[item['imdbId']] = item['id']
print(f'Series with IMDb ids: {len(series):,}')
imdb_ids = set(series)
if not imdb_ids:
    raise SystemExit('No series IMDb ids found')

if DB.exists():
    DB.unlink()
db = sqlite3.connect(DB)
db.execute('PRAGMA journal_mode=OFF')
db.execute('PRAGMA synchronous=OFF')
db.execute('PRAGMA temp_store=MEMORY')
db.execute('CREATE TABLE episodes (id TEXT PRIMARY KEY, parent TEXT, season INTEGER, episode INTEGER, title TEXT, year INTEGER, runtime INTEGER)')
db.execute('CREATE TABLE ids (id TEXT PRIMARY KEY)')
db.executemany('INSERT INTO ids(id) VALUES (?)', ((value,) for value in imdb_ids))

print('Streaming title.episode.tsv.gz...')
started = time.time()
rows = 0
batch = []
with gzip.open(CACHE / 'title.episode.tsv.gz', 'rt', encoding='utf-8', newline='') as handle:
    reader = csv.reader(handle, delimiter='\t')
    next(reader, None)
    for line in reader:
        if len(line) < 4:
            continue
        episode_id, parent, season, episode = line[:4]
        if parent not in imdb_ids:
            continue
        try:
            season_number = int(season) if season != '\\N' else None
            episode_number = int(episode) if episode != '\\N' else None
        except ValueError:
            season_number = episode_number = None
        batch.append((episode_id, parent, season_number, episode_number, None, None, None))
        rows += 1
        if len(batch) >= 20000:
            db.executemany('INSERT OR IGNORE INTO episodes(id,parent,season,episode,title,year,runtime) VALUES (?,?,?,?,?,?,?)', batch)
            batch.clear()
if batch:
    db.executemany('INSERT OR IGNORE INTO episodes(id,parent,season,episode,title,year,runtime) VALUES (?,?,?,?,?,?,?)', batch)
db.commit()
print(f'Episode rows: {rows:,} in {time.time()-started:.1f}s')

print('Building episode id lookup...')
episode_ids = {row[0] for row in db.execute('SELECT id FROM episodes')}
print(f'Episode ids: {len(episode_ids):,}')

print('Streaming title.basics.tsv.gz for episode titles...')
started = time.time()
updates = []
missing_title = 0
with gzip.open(CACHE / 'title.basics.tsv.gz', 'rt', encoding='utf-8', newline='') as handle:
    reader = csv.reader(handle, delimiter='\t')
    next(reader, None)
    for line in reader:
        if len(line) < 9:
            continue
        tconst, title_type, primary, original, adult, start, end, runtime, genres = line[:9]
        if title_type != 'tvEpisode' or tconst not in episode_ids:
            continue
        year = int(start) if start not in ('\\N', '') else None
        runtime_minutes = int(runtime) if runtime not in ('\\N', '') else None
        updates.append((primary, year, runtime_minutes, tconst))
        episode_ids.discard(tconst)
        if len(updates) >= 20000:
            db.executemany('UPDATE episodes SET title=?, year=?, runtime=? WHERE id=?', updates)
            updates.clear()
if updates:
    db.executemany('UPDATE episodes SET title=?, year=?, runtime=? WHERE id=?', updates)
missing_title = len(episode_ids)
db.commit()
print(f'Episode title updates done in {time.time()-started:.1f}s; without title: {missing_title:,}')

db.execute('CREATE INDEX idx_parent ON episodes(parent)')
db.commit()

print('Writing per-series episode files...')
written = 0
episode_total = 0
series_with = 0
missing_series = []
for imdb, title_id in series.items():
    rows_for_series = list(db.execute('SELECT id, season, episode, title, year, runtime FROM episodes WHERE parent=? ORDER BY season, episode', (imdb,)))
    if not rows_for_series:
        missing_series.append(title_id)
        continue
    seasons = {}
    seen_numbers = {}
    for episode_id, season, number, title, year, runtime in rows_for_series:
        key = season if season is not None else 0
        # A few IMDb rows reuse an episode number inside one season. Preserve
        # the episode but label it unnumbered instead of publishing duplicate
        # E12 entries the UI cannot distinguish.
        if number is not None and number in seen_numbers.setdefault(key, set()):
            number = None
        elif number is not None:
            seen_numbers[key].add(number)
        seasons.setdefault(key, []).append({
            'id': episode_id,
            'number': number,
            'title': title or 'Untitled episode',
            'year': year,
            'runtime': runtime,
        })
    payload = {
        'titleId': title_id,
        'imdbId': imdb,
        'source': 'IMDb public episode dataset',
        'generatedAt': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
        'seasons': [
            {'season': season, 'episodes': seasons[season]}
            for season in sorted(seasons)
        ],
    }
    (OUT / f'{title_id}.json').write_text(json.dumps(payload, separators=(',', ':')), encoding='utf-8')
    written += 1
    series_with += 1
    episode_total += len(rows_for_series)

index = {
    'generatedAt': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
    'source': 'IMDb public episode and title datasets',
    'seriesTotal': len(series),
    'seriesWithEpisodes': series_with,
    'seriesWithoutEpisodeMetadata': len(missing_series),
    'episodeTotal': episode_total,
}
(OUT / 'index.json').write_text(json.dumps(index, indent=2), encoding='utf-8')
print(json.dumps(index, indent=2))

# Reports
missing_lines = '\n'.join(f'- `{title_id}`' for title_id in missing_series[:1000])
missing_more = '' if len(missing_series) <= 1000 else f'\n\n…and {len(missing_series)-1000:,} more. See the JSON index for coverage counts.'
report = f"""# Missing episodes

Generated: {index['generatedAt']}

| Measure | Count |
| --- | ---: |
| Series with an IMDb id | {len(series):,} |
| Series with IMDb episode metadata | {series_with:,} |
| Series without matched episode metadata | {len(missing_series):,} |
| Episodes with metadata | {episode_total:,} |
| Episodes without a title in IMDb basics | {missing_title:,} |
| Episodes with verified internal playback | 0 |

## Unresolved series

The following series have no episode rows in the matched IMDb datasets. They are not invented, and the detail page shows an explicit unavailable state.

{missing_lines}{missing_more}
"""
(ROOT / 'reports' / 'missing-episodes.md').write_text(report, encoding='utf-8')
print('Reports written')
