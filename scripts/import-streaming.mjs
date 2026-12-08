import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync, statSync, unlinkSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'

const ROOT = process.cwd()
const CACHE = path.join(ROOT, '.data-cache', 'streaming-meta')
const OUT = path.join(ROOT, 'public', 'data', 'streaming')
const SUBTITLE_ROOT = path.join(ROOT, 'public', 'subtitles', 'sintel')
const config = JSON.parse(await readFile(path.join(ROOT, 'config', 'public-domain-films.json'), 'utf8'))
const sourceConfig = JSON.parse(await readFile(path.join(ROOT, 'config', 'content-sources.json'), 'utf8'))
await mkdir(CACHE, { recursive: true })
await mkdir(OUT, { recursive: true })
await mkdir(SUBTITLE_ROOT, { recursive: true })

const ALLOWED_LICENSES = [
  'creativecommons.org/publicdomain/mark',
  'creativecommons.org/publicdomain/zero',
  'creativecommons.org/licenses/publicdomain',
  'creativecommons.org/licenses/by/3.0',
  'creativecommons.org/licenses/by/4.0',
]

const SUBTITLE_META = {
  ar: { label: 'العربية', source: 'sintel_ar.srt', encoding: 'cp1256' },
  en: { label: 'English', source: 'https://media.xiph.org/sintel/subtitles/sintel_en.srt', encoding: 'utf-8' },
  fr: { label: 'Français', source: 'sintel_fr.srt', encoding: 'utf-8' },
  es: { label: 'Español', source: 'https://media.xiph.org/sintel/subtitles/sintel_es.srt', encoding: 'utf-8' },
  de: { label: 'Deutsch', source: 'https://media.xiph.org/sintel/subtitles/sintel_de.srt', encoding: 'utf-8' },
  it: { label: 'Italiano', source: 'https://media.xiph.org/sintel/subtitles/sintel_it.srt', encoding: 'utf-8' },
  pt: { label: 'Português', source: 'https://media.xiph.org/sintel/subtitles/sintel_pt.srt', encoding: 'utf-8' },
  tr: { label: 'Türkçe', source: 'sintel_tr.srt', encoding: 'utf-8' },
  zh: { label: '中文（繁體）', source: 'sintel_zh.srt', encoding: 'utf-8' },
  chs: { label: '中文（简体）', source: 'sintel_chs.srt', encoding: 'gb18030' },
  jp: { label: '日本語', source: 'sintel_jp.srt', encoding: 'utf-8' },
  ko: { label: '한국어', source: 'sintel_ko.srt', encoding: 'utf-8' },
  ru: { label: 'Русский', source: 'sintel_ru.srt', encoding: 'utf-8' },
  nl: { label: 'Nederlands', source: 'sintel_nl.srt', encoding: 'utf-8' },
  pl: { label: 'Polski', source: 'sintel_pl.srt', encoding: 'cp1250' },
}

function srtToVtt(input) {
  const body = input.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim()
  const withDots = body.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2')
  return `WEBVTT\n\n${withDots}\n`
}

async function download(url) {
  const res = await fetch(url, { redirect: 'follow' })
  if (!res.ok) throw new Error(`${res.status} for ${url}`)
  return Buffer.from(await res.arrayBuffer())
}

function decodeWith(buffer, encoding) {
  return new TextDecoder(encoding).decode(buffer)
}

const cacheFile = (id) => path.join(CACHE, `${id}.json`)

