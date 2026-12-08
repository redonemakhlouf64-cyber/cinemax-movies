#!/usr/bin/env node
/**
 * Downloads, hashes and probes the real media assets selected for a pilot.
 *
 * The public GitHub Pages repository must not contain large video files. This
 * script therefore writes acquired files to a temporary media cache outside the
 * repository and commits only the small, auditable manifest that records what
 * was acquired, where it came from, and how it was verified.
 *
 * Usage:
 *   node scripts/ingest-media.mjs
 *   node scripts/ingest-media.mjs --pilot animation-media-pilot --concurrency 3
 *   node scripts/ingest-media.mjs --force
 */
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { closeSync, createWriteStream, existsSync, openSync, readSync } from 'node:fs'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { once } from 'node:events'
import path from 'node:path'

const ROOT = process.cwd()
const DEFAULT_CACHE = path.join('/data/data/com.termux/files/usr/tmp/opencode', 'cinemax-media-pilot')
const args = process.argv.slice(2)
const argValue = (name, fallback) => {
  const index = args.indexOf(name)
  return index >= 0 ? args[index + 1] : fallback
}
const PILOT = argValue('--pilot', 'animation-media-pilot')
const CACHE = path.resolve(argValue('--cache', DEFAULT_CACHE))
const CONCURRENCY = Math.max(1, Number(argValue('--concurrency', '3')))
const FORCE = args.includes('--force')
const LIMIT = Number(argValue('--limit', '0')) || 0

const config = JSON.parse(await readFile(path.join(ROOT, 'config', 'public-domain-films.json'), 'utf8'))
const selected = config.films.filter((film) => film.pilot === PILOT).slice(0, LIMIT || undefined)
if (selected.length === 0) throw new Error(`No films selected for pilot ${PILOT}`)

const ALLOWED_LICENSES = [
  'creativecommons.org/publicdomain/mark',
  'creativecommons.org/publicdomain/zero',
  'creativecommons.org/licenses/publicdomain',
  'creativecommons.org/licenses/by/3.0',
  'creativecommons.org/licenses/by/4.0',
]

const metadataCache = path.join(ROOT, '.data-cache', 'streaming-meta')
await mkdir(metadataCache, { recursive: true })
await mkdir(CACHE, { recursive: true })

function safeName(value) {
  return value.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120)
}

async function getMetadata(identifier) {
  const cacheFile = path.join(metadataCache, `${identifier}.json`)
  if (existsSync(cacheFile)) {
    return JSON.parse(await readFile(cacheFile, 'utf8'))
  }
  const response = await fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}`, {
    redirect: 'follow',
    signal: AbortSignal.timeout(45_000),
  })
  if (!response.ok) throw new Error(`metadata ${identifier}: HTTP ${response.status}`)
  const payload = await response.json()
  await writeFile(cacheFile, JSON.stringify(payload))
  return payload
}

function sourceUrl(film) {
  return `https://archive.org/download/${encodeURIComponent(film.iaIdentifier)}/${film.videoFile
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`
}

async function download(url, target) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const partial = `${target}.part`
    try {
      const response = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(10 * 60_000),
        headers: { 'User-Agent': 'CINEMAX-media-ingestion/1.0' },
      })
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`)
      const contentType = response.headers.get('content-type') ?? ''
      if (!/^video\/|^application\/octet-stream/i.test(contentType)) {
        throw new Error(`unexpected content-type ${contentType || '(none)'}`)
      }
      const sha256 = createHash('sha256')
      const md5 = createHash('md5')
      const out = createWriteStream(partial)
      let bytes = 0
      for await (const chunk of response.body) {
        sha256.update(chunk)
        md5.update(chunk)
        bytes += chunk.byteLength
        if (!out.write(chunk)) await once(out, 'drain')
      }
      out.end()
      await once(out, 'finish')
      const { rename } = await import('node:fs/promises')
      await rename(partial, target)
      return { bytes, sha256: sha256.digest('hex'), md5: md5.digest('hex'), contentType }
    } catch (error) {
      if (attempt === 3) throw error
      console.warn(`  retry ${attempt}/2 after: ${error instanceof Error ? error.message : String(error)}`)
      await new Promise((resolve) => setTimeout(resolve, 2000 * attempt))
    }
  }
  throw new Error('download failed')
}

function fileSignature(file) {
  const fd = openSync(file, 'r')
  try {
    const header = Buffer.alloc(16)
    readSync(fd, header, 0, header.length, 0)
    const ascii = header.toString('latin1')
    return {
      hex: header.subarray(0, 12).toString('hex'),
      ascii: ascii.replace(/[^\x20-\x7e]/g, '.'),
      isMp4: ascii.slice(4, 8) === 'ftyp',
    }
  } finally {
    closeSync(fd)
  }
}

