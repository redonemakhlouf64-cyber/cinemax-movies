#!/usr/bin/env node
// Verifies that every published title poster and backdrop actually resolves.
//
// Why this exists: an image URL is a claim about a resource that must still be
// there. TMDB removes files over time, and a dead URL renders as a broken
// image plus a console error on every view. Person portraits had this problem
// on 84.4% of records (see verify-portrait-urls.mjs); title artwork was sampled
// clean, but a 0.8% sample cannot clear the other 99.2%.
//
// Design:
//   - HEAD requests only, bounded concurrency, no image bytes downloaded.
//   - Results cached in .data-cache/title-image-health.json and reused, so
//     repeated runs only probe URLs not yet seen.
//   - --prune strips non-resolving urls from the title packs.
//   - Never substitutes, rewrites or synthesises artwork.
//
// Run:  node scripts/verify-title-image-urls.mjs            (probe + report)
//       node scripts/verify-title-image-urls.mjs --prune    (also strip dead urls)
import { readdir, readFile, writeFile } from 'node:fs/promises'
import https from 'node:https'
import path from 'node:path'

const TITLES = path.resolve('public/data/titles')
// Committed rather than cached locally, for the same reason as the portrait
// map: a gitignored verdict would let CI rebuild with dead urls restored.
const CACHE = path.resolve('data-sources/title-image-health.json')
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

// ── collect every artwork url ───────────────────────────────────────────────
const packs = []
for (const file of (await readdir(TITLES)).filter((n) => n.startsWith('pack-')).sort()) {
  packs.push({ file, records: JSON.parse(await readFile(path.join(TITLES, file), 'utf8')) })
}
const urls = new Set()
let titleCount = 0
for (const { records } of packs) {
  for (const record of records) {
    titleCount += 1
    if (record.poster) urls.add(record.poster)
    if (record.backdrop) urls.add(record.backdrop)
  }
}
console.log(`titles in catalogue : ${titleCount.toLocaleString()}`)
console.log(`distinct image urls : ${urls.size.toLocaleString()}`)

// ── load cache ──────────────────────────────────────────────────────────────
let health = {}
try {
  health = JSON.parse(await readFile(CACHE, 'utf8'))
} catch {
  health = {}
}
const pending = [...urls].filter((url) => typeof health[url] !== 'boolean')
console.log(`already verified    : ${(urls.size - pending.length).toLocaleString()}`)
console.log(`to probe now        : ${pending.length.toLocaleString()}`)

// ── probe ───────────────────────────────────────────────────────────────────
let done = 0
for (let i = 0; i < pending.length; i += CONCURRENCY) {
  const batch = pending.slice(i, i + CONCURRENCY)
  const verdicts = await Promise.all(batch.map(head))
  batch.forEach((url, index) => { health[url] = verdicts[index] })
  done += batch.length
  if (done % 960 === 0 || done === pending.length) {
    process.stdout.write(`  probed ${done}/${pending.length}\r`)
  }
}
console.log('')

await writeFile(CACHE, JSON.stringify(health))

const alive = [...urls].filter((url) => health[url] === true)
const dead = [...urls].filter((url) => health[url] !== true)
console.log('─'.repeat(56))
console.log(`alive               : ${alive.length.toLocaleString()}`)
console.log(`dead                : ${dead.length.toLocaleString()} (${((dead.length / urls.size) * 100).toFixed(2)}%)`)
console.log('─'.repeat(56))

if (dead.length > 0) {
  const byHost = {}
  for (const url of dead) {
    const host = new URL(url).host
    byHost[host] = (byHost[host] ?? 0) + 1
  }
  console.log('dead by host:', Object.entries(byHost).map(([h, n]) => `${h}=${n}`).join(', '))
}

if (!PRUNE) {
  console.log('Run again with --prune to strip dead urls from the title packs.')
  process.exit(0)
}

// ── strip dead artwork ──────────────────────────────────────────────────────
let postersRemoved = 0
let backdropsRemoved = 0
for (const { file, records } of packs) {
  let touched = false
  for (const record of records) {
    if (record.poster && health[record.poster] !== true) {
      delete record.poster
      postersRemoved += 1
      touched = true
    }
    if (record.backdrop && health[record.backdrop] !== true) {
      delete record.backdrop
      backdropsRemoved += 1
      touched = true
    }
  }
  if (touched) await writeFile(path.join(TITLES, file), JSON.stringify(records))
}
console.log(`posters removed     : ${postersRemoved.toLocaleString()}`)
console.log(`backdrops removed   : ${backdropsRemoved.toLocaleString()}`)