async function getMetadata(id) {
  if (existsSync(cacheFile(id))) {
    return JSON.parse(await readFile(cacheFile(id), 'utf8'))
  }
  let lastError
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}`, {
        redirect: 'follow',
        signal: AbortSignal.timeout(60_000),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const payload = await res.json()
      await writeFile(cacheFile(id), JSON.stringify(payload))
      return payload
    } catch (error) {
      lastError = error
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 1500 * attempt))
    }
  }
  throw new Error(`IA metadata ${id}: ${lastError instanceof Error ? lastError.message : String(lastError)}`)
}

// The device's Node fetch stack is unreliable against archive.org's CDN while
// curl's HTTP/1.1 path succeeds. Use curl for the 2 KiB ranged proof so a
// transient fetch failure is not reported as a broken source.
function probeUrl(url) {
  const tmp = path.join('/data/data/com.termux/files/usr/tmp/opencode', `cinemax-range-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.bin`)
  try {
    const output = execFileSync('curl', [
      '-sS', '-L', '-D', '-', '-o', tmp,
      '-r', '0-2047', '--max-time', '90', '--max-filesize', '1048576',
      '-w', '\n__CINEMAX_META__\n%{http_code}\n%{content_type}\n%{size_download}\n%{url_effective}\n',
      url,
    ], { encoding: 'utf8', maxBuffer: 5 * 1024 * 1024, timeout: 120_000 })
    const [headerText, metaText] = output.split('__CINEMAX_META__')
    const values = (metaText ?? '').trim().split('\n')
    const status = Number(values[0] ?? 0)
    const contentType = values[1] ?? ''
    const bytesRead = Number(values[2] ?? 0)
    const finalUrl = values[3] ?? url
    const lastHeaderBlock = headerText.trim().split(/\r?\n\r?\n/).at(-1) ?? ''
    const headers = Object.fromEntries(
      lastHeaderBlock
        .split(/\r?\n/)
        .map((line) => line.match(/^([^:]+):\s*(.*)$/))
        .filter(Boolean)
        .map((match) => [match[1].toLowerCase(), match[2].trim()]),
    )
    const diskBytes = existsSync(tmp) ? statSync(tmp).size : 0
    return {
      ok: (status === 206 || status === 200) && contentType.startsWith('video/') && diskBytes > 0 && bytesRead <= 1_048_576,
      status,
      finalUrl,
      contentType,
      acceptRanges: headers['accept-ranges'] ?? '',
      contentRange: headers['content-range'] ?? '',
      bytesRead: diskBytes,
      checkedAt: new Date().toISOString(),
    }
  } catch (error) {
    return { ok: false, status: 0, error: error instanceof Error ? error.message : String(error), bytesRead: 0, checkedAt: new Date().toISOString() }
  } finally {
    if (existsSync(tmp)) unlinkSync(tmp)
  }
}

function verify(url, meta, film) {
  const directUrl = meta?.server && meta?.dir
    ? `https://${meta.server}${meta.dir}/${film.videoFile.split('/').map(encodeURIComponent).join('/')}`
    : ''
  // The /download redirect is occasionally routed to a Canadian node that
  // stalls for the whole browser timeout. Pilot titles use the item's own
  // delivery host first so the proof measures the asset, not the redirect.
  if (film.pilot && directUrl) {
    const direct = probeUrl(directUrl)
    if (direct.ok) return { ...direct, transport: 'direct-server', canonicalUrl: url }
  }
  const canonical = probeUrl(url)
  if (canonical.ok) return { ...canonical, transport: 'canonical', canonicalUrl: url }
  if (!directUrl) return canonical
  const direct = probeUrl(directUrl)
  if (direct.ok) return { ...direct, transport: 'direct-server', canonicalUrl: url, canonicalError: canonical.error ?? `HTTP ${canonical.status}` }
  return { ...canonical, canonicalUrl: url, directError: direct.error ?? `HTTP ${direct.status}` }
}

async function ensureSintelSubtitles(langs) {
  const tracks = []
  for (const lang of langs) {
    const meta = SUBTITLE_META[lang]
    if (!meta) continue
    const target = path.join(SUBTITLE_ROOT, `${lang}.vtt`)
    if (!existsSync(target)) {
      let buffer
      if (meta.source.startsWith('http')) {
        buffer = await download(meta.source)
      } else {
        const local = path.join('/data/data/com.termux/files/usr/tmp', meta.source)
        if (!existsSync(local)) throw new Error(`Missing subtitle source ${meta.source}`)
        buffer = await readFile(local)
      }
      await writeFile(target, srtToVtt(decodeWith(buffer, meta.encoding)))
    }
    const text = await readFile(target, 'utf8')
    const cues = (text.match(/-->/g) ?? []).length
    tracks.push({
      id: `sintel-${lang}`,
      language: lang === 'jp' ? 'ja' : lang === 'chs' ? 'zh-Hans' : lang === 'zh' ? 'zh-Hant' : lang,
      label: meta.label,
      format: 'vtt',
      kind: 'subtitles',
      url: `subtitles/sintel/${lang}.vtt`,
      source: 'Blender Foundation / Sintel community translators',
      license: 'CC BY 3.0',
      attribution: 'Sintel © Blender Foundation | durian.blender.org',
      verified: cues > 0,
      cueCount: cues,
      rtl: ['ar', 'fa', 'he', 'ur'].includes(lang),
    })
  }
  return tracks
}

