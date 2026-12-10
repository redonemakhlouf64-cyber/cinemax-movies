// Counts image URLs embedded in title records (cast/crew) and classifies them
// against the committed portrait-health verdict map, so we know how many need
// probing before any of them can be stripped.
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

const TITLES = path.resolve('public/data/titles')
const health = JSON.parse(await readFile(path.resolve('data-sources/portrait-health.json'), 'utf8'))

const urls = new Map() // url -> count
let records = 0

function walk(value) {
  if (Array.isArray(value)) {
    for (const item of value) walk(item)
    return
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (key === 'image' && typeof child === 'string' && /^https?:/.test(child)) {
        urls.set(child, (urls.get(child) ?? 0) + 1)
      } else {
        walk(child)
      }
    }
  }
}

for (const file of (await readdir(TITLES)).filter((n) => n.startsWith('pack-')).sort()) {
  const pack = JSON.parse(await readFile(path.join(TITLES, file), 'utf8'))
  records += pack.length
  for (const title of pack) walk(title)
}

let knownAlive = 0
let knownDead = 0
let unknown = 0
for (const url of urls.keys()) {
  const verdict = health[url]
  if (verdict === true) knownAlive += 1
  else if (verdict === false) knownDead += 1
  else unknown += 1
}

console.log(`title records scanned : ${records}`)
console.log(`distinct image urls   : ${urls.size}`)
console.log(`  known ALIVE in map  : ${knownAlive}`)
console.log(`  known DEAD  in map  : ${knownDead}`)
console.log(`  not in map (unknown): ${unknown}`)
console.log(`\nneeds probing: ${unknown}`)
