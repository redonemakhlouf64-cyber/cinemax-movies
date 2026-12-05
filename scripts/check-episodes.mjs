#!/usr/bin/env node
// Episode completeness checker.
//
// Compares what each source claims about a series' episode structure and
// reports every discrepancy instead of papering over it. It NEVER fabricates
// an episode, a season or an air date: if a source is silent, the report says
// so.
//
// Sources compared:
//   A. per-series episode file  public/data/episodes/t-*.json  (IMDb-derived)
//   B. episode summary          public/data/episodes/summary.json
//   C. episode index totals     public/data/episodes/index.json
//   D. the series record in the published catalogue (episodes/seasons claims)
//
// Run: node scripts/check-episodes.mjs
import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const OUT = path.resolve('public/data')
const EP = path.join(OUT, 'episodes')

const issues = {
  missingSeasonFiles: [],      // season numbers with no data at all
  gaps: [],                    // missing episode numbers inside a season
  duplicates: [],              // same episode number twice
  numberingConflicts: [],      // episode file disagrees with summary/catalogue
  specials: [],                // unnumbered / season-0 episodes
  seriesMovies: [],            // tv movies associated with a series
  noEpisodeData: [],           // published series with no episode file
  catalogueMismatch: [],       // catalogue `episodes` claim vs actual rows
  totalMismatch: [],
}

const stats = {
  seriesPublished: 0,
  seriesWithEpisodes: 0,
  episodeRows: 0,
  seasons: 0,
  gaps: 0,
  duplicates: 0,
  specials: 0,
}

// ── published series ──────────────────────────────────────────────────────
const published = new Map()
for (const file of (await readdir(path.join(OUT, 'titles'))).filter((n) => n.startsWith('pack-')).sort()) {
  for (const record of JSON.parse(await readFile(path.join(OUT, 'titles', file), 'utf8'))) {
    if (record.type === 'series') published.set(record.id, record)
  }
}
stats.seriesPublished = published.size

const summary = JSON.parse(await readFile(path.join(EP, 'summary.json'), 'utf8'))
const index = JSON.parse(await readFile(path.join(EP, 'index.json'), 'utf8'))
const episodeFiles = (await readdir(EP)).filter((n) => /^t-\d+\.json$/.test(n))

// ── per-series inspection ─────────────────────────────────────────────────
for (const file of episodeFiles.sort()) {
  const seriesId = file.replace(/\.json$/, '')
  const data = JSON.parse(await readFile(path.join(EP, file), 'utf8'))
  const seasons = Array.isArray(data.seasons) ? data.seasons : []
  const record = published.get(seriesId)

  if (!record) continue // pruned by moderation — not our concern here
  stats.seriesWithEpisodes += 1

  const numbersSeen = new Map() // season -> Set(episode numbers)
  let rowCount = 0
  let specialCount = 0

  for (const season of seasons) {
    const seasonNumber = season?.season ?? season?.number ?? null
    const episodes = Array.isArray(season?.episodes) ? season.episodes : []
    if (seasonNumber === null || seasonNumber === undefined) continue
    if (seasonNumber === 0 || seasonNumber < 0) {
      specialCount += episodes.length
      issues.specials.push({ seriesId, season: seasonNumber, count: episodes.length })
      continue
    }
    stats.seasons += 1

    const seen = numbersSeen.get(seasonNumber) ?? new Set()
    const found = []
    for (const episode of episodes) {
      const n = episode?.episode ?? episode?.number ?? null
      if (n === null || n === undefined) continue
      rowCount += 1
      found.push(n)
      if (seen.has(n)) {
        stats.duplicates += 1
        issues.duplicates.push({ seriesId, season: seasonNumber, episode: n })
      }
      seen.add(n)
    }
    numbersSeen.set(seasonNumber, seen)

    // Gap detection: a run of missing numbers inside the observed range.
    if (found.length) {
      const sorted = [...new Set(found)].sort((a, b) => a - b)
      const min = sorted[0]
      const max = sorted[sorted.length - 1]
      const missing = []
      for (let n = min; n <= max; n += 1) if (!seen.has(n)) missing.push(n)
      if (missing.length) {
        stats.gaps += missing.length
        issues.gaps.push({ seriesId, season: seasonNumber, missing, observedRange: [min, max] })
      }
    } else {
      issues.missingSeasonFiles.push({ seriesId, season: seasonNumber, reason: 'season present but no numbered episodes' })
    }
  }

  stats.episodeRows += rowCount

  // Catalogue claim vs actual rows.
  const claimed = record.episodes ?? null
  const actual = rowCount + specialCount
  if (claimed != null && claimed !== actual && Math.abs(claimed - actual) > 0) {
    issues.catalogueMismatch.push({ seriesId, title: record.title, claimed, actual })
  }

  // Summary entry must agree with the file.
  const summarized = summary[seriesId]?.episodes
  if (summarized != null && summarized !== actual) {
    issues.numberingConflicts.push({ seriesId, kind: 'summary-vs-file', summary: summarized, file: actual })
  }
}

// ── published series with no episode file ─────────────────────────────────
const withFile = new Set(episodeFiles.map((f) => f.replace(/\.json$/, '')))
for (const [seriesId, record] of published) {
  if (!withFile.has(seriesId)) {
    issues.noEpisodeData.push({ seriesId, title: record.title, year: record.year })
  }
}

// ── index totals ──────────────────────────────────────────────────────────
const summaryTotal = Object.values(summary).reduce((sum, item) => sum + (item.episodes ?? 0), 0)
if (index.episodeTotal !== summaryTotal) {
  issues.totalMismatch.push({ kind: 'index-vs-summary', index: index.episodeTotal, summary: summaryTotal })
}
if (index.seriesTotal !== stats.seriesPublished) {
  issues.totalMismatch.push({ kind: 'index-series-vs-catalogue', index: index.seriesTotal, catalogue: stats.seriesPublished })
}

// ── report ────────────────────────────────────────────────────────────────
const report = {
  generatedAt: new Date().toISOString(),
  stats,
  index,
  summaryTotal,
  counts: Object.fromEntries(Object.entries(issues).map(([key, value]) => [key, value.length])),
  issues,
}

await writeFile(path.resolve('reports/episode-completeness.json'), JSON.stringify(report, null, 1))

const c = report.counts
console.log('─'.repeat(64))
console.log('EPISODE COMPLETENESS CHECK')
console.log('─'.repeat(64))
console.log(`published series            : ${stats.seriesPublished.toLocaleString()}`)
console.log(`with episode files          : ${stats.seriesWithEpisodes.toLocaleString()}`)
console.log(`without episode data        : ${c.noEpisodeData}`)
console.log(`episode rows inspected      : ${stats.episodeRows.toLocaleString()}`)
console.log(`seasons inspected           : ${stats.seasons.toLocaleString()}`)
console.log('─'.repeat(64))
console.log(`missing episodes (gaps)     : ${stats.gaps}`)
console.log(`duplicate episodes          : ${stats.duplicates}`)
console.log(`unnumbered specials         : ${stats.specials} (in ${c.specials} season groups)`)
console.log(`seasons with no episodes    : ${c.missingSeasonFiles}`)
console.log(`catalogue claim mismatches  : ${c.catalogueMismatch}`)
console.log(`summary/file conflicts      : ${c.numberingConflicts}`)
console.log(`index total mismatches      : ${c.totalMismatch}`)
console.log('─'.repeat(64))
console.log('Written: reports/episode-completeness.json')
