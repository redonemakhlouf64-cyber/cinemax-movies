#!/usr/bin/env node
// Measures how many TMDB rows would pass the import filter at various
// thresholds, so catalogue expansion is driven by evidence rather than guesswork.
import { createReadStream } from 'node:fs'
import path from 'node:path'
import { parse } from 'csv-parse'

const CACHE = path.resolve('.data-cache')
const stats = {
  total: 0,
  noTitle: 0,
  adult: 0,
  notReleased: 0,
  noPoster: 0,
  shortOverview: 0,
  badYear: 0,
  votes: { ge50: 0, ge20: 0, ge10: 0, ge5: 0, ge1: 0, any: 0 },
  releasedWithPosterAndOverview: 0,
  year2025: 0,
  year2026: 0,
  yearPre1950: 0,
  animation: 0,
}

await new Promise((resolve, reject) => {
  createReadStream(path.join(CACHE, 'tmdb_full.csv'))
    .pipe(parse({ columns: true, skip_empty_lines: true, relax_quotes: true, relax_column_count: true, bom: true }))
    .on('data', (row) => {
      stats.total += 1
      const title = (row.title ?? '').trim()
      const overview = (row.overview ?? '').trim()
      const year = row.release_date ? Number(String(row.release_date).slice(0, 4)) : 0
      const votes = Number(row.vote_count) || 0

      if (!title) { stats.noTitle += 1; return }
      if (row.adult === 'True') { stats.adult += 1; return }
      if (row.status !== 'Released') { stats.notReleased += 1; return }
      if (!row.poster_path) { stats.noPoster += 1; return }
      if (overview.length < 30) { stats.shortOverview += 1; return }
      if (!year || year < 1900 || year > 2026) { stats.badYear += 1; return }

      stats.releasedWithPosterAndOverview += 1
      if (year === 2025) stats.year2025 += 1
      if (year === 2026) stats.year2026 += 1
      if (year < 1950) stats.yearPre1950 += 1
      if ((row.genres ?? '').includes('Animation')) stats.animation += 1

      if (votes >= 50) stats.votes.ge50 += 1
      if (votes >= 20) stats.votes.ge20 += 1
      if (votes >= 10) stats.votes.ge10 += 1
      if (votes >= 5) stats.votes.ge5 += 1
      if (votes >= 1) stats.votes.ge1 += 1
      stats.votes.any += 1
    })
    .on('end', resolve)
    .on('error', reject)
})

console.log('TMDB full.csv — import-filter headroom')
console.log('─'.repeat(56))
console.log(`total rows scanned              : ${stats.total.toLocaleString()}`)
console.log(`  rejected: no title            : ${stats.noTitle.toLocaleString()}`)
console.log(`  rejected: adult               : ${stats.adult.toLocaleString()}`)
console.log(`  rejected: not Released status : ${stats.notReleased.toLocaleString()}`)
console.log(`  rejected: no poster           : ${stats.noPoster.toLocaleString()}`)
console.log(`  rejected: overview < 30 chars : ${stats.shortOverview.toLocaleString()}`)
console.log(`  rejected: year out of range   : ${stats.badYear.toLocaleString()}`)
console.log('─'.repeat(56))
console.log(`passes all non-vote filters    : ${stats.releasedWithPosterAndOverview.toLocaleString()}`)
console.log(`  of which year 2025           : ${stats.year2025.toLocaleString()}`)
console.log(`  of which year 2026           : ${stats.year2026.toLocaleString()}`)
console.log(`  of which pre-1950 (classic)  : ${stats.yearPre1950.toLocaleString()}`)
console.log(`  of which Animation genre     : ${stats.animation.toLocaleString()}`)
console.log('─'.repeat(56))
console.log('vote thresholds (cumulative):')
console.log(`  votes >= 50 (CURRENT)        : ${stats.votes.ge50.toLocaleString()}`)
console.log(`  votes >= 20                   : ${stats.votes.ge20.toLocaleString()}`)
console.log(`  votes >= 10                   : ${stats.votes.ge10.toLocaleString()}`)
console.log(`  votes >= 5                    : ${stats.votes.ge5.toLocaleString()}`)
console.log(`  votes >= 1                    : ${stats.votes.ge1.toLocaleString()}`)
console.log(`  any votes                     : ${stats.votes.any.toLocaleString()}`)
