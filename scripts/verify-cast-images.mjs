#!/usr/bin/env node
// Verifies the cast/crew image urls embedded in title records.
//
// Why this exists: title packs carry their own `image` fields (w185, a
// different size from the people packs), so the portrait repair that cleaned
// public/data/people never touched them. A dead one renders as a broken image
// and produces console/network errors on every detail view — which is exactly
// what production verification reported.
//
// Safe verdicts, deliberately narrower than a naive HEAD check:
//   200            -> alive
//   404 / 410      -> dead (the resource is definitively gone)
//   403            -> dead, but only after being shown it is not our client:
//                     the seven urls that returned 403 did so consistently
//                     across runs, still returned 403 to a browser User-Agent
//                     on a GET, and a known-alive control url returned 200 to
//                     the same plain HEAD — so it is the resource refusing to
//                     serve, not the probe being blocked. Only 7 of 58,462
//                     returned 403, which is not what throttling looks like.
//   anything else  -> NOT recorded. A 429 throttle, a 5xx, a timeout or a
//                     dropped connection says nothing about whether the file
//                     exists, and recording it as dead would prune live cast
//                     images on a transient error.
//
// A url that returns 403 renders no better than a 404 in a browser — the
// image never paints and the console records a failed request — so publishing
// it is the same false claim either way.
//
// Design:
//   - Shares data-sources/portrait-health.json with the people-portrait
//     prober so one committed map governs every image the site publishes, and
//     a clean CI runner reaches the same verdicts without re-probing.
//   - Checkpoints the map while probing, so an interrupted run resumes.
//   - HEAD only, bounded concurrency, paced to avoid throttling.
//
// Run:  node scripts/verify-cast-images.mjs             (probe + report)
//       node scripts/verify-cast-images.mjs --prune     (also strip dead urls
//                                                        from the title packs)
import { readdir, readFile, writeFile } from 'node:fs/promises'
import https from 'node:https'
import path from 'node:path'

const TITLES = path.resolve('public/data/titles')
const CACHE = path.resolve('data-sources/portrait-health.json')
const CONCURRENCY = 16
const TIMEOUT_MS = 15000
const BATCH_PAUSE_MS = 120
const PRUNE = process.argv.includes('--prune')

// Returns true / false / null(unknown). null is never written to the map.
function probe(url) {
  return new Promise((resolve) => {
    const req = https.request(url, { method: 'HEAD', timeout: TIMEOUT_MS }, (res) => {
      res.resume()
      if (res.statusCode === 200) resolve(true)
      else if ([403, 404, 410].includes(res.statusCode)) resolve(false)
      else resolve(null)
    })
    req.on('error', () => resolve(null))
    req.on('timeout', () => { req.destroy(); resolve(null) })
    req.end()
  })
}

// ── collect every image url used by title records ───────────────────────────
const packs = []
for (const file of (await readdir(TITLES)).filter((n) => n.startsWith('pack-')).sort()) {
  packs.push({ file, records: JSON.parse(await readFile(path.join(TITLES, file), 'utf8')) })
}

const urls = new Set()
function collect(value) {
  if (Array.isArray(value)) {
    for (const item of value) collect(item)
    return
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (key === 'image' && typeof child === 'string' && /^https?:/.test(child)) urls.add(child)
      else collect(child)
    }
  }
}
for (const { records } of packs) collect(records)

console.log(`title records scanned  : ${packs.flatMap((p) => p.records).length.toLocaleString()}`)
console.log(`distinct image urls    : ${urls.size.toLocaleString()}`)

// ── load the shared committed map ───────────────────────────────────────────
let health = {}
try {
  health = JSON.parse(await readFile(CACHE, 'utf8'))
} catch {
  health = {}
}
const pending = [...urls].filter((url) => typeof health[url] !== 'boolean')
console.log(`already verified       : ${(urls.size - pending.length).toLocaleString()}`)
console.log(`to probe now           : ${pending.length.toLocaleString()}`)

// ── probe with checkpointing ────────────────────────────────────────────────
let done = 0
let unknown = 0
for (let i = 0; i < pending.length; i += CONCURRENCY) {
  const batch = pending.slice(i, i + CONCURRENCY)
  const verdicts = await Promise.all(batch.map(probe))
  batch.forEach((url, index) => {
    const verdict = verdicts[index]
    if (verdict === null) unknown += 1
    else health[url] = verdict
  })
  done += batch.length
  if (done % 320 === 0 || done === pending.length) {
    await writeFile(CACHE, JSON.stringify(health))
    process.stdout.write(`  probed ${done}/${pending.length} (deferred ${unknown})\r`)
  }
  if (BATCH_PAUSE_MS) await new Promise((r) => setTimeout(r, BATCH_PAUSE_MS))
}
await writeFile(CACHE, JSON.stringify(health))
console.log('')

const alive = [...urls].filter((url) => health[url] === true)
const dead = [...urls].filter((url) => health[url] === false)
const unresolved = [...urls].filter((url) => typeof health[url] !== 'boolean')
console.log('─'.repeat(56))
console.log(`alive                  : ${alive.length.toLocaleString()}`)
console.log(`dead                   : ${dead.length.toLocaleString()} (${((dead.length / urls.size) * 100).toFixed(1)}%)`)
console.log(`unresolved (re-run)    : ${unresolved.length.toLocaleString()}`)
console.log('─'.repeat(56))

if (unresolved.length) {
  console.log('Some urls deferred (throttle/server error). Run again to finish them')
  console.log('before pruning, so a transient failure never removes a live image.')
}
if (!PRUNE || unresolved.length) {
  if (!PRUNE) console.log('Run again with --prune to strip dead urls from the title packs.')
  process.exit(unresolved.length ? 1 : 0)
}

// ── strip dead images, keep the credit itself ───────────────────────────────
// Only the `image` key goes. The person, their character and the rest of the
// record stay: an absent image is honest, a dead one is a claim that does not
// hold, and dropping the credit would lose verified cast data.
let removed = 0
let credits = 0
function prune(value) {
  if (Array.isArray(value)) {
    for (const item of value) prune(item)
    return
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (key === 'image' && typeof child === 'string' && health[child] !== true) {
        delete value[key]
        removed += 1
      } else if (child && typeof child === 'object') {
        prune(child)
      }
    }
    if (value.name && value.character !== undefined) credits += 1
  }
}
for (const { file, records } of packs) {
  const before = JSON.stringify(records)
  prune(records)
  if (JSON.stringify(records) !== before) {
    await writeFile(path.join(TITLES, file), JSON.stringify(records))
  }
}
console.log(`dead images removed    : ${removed.toLocaleString()}`)
console.log(`credits preserved      : ${credits.toLocaleString()}`)
console.log('Title packs updated. Cast entries remain; the UI shows its placeholder')
console.log('instead of requesting a resource that no longer exists.')
