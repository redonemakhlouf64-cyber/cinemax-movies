#!/usr/bin/env node
// Verifies that every person portrait URL actually resolves.
//
// Why this exists: person portraits come from a 2023 TMDB snapshot, and TMDB
// removes image files over time. A dead URL renders as a broken image and
// produces console/network errors on every profile view. An absent portrait is
// honest; a dead one is a claim that does not hold.
//
// Design:
//   - Results are cached in data-sources/portrait-health.json and reused, so
//     repeated runs only probe URLs not yet seen. The file is committed: the
//     verdicts must survive into CI or a rebuild would resurrect dead urls.
//   - HEAD requests only, bounded concurrency — no image bytes are downloaded.
//   - It never guesses, substitutes or synthesises a portrait.
//
// Run:  node scripts/verify-portrait-urls.mjs            (probe + report)
//       node scripts/verify-portrait-urls.mjs --prune    (also strip dead URLs
//                                                         from the people packs)
import { readdir, readFile, writeFile } from 'node:fs/promises'
import https from 'node:https'
import path from 'node:path'

const PEOPLE = path.resolve('public/data/people')
// Committed rather than cached locally: `.data-cache/` is gitignored, and a
// gitignored verdict would let CI rebuild the catalogue with the dead urls
// restored. This is a provenance record, so it ships with the data it governs.
const CACHE = path.resolve('data-sources/portrait-health.json')
const CONCURRENCY = 24
const TIMEOUT_MS = 15000
const PRUNE = process.argv.includes('--prune')

function head(url) {
  return new Promise((resolve) => {
    const req = https.request(url, { method: 'HEAD', timeout: TIMEOUT_MS }, (res) => {
      res.resume()
      resolve(res.statusCode === 200)
    })
    req.on('error', () => resolve(false))
    req.on('timeout', () => { req.destroy(); resolve(false) })
    req.end()
  })
}

// ── collect every portrait url ──────────────────────────────────────────────
const people = []
for (const file of (await readdir(PEOPLE)).filter((n) => n.startsWith('pack-')).sort()) {
  const records = JSON.parse(await readFile(path.join(PEOPLE, file), 'utf8'))
  people.push({ file, records })
}
const urls = new Set()
for (const { records } of people) {
  for (const record of records) if (record.image) urls.add(record.image)
}
console.log(`portraits in catalogue : ${[...people.flatMap((p) => p.records)].length.toLocaleString()}`)
console.log(`distinct image urls    : ${urls.size.toLocaleString()}`)

// ── load cache ──────────────────────────────────────────────────────────────
let health = {}
try {
  health = JSON.parse(await readFile(CACHE, 'utf8'))
} catch {
  health = {}
}
const pending = [...urls].filter((url) => typeof health[url] !== 'boolean')
console.log(`already verified       : ${(urls.size - pending.length).toLocaleString()}`)
console.log(`to probe now           : ${pending.length.toLocaleString()}`)

// ── probe ───────────────────────────────────────────────────────────────────
let done = 0
for (let i = 0; i < pending.length; i += CONCURRENCY) {
  const batch = pending.slice(i, i + CONCURRENCY)
  const verdicts = await Promise.all(batch.map(head))
  batch.forEach((url, index) => { health[url] = verdicts[index] })
  done += batch.length
  if (done % 480 === 0 || done === pending.length) {
    process.stdout.write(`  probed ${done}/${pending.length}\r`)
  }
}
console.log('')

await writeFile(CACHE, JSON.stringify(health))

const alive = [...urls].filter((url) => health[url] === true)
const dead = [...urls].filter((url) => health[url] !== true)
console.log('─'.repeat(56))
console.log(`alive                  : ${alive.length.toLocaleString()}`)
console.log(`dead                   : ${dead.length.toLocaleString()} (${((dead.length / urls.size) * 100).toFixed(1)}%)`)
console.log('─'.repeat(56))

if (!PRUNE) {
  console.log('Run again with --prune to strip dead urls from the people packs.')
  process.exit(0)
}

// ── strip dead portraits ────────────────────────────────────────────────────
let removed = 0
for (const { file, records } of people) {
  let touched = false
  for (const record of records) {
    if (record.image && health[record.image] !== true) {
      delete record.image
      removed += 1
      touched = true
    }
  }
  if (touched) await writeFile(path.join(PEOPLE, file), JSON.stringify(records))
}
console.log(`dead portraits removed : ${removed.toLocaleString()}`)
console.log('People packs updated. The UI now shows its placeholder instead of')
console.log('requesting a resource that no longer exists.')
