#!/usr/bin/env node
// Prunes episode data so it matches the published catalogue exactly.
//
// When moderation holds a series, its episode file becomes an orphan: the
// validator correctly reports "episode files point to missing series", and a
// stale summary/index would advertise episodes for a title a visitor can never
// open. This script removes those orphans and rebuilds both index files from
// the surviving data — it never invents an episode or a season.
import { readdir, readFile, writeFile, unlink } from 'node:fs/promises'
import path from 'node:path'

const TITLES = path.resolve('public/data/titles')
const EPISODES = path.resolve('public/data/episodes')

// ── published series ids ──────────────────────────────────────────────────
const published = new Set()
for (const file of (await readdir(TITLES)).filter((name) => name.startsWith('pack-')).sort()) {
  const records = JSON.parse(await readFile(path.join(TITLES, file), 'utf8'))
  for (const record of records) {
    if (record.type === 'series') published.add(record.id)
  }
}
console.log(`published series: ${published.size.toLocaleString()}`)

// ── prune ─────────────────────────────────────────────────────────────────
const files = (await readdir(EPISODES)).filter((name) => /^t-\d+\.json$/.test(name))
const summary = JSON.parse(await readFile(path.join(EPISODES, 'summary.json'), 'utf8'))
const kept = new Set()
let removed = 0
let episodesRemoved = 0

for (const file of files) {
  const seriesId = file.replace(/\.json$/, '')
  if (published.has(seriesId)) {
    kept.add(seriesId)
    continue
  }
  // Held or rejected series: drop its episodes and its summary entry.
  const record = summary[seriesId]
  if (record) episodesRemoved += record.episodes ?? 0
  delete summary[seriesId]
  await unlink(path.join(EPISODES, file))
  removed += 1
}

// Drop summary entries whose episode file no longer exists (defensive: a
// summary row without a file is just as orphaned as the reverse).
for (const seriesId of Object.keys(summary)) {
  if (!kept.has(seriesId)) delete summary[seriesId]
}

// ── rebuild index ─────────────────────────────────────────────────────────
const previousIndex = JSON.parse(await readFile(path.join(EPISODES, 'index.json'), 'utf8'))
const episodeTotal = Object.values(summary).reduce((sum, item) => sum + (item.episodes ?? 0), 0)
const seriesWithEpisodes = Object.keys(summary).length

const index = {
  generatedAt: new Date().toISOString(),
  source: previousIndex.source ?? 'IMDb public episode and title datasets',
  seriesTotal: published.size,
  seriesWithEpisodes,
  seriesWithoutEpisodeMetadata: published.size - seriesWithEpisodes,
  episodeTotal,
}

await writeFile(path.join(EPISODES, 'summary.json'), JSON.stringify(summary))
await writeFile(path.join(EPISODES, 'index.json'), JSON.stringify(index, null, 2))

console.log(`episode files removed : ${removed.toLocaleString()}`)
console.log(`episodes removed      : ${episodesRemoved.toLocaleString()}`)
console.log(`series with episodes  : ${seriesWithEpisodes.toLocaleString()}`)
console.log(`series without        : ${(published.size - seriesWithEpisodes).toLocaleString()}`)
console.log(`episode total         : ${episodeTotal.toLocaleString()}`)
console.log(`before episode total  : ${previousIndex.episodeTotal?.toLocaleString()}`)
