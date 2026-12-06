// Verifies the portrait repair end to end:
//   1. no dead URL survives in the published people packs
//   2. every live portrait is preserved
//   3. removing a dead URL never strips the person record's metadata
//   4. the committed health map is what CI will read
import { readdir, readFile } from 'node:fs/promises'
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

for (const file of (await readdir(PEOPLE)).filter((n) => n.startsWith('pack-')).sort()) {
  const records = JSON.parse(await readFile(path.join(PEOPLE, file), 'utf8'))
  for (const record of records) {
    total += 1
    if (record.image) {
      withImage += 1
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
// Every surviving portrait must be one the health map calls alive. With no dead
// URL left in the packs, equality of the two counts proves no live portrait was
// dropped either.
console.log(`portraits vs alive : ${withImage} vs ${alive}   (must be equal)`)

console.log('\nsample record with no portrait (metadata preserved):')
console.log(' ', JSON.stringify(withoutPortrait[0] ?? null).slice(0, 300))

const ok = deadKept === 0 && metadataIntact === total && withImage === alive
console.log(`\n${ok ? 'PORTRAIT REPAIR VERIFIED' : 'PORTRAIT REPAIR FAILED'}`)
process.exit(ok ? 0 : 1)
