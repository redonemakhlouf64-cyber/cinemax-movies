import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir, stat } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const config = JSON.parse(await readFile(path.join(root, 'config/public-domain-films.json'), 'utf8'))
const evidence = JSON.parse(await readFile(path.join(root, 'config/media-pilot-evidence.json'), 'utf8'))
const catalog = JSON.parse(await readFile(path.join(root, 'public/data/streaming/catalog.json'), 'utf8'))
const pilot = config.films.filter((film) => film.pilot === 'animation-media-pilot')
const pilotRows = new Map(evidence.rows.map((row) => [row.titleId, row]))
const sources = Object.values(catalog.titles ?? {}).flatMap((entry) => entry.sources ?? [])
const sourceById = new Map(sources.map((source) => [source.id, source]))

function walk(dir) {
  return readdir(dir, { withFileTypes: true }).then((entries) => Promise.all(entries.map((entry) => {
    const target = path.join(dir, entry.name)
    return entry.isDirectory() ? walk(target) : [target]
  }))).then((groups) => groups.flat())
}

test('pilot contains exactly 20 animation assets', () => {
  assert.equal(pilot.length, 20)
  assert.equal(new Set(pilot.map((film) => film.titleId)).size, 20)
  assert.equal(new Set(pilot.map((film) => film.sourceId)).size, 20)
  assert.equal(evidence.count, 20)
  assert.equal(evidence.uniqueMd5, 20)
})

test('every pilot asset has exact provider metadata evidence', () => {
  for (const film of pilot) {
    const row = pilotRows.get(film.titleId)
    assert.ok(row, `missing evidence for ${film.titleId}`)
    assert.equal(row.sourceId, film.sourceId)
    assert.equal(row.file, film.videoFile)
    assert.equal(row.iaIdentifier, film.iaIdentifier)
    assert.match(row.md5, /^[0-9a-f]{32}$/)
    assert.match(row.sha1, /^[0-9a-f]{40}$/)
    assert.ok(row.bytes > 0)
    assert.ok(row.width > 0 && row.height > 0)
    assert.ok(row.durationSeconds > 0)
    assert.match(row.sourceUrl, /^https:\/\/archive\.org\/download\//)
    assert.ok(row.license && row.licenseUrl && row.rightsHolder && row.jurisdiction)
    assert.equal(row.sha256, null, 'no full-file SHA-256 may be claimed without the full download')
  }
})

test('every pilot title is verified for native ranged playback', () => {
  for (const film of pilot) {
    const row = pilotRows.get(film.titleId)
    const source = sourceById.get(film.sourceId)
    assert.ok(source, `missing playable source ${film.sourceId}`)
    assert.equal(source.status, 'INTERNAL_PLAYBACK_ALLOWED')
    assert.equal(source.authorization, 'INTERNAL_PLAYBACK_ALLOWED')
    assert.equal(source.embedding, 'native')
    assert.match(source.url, /^https:\/\/(archive\.org\/download|dn[0-9]+\.(?:us|ca)\.archive\.org)\//)
    assert.equal(source.evidence.canonicalUrl, row.sourceUrl)
    assert.equal(source.mimeType, 'video/mp4')
    assert.equal(source.evidence.httpStatus, 206)
    assert.ok(source.evidence.bytesRead > 0)
    assert.ok(source.bytes > 0)
    assert.ok(source.durationSeconds > 0)
    assert.ok(catalog.titles[film.titleId])
    assert.equal(catalog.titles[film.titleId].status, 'INTERNAL_PLAYBACK_ALLOWED')
  }
})

test('pilot titles are animation and media files are not in the Pages repository', async () => {
  const titleFiles = await readdir(path.join(root, 'public/data/titles'))
  const titles = new Map()
  for (const file of titleFiles.filter((name) => name.endsWith('.json'))) {
    for (const title of JSON.parse(await readFile(path.join(root, 'public/data/titles', file), 'utf8'))) titles.set(title.id, title)
  }
  for (const film of pilot) {
    const title = titles.get(film.titleId)
    assert.ok(title, `missing catalogue title ${film.titleId}`)
    assert.ok(title.genres.includes('Animation'), `${film.titleId} is not animation`)
  }
  const publicFiles = await walk(path.join(root, 'public'))
  const largeMedia = []
  for (const file of publicFiles) {
    if (!/\.(mp4|webm|mkv|mov|m4v)$/i.test(file)) continue
    const info = await stat(file)
    if (info.size > 1_048_576) largeMedia.push(`${path.relative(root, file)} (${info.size})`)
  }
  assert.deepEqual(largeMedia, [], `large media found in Pages repository: ${largeMedia.join(', ')}`)
})