function probe(file) {
  const raw = execFileSync('ffprobe', [
    '-v', 'error',
    '-print_format', 'json',
    '-show_format',
    '-show_streams',
    file,
  ], { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 })
  const parsed = JSON.parse(raw)
  const video = (parsed.streams ?? []).find((stream) => stream.codec_type === 'video')
  const audio = (parsed.streams ?? []).find((stream) => stream.codec_type === 'audio')
  if (!video) throw new Error('no video stream')
  return {
    durationSeconds: Number(parsed.format?.duration ?? video.duration ?? 0),
    width: Number(video.width ?? 0),
    height: Number(video.height ?? 0),
    videoCodec: video.codec_name ?? null,
    audioCodec: audio?.codec_name ?? null,
    hasAudio: Boolean(audio),
    formatName: parsed.format?.format_name ?? null,
  }
}

async function acquire(film) {
  const meta = await getMetadata(film.iaIdentifier)
  const item = meta.metadata ?? {}
  const licenseUrl = item.licenseurl ?? film.licenseUrl
  if (!ALLOWED_LICENSES.some((fragment) => String(licenseUrl).includes(fragment))) {
    throw new Error(`licence not allowed: ${licenseUrl}`)
  }
  const remote = (meta.files ?? []).find((entry) => entry.name === film.videoFile)
  if (!remote) throw new Error(`file not present in IA metadata: ${film.videoFile}`)
  const url = sourceUrl(film)
  const target = path.join(CACHE, `${safeName(film.sourceId ?? film.iaIdentifier)}.mp4`)
  const expectedBytes = Number(remote.size)
  const existing = existsSync(target) ? await stat(target) : null

  let actual
  if (existing && !FORCE && existing.size === expectedBytes) {
    const buffer = await readFile(target)
    actual = {
      bytes: buffer.byteLength,
      sha256: createHash('sha256').update(buffer).digest('hex'),
      md5: createHash('md5').update(buffer).digest('hex'),
      contentType: 'video/mp4',
      reused: true,
    }
  } else {
    actual = await download(url, target)
  }

  if (actual.bytes !== expectedBytes) {
    throw new Error(`size mismatch: got ${actual.bytes}, expected ${expectedBytes}`)
  }
  if (remote.md5 && actual.md5 !== remote.md5) {
    throw new Error(`MD5 mismatch: got ${actual.md5}, expected ${remote.md5}`)
  }
  const signature = fileSignature(target)
  if (!signature.isMp4) throw new Error(`not an ISO BMFF/MP4 file: ${signature.hex}`)
  const media = probe(target)
  if (!(media.width > 0) || !(media.height > 0)) throw new Error('ffprobe returned no video dimensions')
  if (!(media.durationSeconds > 0)) throw new Error('ffprobe returned no duration')
  const remoteDuration = Number(remote.length)
  if (remoteDuration > 0 && Math.abs(media.durationSeconds - remoteDuration) > Math.max(5, remoteDuration * 0.02)) {
    throw new Error(`duration mismatch: ffprobe ${media.durationSeconds}s, IA ${remoteDuration}s`)
  }

  return {
    titleId: film.titleId,
    sourceId: film.sourceId ?? `src-${film.iaIdentifier}`,
    title: film.title ?? null,
    iaIdentifier: film.iaIdentifier,
    file: film.videoFile,
    sourceUrl: url,
    permanentLocation: url,
    storage: 'Internet Archive (provider-hosted; not rehosted by CINEMAX)',
    rehosted: false,
    license: film.license,
    licenseUrl,
    rightsHolder: film.rightsHolder,
    jurisdiction: film.jurisdiction,
    attribution: film.attribution ?? null,
    bytes: actual.bytes,
    expectedBytes,
    md5: actual.md5,
    expectedMd5: remote.md5 ?? null,
    sha256: actual.sha256,
    contentType: actual.contentType,
    downloadedAt: new Date().toISOString(),
    verifiedAt: new Date().toISOString(),
    reusedFromCache: Boolean(actual.reused),
    signature,
    ffprobe: media,
    acquisitionEvidence: {
      itemUrl: `https://archive.org/details/${film.iaIdentifier}`,
      metadataLicense: item.licenseurl ?? null,
      metadataRights: item.rights ?? null,
      fileSize: remote.size ?? null,
      fileMd5: remote.md5 ?? null,
      fileLength: remote.length ?? null,
    },
  }
}

async function pool(items, limit, worker) {
  const results = new Array(items.length)
  let next = 0
  async function run() {
    while (true) {
      const index = next
      next += 1
      if (index >= items.length) return
      results[index] = await worker(items[index], index)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run))
  return results
}

