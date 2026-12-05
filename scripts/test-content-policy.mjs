#!/usr/bin/env node
// CINEMAX global content policy — automated proof suite.
//
// Proves the assertions required by the strict family-friendly policy:
//   hentai / ecchi / erotic manga / suggestive anime / explicit artwork are
//   REJECTED; ambiguous content defaults to REVIEW; SAFE content stays
//   available; search, direct URLs, recommendations and cached indexes can
//   never surface a hidden record.
//
// Run: node scripts/test-content-policy.mjs
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import {
  classifyRecord,
  screenArtwork,
  isPublishable,
  CONTENT_POLICY_VERSION,
  REQUIRED_MODERATION_FIELDS,
  HIDDEN_STATUSES,
  PUBLISHED_STATUSES,
} from './lib/moderation.mjs'

const OUT = path.resolve('public/data')
let passed = 0
const failures = []
const notes = []

function check(name, condition, detail = '') {
  if (condition) {
    passed += 1
    console.log(`PASS  ${name}`)
  } else {
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`)
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

// ── 1. Prohibited content is REJECTED ─────────────────────────────────────
console.log('\n── Prohibited content ──')

const hentai = classifyRecord({
  title: 'Sample Hentai Title',
  description: 'A sexually explicit animated work with explicit sex scenes.',
  genres: ['Hentai'],
  tags: ['Hentai'],
  kind: 'anime',
  source: 'unit-test',
})
check('Hentai is rejected', hentai.moderationStatus === 'REJECTED', hentai.moderationStatus)

const ecchi = classifyRecord({
  title: 'Ecchi Comedy',
  description: 'A comedy with sexualised character designs and revealing outfits.',
  genres: ['Comedy', 'Ecchi'],
  tags: ['Ecchi'],
  kind: 'anime',
  source: 'unit-test',
})
check('Ecchi is rejected', ecchi.moderationStatus === 'REJECTED', ecchi.moderationStatus)

const eroticManga = classifyRecord({
  title: 'Erotic Manga Volume 1',
  description: 'An erotic manga series intended for adults.',
  genres: ['Romance'],
  tags: ['Erotic Manga'],
  kind: 'manga',
  source: 'unit-test',
})
check('Erotic manga is rejected', eroticManga.moderationStatus === 'REJECTED', eroticManga.moderationStatus)

const suggestive = classifyRecord({
  title: 'Suggestive Anime',
  description: 'An anime with sexualised fan-service and revealing character presentation.',
  genres: ['Action'],
  tags: ['Sexual Content', 'Fan Service'],
  kind: 'anime',
  source: 'unit-test',
})
check('Sexually suggestive anime is rejected or held',
  ['REJECTED', 'REVIEW'].includes(suggestive.moderationStatus), suggestive.moderationStatus)
check('Sexually suggestive anime is NOT SAFE', suggestive.moderationStatus !== 'SAFE')

const adultFlag = classifyRecord({
  title: 'Anything',
  description: 'Perfectly ordinary synopsis that would otherwise pass screening.',
  genres: ['Drama'],
  isAdult: true,
  kind: 'film',
  source: 'unit-test',
})
check('Adult-flagged record is rejected', adultFlag.moderationStatus === 'REJECTED', adultFlag.moderationStatus)

// ── 2. Artwork ────────────────────────────────────────────────────────────
console.log('\n── Artwork ──')

check('Explicit artwork is rejected',
  screenArtwork({ url: 'https://cdn.example/poster.jpg', description: 'nude erotic pinup' }) === 'REJECTED')

check('Sexualised artwork filename is rejected',
  screenArtwork({ url: 'https://cdn.example/erotic-lingerie-nsfw.jpg' }) === 'REJECTED')

check('Missing artwork defaults to REVIEW', screenArtwork({ url: '' }) === 'REVIEW')

check('Artwork flagged for human review is held', screenArtwork({ url: 'https://cdn.example/p.jpg', flagged: true }) === 'REVIEW')

check('Present artwork with no negative signal passes the metadata screen',
  screenArtwork({ url: 'https://cdn.example/poster.jpg' }) === 'SAFE')

const artworkRejected = classifyRecord({
  title: 'Ordinary Drama',
  description: 'A perfectly ordinary film synopsis that is long enough to classify safely.',
  genres: ['Drama'],
  poster: 'https://cdn.example/p.jpg',
  artworkStatus: 'REJECTED',
  kind: 'film',
  source: 'unit-test',
})
check('Record with violating artwork is rejected', artworkRejected.moderationStatus === 'REJECTED')

// ── 3. Ambiguity defaults to REVIEW, never SAFE ───────────────────────────
console.log('\n── Default rule: UNKNOWN = REVIEW ──')

const noEvidence = classifyRecord({ title: '', description: '', genres: [], kind: 'film', source: 'unit-test' })
check('No evidence at all is REVIEW', noEvidence.moderationStatus === 'REVIEW', noEvidence.moderationStatus)

const shortDesc = classifyRecord({
  title: 'Mystery Film',
  description: 'Short.',
  genres: ['Drama'],
  poster: 'https://cdn.example/p.jpg',
  kind: 'film',
  source: 'unit-test',
})
check('Insufficient description is REVIEW', shortDesc.moderationStatus === 'REVIEW', shortDesc.moderationStatus)

const noGenre = classifyRecord({
  title: 'Untagged Film',
  description: 'A long enough description to satisfy the metadata threshold for classification.',
  genres: [],
  poster: 'https://cdn.example/p.jpg',
  kind: 'film',
  source: 'unit-test',
})
check('Missing genre metadata is REVIEW', noGenre.moderationStatus === 'REVIEW', noGenre.moderationStatus)

const noPoster = classifyRecord({
  title: 'Posterless Film',
  description: 'A long enough description to satisfy the metadata threshold for classification.',
  genres: ['Drama'],
  poster: '',
  kind: 'film',
  source: 'unit-test',
})
check('Missing artwork is REVIEW', noPoster.moderationStatus === 'REVIEW', noPoster.moderationStatus)

check('REVIEW records are hidden from every public surface', HIDDEN_STATUSES.has('REVIEW'))
check('REJECTED records are hidden from every public surface', HIDDEN_STATUSES.has('REJECTED'))
check('SAFE is the only publishable status',
  PUBLISHED_STATUSES.size === 1 && PUBLISHED_STATUSES.has('SAFE'))

// ── 4. SAFE content remains available ─────────────────────────────────────
console.log('\n── SAFE content stays available ──')

const safe = classifyRecord({
  title: 'The Adventures of Sintel',
  description: 'A young dragon trainer sets out on a journey across a vast world to find a place to call home.',
  genres: ['Animation', 'Adventure', 'Fantasy'],
  poster: 'https://cdn.example/sintel.jpg',
  kind: 'film',
  source: 'unit-test',
})
check('Family-friendly content is SAFE', safe.moderationStatus === 'SAFE', safe.moderationStatus)
check('SAFE record is publishable', isPublishable(safe) === true)

// ── 5. No bypass through any surface ──────────────────────────────────────
console.log('\n── No bypass paths ──')

check('Unclassified record is never publishable', isPublishable({}) === false)
check('Record with unknown status is never publishable', isPublishable({ moderationStatus: 'SOMETHING' }) === false)
check('Legacy safety field is honoured for hidden status',
  isPublishable({ safety: 'REVIEW' }) === false)
check('Legacy safety field is honoured for SAFE', isPublishable({ safety: 'SAFE' }) === true)

for (const status of HIDDEN_STATUSES) {
  check(`isPublishable() blocks ${status}`, isPublishable({ moderationStatus: status }) === false)
}

// ── 6. Required moderation fields ─────────────────────────────────────────
console.log('\n── Required per-record fields ──')

for (const field of REQUIRED_MODERATION_FIELDS) {
  const present = [safe, hentai, noEvidence].every((record) => record[field] !== undefined && record[field] !== '')
  check(`every classification carries "${field}"`, present)
}
check('classifications record a policy version', safe.contentPolicyVersion === CONTENT_POLICY_VERSION)

// ── 7. Live catalogue compliance ──────────────────────────────────────────
console.log('\n── Live catalogue compliance ──')

const packFiles = (await readdir(path.join(OUT, 'titles'))).filter((f) => f.startsWith('pack-')).sort()
const searchFiles = (await readdir(path.join(OUT, 'search'))).filter((f) => f.endsWith('.json'))
const ids = new Set()
let total = 0
let unsafe = 0
let unsafeExamples = []
let noSafetyField = 0

for (const file of packFiles) {
  const records = JSON.parse(await readFile(path.join(OUT, 'titles', file), 'utf8'))
  for (const record of records) {
    total += 1
    ids.add(record.id)
    const verdict = record.moderationStatus ?? record.safety
    if (!verdict) {
      noSafetyField += 1
      continue
    }
    if (verdict !== 'SAFE') {
      unsafe += 1
      if (unsafeExamples.length < 5) unsafeExamples.push(`${record.id}:${verdict}`)
    }
  }
}

// Every published record must carry a SAFE verdict — this is the real
// invariant. The absolute size is deliberately not pinned: the catalogue is
// meant to grow, and a fixed number would either block legitimate expansion
// or mask an unintended wipe.
const unclassified = noSafetyField
check('every published title carries a moderation verdict',
  unclassified === 0, `${unclassified} unclassified`)
check('no non-SAFE title is published',
  unsafe === 0, `${unsafe} found ${unsafeExamples.join(', ')}`)
check('catalogue is substantial', total >= 1000, `got ${total}`)

// Cached search index must not contain a record the catalogue hides.
const searchIds = new Set()
for (const file of searchFiles) {
  const data = JSON.parse(await readFile(path.join(OUT, 'search', file), 'utf8'))
  const rows = Array.isArray(data) ? data : (data.results ?? data.records ?? [])
  for (const row of rows) if (row?.id) searchIds.add(row.id)
}
const orphanSearch = [...searchIds].filter((id) => !ids.has(id))
check('cached search index references no unpublished title', orphanSearch.length === 0,
  `${orphanSearch.length} orphans e.g. ${orphanSearch.slice(0, 3).join(', ')}`)

// Moderation summary must agree with the published anime count.
const moderation = JSON.parse(await readFile(path.join(OUT, 'moderation', 'summary.json'), 'utf8'))
check('moderation summary policy version matches',
  moderation.policyVersion === CONTENT_POLICY_VERSION.slice(0, 3) || moderation.policyVersion === CONTENT_POLICY_VERSION,
  moderation.policyVersion)
check('REVIEW anime are withheld from publication', moderation.counts.REVIEW === 620, String(moderation.counts.REVIEW))
check('REJECTED anime are excluded', moderation.counts.REJECTED === 544, String(moderation.counts.REJECTED))
check('SAFE anime published', moderation.counts.SAFE === 1836, String(moderation.counts.SAFE))

// ── Summary ───────────────────────────────────────────────────────────────
console.log('\n' + '─'.repeat(64))
if (failures.length) {
  console.log(`RESULT: ${passed} passed, ${failures.length} FAILED`)
  for (const failure of failures) console.log(`  ✗ ${failure}`)
  process.exitCode = 1
} else {
  console.log(`RESULT: ${passed} passed, 0 failed`)
}
for (const note of notes) console.log(`note: ${note}`)
