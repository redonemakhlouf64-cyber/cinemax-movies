/**
 * Agent 2 — validate the discovery shards and audit exports.
 * Exits non-zero on a structural or policy violation.
 */
import { readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const outDir = path.join(root, 'data-sources', 'agent2')
const shardDir = path.join(outDir, 'discovery')
const required = [
  'title_id', 'canonical_title', 'original_title', 'release_year', 'media_type',
  'source_provider', 'source_asset_identifier', 'source_media_url_or_internal_storage_key',
  'license_name', 'license_url', 'rights_evidence', 'commercial_use_allowed',
  'redistribution_allowed', 'internal_hosting_allowed', 'embedding_allowed',
  'territory_restrictions', 'video_format', 'codec', 'measured_width', 'measured_height',
  'duration_seconds', 'audio_tracks', 'subtitle_tracks', 'playback_test_status', 'last_verified_at',
]

const files = (await readdir(shardDir)).filter((file) => file.endsWith('.json')).sort()
const records = []
for (const file of files) {
  const shard = JSON.parse(await readFile(path.join(shardDir, file), 'utf8'))
  if (!Array.isArray(shard)) throw new Error(`${file} is not an array`)
  records.push(...shard)
}

const ids = new Set()
const titleYears = new Set()
const errors = []
for (const [index, record] of records.entries()) {
  for (const field of required) {
    if (!(field in record)) errors.push(`record ${index} missing ${field}`)
  }
  if (ids.has(record.title_id)) errors.push(`duplicate title_id ${record.title_id}`)
  ids.add(record.title_id)
  const key = `${String(record.canonical_title).trim().toLowerCase()}|${record.release_year}`
  if (titleYears.has(key)) errors.push(`duplicate title/year ${key}`)
  titleYears.add(key)
  if (record.playback_test_status !== 'NO_SOURCE_FOUND') errors.push(`${record.title_id} has unexpected status`)
  if (record.source_media_url_or_internal_storage_key !== null) errors.push(`${record.title_id} has a source URL`)
  if (record.video_format !== null || record.codec !== null) errors.push(`${record.title_id} invents a video format`)
  if (record.measured_width !== null || record.measured_height !== null) errors.push(`${record.title_id} invents dimensions`)
  if (record.internal_hosting_allowed !== false || record.embedding_allowed !== false) errors.push(`${record.title_id} claims playback permission`)
}

const audit = JSON.parse(await readFile(path.join(outDir, 'playback-audit.json'), 'utf8'))
const summary = JSON.parse(await readFile(path.join(outDir, 'audit-summary.json'), 'utf8'))
if (audit.records.length !== 31) errors.push(`expected 31 audit records, found ${audit.records.length}`)
if (summary.importedNew !== 0) errors.push('audit summary claims a new import')
if (summary.inAppPlayable !== 26) errors.push('audit summary does not match the 26 existing playable records')
if (summary.candidateBrowserFullyPlayable !== 2) errors.push('audit summary should count two fully playable candidates')

const result = {
  checkedAt: new Date().toISOString(),
  shards: files.length,
  records: records.length,
  uniqueTitleIds: ids.size,
  uniqueTitleYears: titleYears.size,
  auditRecords: audit.records.length,
  errors,
  valid: errors.length === 0,
}
await writeFile(path.join(outDir, 'validation.json'), `${JSON.stringify(result, null, 2)}\n`)
console.log(JSON.stringify(result, null, 2))
if (errors.length) process.exitCode = 1
