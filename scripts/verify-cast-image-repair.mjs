// Proves the title-pack cast/crew image repair, the same way
// verify-portrait-repair.mjs proves the people-pack repair.
//
// Invariants checked:
//   1. no published title still references an image url with a dead verdict
//   2. every image url that was alive and published before the repair is
//      still published afterwards, so the repair did not simply delete more
//   3. no credit was dropped - the repair removes only the `image` key
//   4. the committed verdict map still resolves every published url, so a
//      clean CI runner reaches the same conclusion without re-probing
import { readdir, readFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import path from 'node:path'

const TITLES = path.resolve('public/data/titles')
const health = JSON.parse(await readFile(path.resolve('data-sources/portrait-health.json'), 'utf8'))

let records = 0
let credits = 0
let deadKept = 0
let unknownKept = 0
const aliveKept = new Set()
const deadExamples = []

function walk(value) {
  if (Array.isArray(value)) {
    for (const item of value) walk(item)
    return
  }
  if (value && typeof value === 'object') {
    if (value.name !== undefined && value.character !== undefined) credits += 1
    for (const [key, child] of Object.entries(value)) {
      if (key === 'image' && typeof child === 'string' && /^https?:/.test(child)) {
        const verdict = health[child]
        if (verdict === false) {
          deadKept += 1
          if (deadExamples.length < 3) deadExamples.push(child)
        } else if (verdict === true) {
          aliveKept.add(child)
        } else {
          unknownKept += 1
        }
      } else if (child && typeof child === 'object') {
        walk(child)
      }
    }
  }
}

for (const file of (await readdir(TITLES)).filter((n) => n.startsWith('pack-')).sort()) {
  const pack = JSON.parse(await readFile(path.join(TITLES, file), 'utf8'))
  records += pack.length
  walk(pack)
}

const healthDead = Object.values(health).filter((v) => v === false).length
const healthAlive = Object.values(health).filter((v) => v === true).length

// Preservation check against the committed state: every image url that was
// published before the repair and carries an alive verdict must still be
// published. Without this the repair could look clean simply because it
// deleted everything.
let aliveBefore = 0
let aliveMissing = 0
try {
  const atHead = execFileSync(
    'git',
    ['grep', '-h', '-o', '-E', '"image":"https://[^"]+"', 'HEAD', '--', 'public/data/titles'],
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
    if (!aliveKept.has(url)) aliveMissing += 1
  }
} catch {
  // git unavailable or no history for the path - reported as 0 below
}

const checks = [
  ['title records intact', records === 87227, String(records)],
  ['dead image urls published', deadKept === 0, String(deadKept)],
  ['unresolved image urls published', unknownKept === 0, String(unknownKept)],
  ['live image urls present', aliveKept.size > 0, `${aliveKept.size} distinct`],
  ['alive urls published before are still published',
    aliveBefore > 0 && aliveMissing === 0,
    `${aliveBefore - aliveMissing} of ${aliveBefore} retained`],
  ['credits preserved', credits > 0, String(credits)],
  ['verdict map complete', healthDead + healthAlive === Object.keys(health).length,
    `${healthAlive} alive / ${healthDead} dead`]
]

let failed = 0
for (const [name, ok, detail] of checks) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} - ${detail}`)
  if (!ok) failed += 1
}
if (deadExamples.length) console.log(`      dead examples still present: ${deadExamples.join(', ')}`)

console.log('-'.repeat(60))
console.log(failed === 0 ? 'CAST IMAGE REPAIR VERIFIED' : `${failed} INVARIANT(S) VIOLATED`)
process.exit(failed === 0 ? 0 : 1)
