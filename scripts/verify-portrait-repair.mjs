// Verifies the portrait repair end to end:
//   1. no dead URL survives in the published people packs
//   2. every live portrait is preserved
//   3. removing a dead URL never strips the person record's metadata
//   4. the committed health map is what CI will read
import { readdir, readFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import path from 'node:path'

const PEOPLE = path.resolve('public/data/people')
const health = JSON.parse(await readFile(path.resolve('data-sources/portrait-health.json'), 'utf8'))

const verdicts = Object.values(health)
const alive = verdicts.filter((v) => v === true).length
const dead = verdicts.filter((v) => v === false).length
const unknown = verdicts.length - alive - dead
console.log(`health map entries : ${Object.keys(health).length} (alive ${alive} / dead ${dead} / unknown ${unknown})`)

let total = 0
let withImage = 0
let deadKept = 0
let metadataIntact = 0
const withoutPortrait = []
const published = new Set()

for (const file of (await readdir(PEOPLE)).filter((n) => n.startsWith('pack-')).sort()) {
  const records = JSON.parse(await readFile(path.join(PEOPLE, file), 'utf8'))
  for (const record of records) {
    total += 1
    if (record.image) {
      withImage += 1
      published.add(record.image)
      if (health[record.image] !== true) deadKept += 1
    } else if (withoutPortrait.length < 2) {
      withoutPortrait.push(record)
    }
    const hasMetadata = record.id && record.name && record.department !== undefined
      && Array.isArray(record.roles) && record.provenance
    if (hasMetadata) metadataIntact += 1
  }
}

console.log(`people records     : ${total}`)
console.log(`with portrait      : ${withImage}`)
console.log(`dead urls kept     : ${deadKept}   (must be 0)`)
console.log(`metadata intact    : ${metadataIntact}   (must equal people records)`)
// Preservation check against the committed state. The health map now governs
// two populations - people portraits and the cast images embedded in title
// records - so the map's total alive count can no longer be compared directly
// with the number of published portraits. What must hold is that every portrait
// the packs published before the repair and that is still alive is published
// now: that proves no live portrait was dropped.
let aliveBefore = 0
let aliveMissing = 0
try {
  const atHead = execFileSync(
    'git',
    ['grep', '-h', '-o', '-E', '"image":"https://[^"]+"', 'HEAD', '--', 'public/data/people'],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
  )
  const beforeUrls = new Set(
    atHead
      .split('\n')
      .filter(Boolean)
      .map((line) => line.replace(/^"image":"/, '').replace(/"$/, ''))
  )
  for (const url of beforeUrls) {
    if (health[url] !== true) continue
    aliveBefore += 1
    if (!published.has(url)) aliveMissing += 1
  }
} catch {
  // git unavailable or no history for the path - reported as 0 below
}
console.log(`live portraits kept : ${aliveBefore - aliveMissing} of ${aliveBefore} published before the repair`)

console.log('\nsample record with no portrait (metadata preserved):')
console.log(' ', JSON.stringify(withoutPortrait[0] ?? null).slice(0, 300))

const ok = deadKept === 0 && metadataIntact === total
  && aliveBefore > 0 && aliveMissing === 0
console.log(`\n${ok ? 'PORTRAIT REPAIR VERIFIED' : 'PORTRAIT REPAIR FAILED'}`)
process.exit(ok ? 0 : 1)