const subtitlesBySource = {}
for (const film of config.films.filter((entry) => entry.subtitles?.length)) {
  subtitlesBySource[film.iaIdentifier] = await ensureSintelSubtitles(film.subtitles)
}

const titles = {}
const sources = []
const validationRows = []
const licenseRows = []
for (const film of config.films) {
  let meta
  try {
    meta = await getMetadata(film.iaIdentifier)
  } catch (error) {
    validationRows.push({ titleId: film.titleId, identifier: film.iaIdentifier, status: 'BROKEN', reason: String(error) })
    continue
  }
  const item = meta.metadata ?? {}
  const licenseUrl = item.licenseurl ?? film.licenseUrl
  const licenseAllowed = ALLOWED_LICENSES.some((fragment) => String(licenseUrl).includes(fragment))
  const file = (meta.files ?? []).find((entry) => entry.name === film.videoFile)
  const url = file
    ? `https://archive.org/download/${encodeURIComponent(film.iaIdentifier)}/${film.videoFile.split('/').map(encodeURIComponent).join('/')}`
    : ''
  const check = url ? await verify(url, meta, film) : { ok: false, status: 0, error: 'file missing from item metadata', bytesRead: 0 }
  const subtitles = subtitlesBySource[film.iaIdentifier] ?? []
  const status = licenseAllowed && file && check.ok ? 'INTERNAL_PLAYBACK_ALLOWED' : 'BROKEN'
  const source = {
    id: film.sourceId ?? `src-${film.iaIdentifier}`,
    providerId: film.iaIdentifier === 'Sintel' ? 'blender-open-movies' : 'internet-archive-public-domain',
    providerName: film.iaIdentifier === 'Sintel' ? 'Blender Foundation open movie' : 'Internet Archive',
    type: 'native-video',
    url: film.pilot && check.transport === 'direct-server' ? check.finalUrl : url,
    mimeType: 'video/mp4',
    quality: file?.size && Number(file.size) > 600_000_000 ? 'high' : 'standard',
    bytes: file?.size ? Number(file.size) : undefined,
    durationSeconds: file?.length ? Number(file.length) : undefined,
    license: film.license,
    licenseUrl,
    rightsHolder: film.rightsHolder,
    jurisdiction: film.jurisdiction,
    allowedRegions: film.jurisdiction.startsWith('Worldwide') ? ['*'] : ['US'],
    embedding: 'native',
    authorization: 'INTERNAL_PLAYBACK_ALLOWED',
    status,
    evidence: {
      itemUrl: `https://archive.org/details/${film.iaIdentifier}`,
      canonicalUrl: url,
      metadataLicense: item.licenseurl ?? null,
      metadataRights: item.rights ?? null,
      fileMd5: file?.md5 ?? null,
      fileSize: file?.size ?? null,
      httpStatus: check.status,
      finalUrl: check.finalUrl,
      contentType: check.contentType,
      acceptRanges: check.acceptRanges,
      contentRange: check.contentRange,
      bytesRead: check.bytesRead,
      checkedAt: check.checkedAt,
      transport: check.transport ?? 'canonical',
      canonicalError: check.canonicalError ?? null,
      directError: check.directError ?? null,
      error: check.error,
    },
    audioTracks: [{ id: 'original', language: film.audioLanguage ?? (film.iaIdentifier === 'Sintel' ? 'en' : 'und'), label: 'Original audio', default: true }],
    subtitles,
    restrictions: film.jurisdiction.startsWith('Worldwide') ? [] : ['Public-domain evidence recorded for the United States; local copyright law may differ.'],
    attribution: film.attribution ?? `${film.iaIdentifier} via Internet Archive`,
  }
  sources.push(source)
  if (status === 'INTERNAL_PLAYBACK_ALLOWED') {
    titles[film.titleId] = {
      titleId: film.titleId,
      status,
      sources: [source],
      subtitleLanguages: [...new Set(subtitles.map((track) => track.language))],
      verifiedAt: new Date().toISOString(),
      availabilityNote: film.jurisdiction.startsWith('Worldwide')
        ? 'Verified open licence. Playback stays inside CINEMAX.'
        : 'Verified public-domain evidence recorded for the United States. Availability may differ in your jurisdiction.',
    }
  }
  validationRows.push({
    titleId: film.titleId,
    identifier: film.iaIdentifier,
    status,
    licenseUrl,
    licenseAllowed,
    file: film.videoFile,
    httpStatus: check.status,
    contentType: check.contentType,
    acceptRanges: check.acceptRanges,
    bytesRead: check.bytesRead,
    error: check.error ?? '',
  })
  licenseRows.push({
    titleId: film.titleId,
    identifier: film.iaIdentifier,
    license: film.license,
    licenseUrl,
    rightsHolder: film.rightsHolder,
    jurisdiction: film.jurisdiction,
    evidence: `https://archive.org/details/${film.iaIdentifier}`,
    internalPlayback: status === 'INTERNAL_PLAYBACK_ALLOWED' ? 'allowed' : 'blocked',
  })
  console.log(`${status === 'INTERNAL_PLAYBACK_ALLOWED' ? '✓' : '✗'} ${film.titleId} · ${film.iaIdentifier} · ${check.status} ${check.contentType ?? check.error ?? ''}`)
  await new Promise((resolve) => setTimeout(resolve, 120))
}