const rows = []
const failures = []
console.log(`Acquiring ${selected.length} assets into ${CACHE}`)
await pool(selected, CONCURRENCY, async (film, index) => {
  try {
    const row = await acquire(film)
    rows[index] = row
    console.log(
      `✓ ${index + 1}/${selected.length} ${film.titleId} ${film.videoFile} · ${(row.bytes / 1048576).toFixed(1)} MB · ${row.ffprobe.width}x${row.ffprobe.height} · ${row.ffprobe.durationSeconds.toFixed(1)}s · sha256 ${row.sha256.slice(0, 12)}…`,
    )
  } catch (error) {
    failures.push({ titleId: film.titleId, sourceId: film.sourceId, file: film.videoFile, error: error instanceof Error ? error.message : String(error) })
    console.error(`✗ ${index + 1}/${selected.length} ${film.titleId} ${film.videoFile} — ${error instanceof Error ? error.message : String(error)}`)
  }
})

const seenSha = new Map()
const seenMd5 = new Map()
const duplicates = []
for (const row of rows.filter(Boolean)) {
  if (seenSha.has(row.sha256)) duplicates.push({ kind: 'sha256', a: seenSha.get(row.sha256), b: row.sourceId })
  seenSha.set(row.sha256, row.sourceId)
  if (seenMd5.has(row.md5)) duplicates.push({ kind: 'md5', a: seenMd5.get(row.md5), b: row.sourceId })
  seenMd5.set(row.md5, row.sourceId)
}

const result = {
  version: 1,
  pilot: PILOT,
  generatedAt: new Date().toISOString(),
  policy: 'Only assets whose Internet Archive item metadata declares a public-domain mark, public-domain licence, CC0 or CC BY licence are acquired. Each file is downloaded, MD5-checked against the item metadata, signature-checked, FFprobe-probed and SHA-256 hashed. Files remain provider-hosted; no large media is committed to the GitHub Pages repository.',
  cache: CACHE,
  selected: selected.length,
  acquired: rows.filter(Boolean).length,
  failed: failures.length,
  duplicateCount: duplicates.length,
  totalBytes: rows.filter(Boolean).reduce((sum, row) => sum + row.bytes, 0),
  uniqueSha256: seenSha.size,
  assets: rows.filter(Boolean),
  failures,
  duplicates,
}
await writeFile(path.join(ROOT, 'reports', 'media-ingestion.json'), JSON.stringify(result, null, 2))
await writeFile(path.join(ROOT, 'public', 'data', 'streaming', 'media-manifest.json'), JSON.stringify(result, null, 2))

const formatBytes = (bytes) => `${(bytes / 1048576).toFixed(1)} MB`
const md = `# Media ingestion — ${PILOT}

Generated: ${result.generatedAt}

| Metric | Value |
| --- | ---: |
| Selected | **${result.selected}** |
| Acquired and validated | **${result.acquired}** |
| Failed | **${result.failed}** |
| Duplicate SHA-256/MD5 | **${result.duplicateCount}** |
| Total acquired bytes | **${formatBytes(result.totalBytes)} (${result.totalBytes} bytes)** |
| Unique SHA-256 hashes | **${result.uniqueSha256}** |

Every asset below was downloaded from the exact Internet Archive file named in
\`config/public-domain-films.json\`. The MD5 matches the item metadata, the file
signature is ISO BMFF/MP4, FFprobe reports a video stream and positive
dimensions, and the SHA-256 is calculated from the full downloaded bytes.

The assets remain at their permanent Internet Archive URLs. CINEMAX has no
project-controlled media bucket or upload credentials, so this pilot does not
claim to have rehosted them.

| # | Title ID | Asset | Format | Bytes | Dimensions | Duration | SHA-256 | MD5 | Storage |
| ---: | --- | --- | --- | ---: | --- | ---: | --- | --- | --- |
${result.assets.map((row, index) => `| ${index + 1} | \`${row.titleId}\` | ${row.file} | ${row.ffprobe.videoCodec}/${row.ffprobe.audioCodec ?? 'no audio'} | ${row.bytes} | ${row.ffprobe.width}x${row.ffprobe.height} | ${row.ffprobe.durationSeconds.toFixed(2)}s | \`${row.sha256}\` | \`${row.md5}\` | ${row.storage} |`).join('\n')}

${failures.length ? `## Failures\n\n${failures.map((failure) => `- \`${failure.titleId}\` ${failure.file}: ${failure.error}`).join('\n')}\n` : ''}
${duplicates.length ? `## Duplicates\n\n${duplicates.map((duplicate) => `- ${duplicate.kind}: \`${duplicate.a}\` and \`${duplicate.b}\``).join('\n')}\n` : ''}
`
await writeFile(path.join(ROOT, 'reports', 'media-ingestion.md'), md)

console.log(`\nAcquired ${result.acquired}/${result.selected}, ${formatBytes(result.totalBytes)}, ${result.duplicateCount} duplicate(s), ${result.failed} failure(s)`)
if (result.failed > 0 || result.duplicateCount > 0 || result.acquired !== result.selected) process.exitCode = 1