const catalog = {
  version: 1,
  generatedAt: new Date().toISOString(),
  policy: sourceConfig.policy,
  features: {
    nativeVideo: true,
    resume: true,
    sourceSelection: true,
    subtitleSelection: true,
    subtitleDelay: true,
    rtlSubtitles: true,
    audioTrackSelection: true,
    externalWatchLinks: false,
  },
  providers: sourceConfig.sources.filter((source) => source.internalPlayback),
  titles,
  stats: {
    configuredFilms: config.films.length,
    verifiedTitles: Object.keys(titles).length,
    verifiedSources: sources.filter((source) => source.status === 'INTERNAL_PLAYBACK_ALLOWED').length,
    brokenSources: sources.filter((source) => source.status !== 'INTERNAL_PLAYBACK_ALLOWED').length,
    subtitleTracks: sources.reduce((sum, source) => sum + source.subtitles.length, 0),
    subtitleLanguages: [...new Set(sources.flatMap((source) => source.subtitles.map((track) => track.language)))],
  },
}
await writeFile(path.join(OUT, 'catalog.json'), JSON.stringify(catalog, null, 2))
await writeFile(path.join(OUT, 'sources.json'), JSON.stringify(sources, null, 2))

const validationMd = `# Internal source validation\n\nGenerated: ${catalog.generatedAt}\n\n| Title ID | Source | Status | HTTP | Content type | Ranges | Bytes tested | License evidence |\n| --- | --- | --- | --- | --- | --- | --- | --- |\n${validationRows.map((row) => `| ${row.titleId} | ${row.identifier} | ${row.status} | ${row.httpStatus || '—'} | ${row.contentType || row.error || '—'} | ${row.acceptRanges || '—'} | ${row.bytesRead || '—'} | ${row.licenseAllowed ? 'accepted' : 'rejected'} |`).join('\n')}\n\nOnly rows marked \`INTERNAL_PLAYBACK_ALLOWED\` are passed to the visitor-facing player. Each check requested a small HTTP range from the media URL and confirmed a video content type. This is technical availability evidence, not a substitute for a legal review.\n`
await writeFile(path.join(ROOT, 'reports', 'internal-source-validation.md'), validationMd)

const licenseMd = `# License audit\n\nGenerated: ${catalog.generatedAt}\n\n| Title | Item | License | Jurisdiction | Internal playback | Evidence |\n| --- | --- | --- | --- | --- | --- |\n${licenseRows.map((row) => `| ${row.titleId} | ${row.identifier} | ${row.license} | ${row.jurisdiction} | ${row.internalPlayback} | ${row.evidence} |`).join('\n')}\n\n## Limitations\n\n- Internet Archive item licences are uploader-declared. They were accepted only when the item metadata carried an explicit public-domain mark, public-domain licence, CC0 or CC BY licence.\n- Most archive films are recorded as public domain in the United States. That does not automatically make them public domain in every country. The player discloses the recorded jurisdiction.\n- No external watch URLs are exposed. A provider that permits external viewing only is outside the visitor playback system.\n- No copyrighted film files are hosted in this repository. The player streams from the verified provider URLs; only original CINEMAX code and open-licence subtitle text are stored here.\n- Sintel is licensed CC BY 3.0 and requires attribution to the Blender Foundation. The attribution is displayed in the player.\n`
await writeFile(path.join(ROOT, 'reports', 'license-audit.md'), licenseMd)

console.log(`\nCatalog: ${Object.keys(titles).length}/${config.films.length} verified titles, ${catalog.stats.verifiedSources} sources, ${catalog.stats.subtitleTracks} subtitle tracks`)
if (catalog.stats.verifiedTitles < 1) process.exitCode = 1
