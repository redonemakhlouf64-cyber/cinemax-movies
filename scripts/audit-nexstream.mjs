import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { buildEmbedUrl, normalizeBaseUrl, redactProviderUrl } from './lib/nexstream.mjs'

const root = process.cwd()
const apiKey = (process.env.NEXSTREAM_API_KEY ?? '').trim()
const baseUrl = normalizeBaseUrl(process.env.NEXSTREAM_BASE_URL)
const targets = JSON.parse(await readFile(path.join(root, 'config', 'nexstream-audit-targets.json'), 'utf8'))
const browserMode = process.argv.includes('--browser')
const reports = path.join(root, 'reports')
const providerDir = path.join(root, 'public', 'data', 'providers')
await mkdir(reports, { recursive: true })
await mkdir(providerDir, { recursive: true })

const checkedAt = new Date().toISOString()
if (!apiKey) {
  const empty = {
    version: 1,
    generatedAt: checkedAt,
    provider: 'nexstream-codespecter',
    configured: false,
    browserVerified: false,
    records: [],
    note: 'NEXSTREAM_API_KEY was not present. No URL was generated and no playback claim was made.',
  }
  await writeFile(path.join(providerDir, 'nexstream-audit.json'), `${JSON.stringify(empty, null, 2)}\n`)
  await writeFile(
    path.join(reports, 'NEXSTREAM_AUDIT.md'),
    `# NexStream audit\n\nGenerated: ${checkedAt}\n\n**Status: not run.** \`NEXSTREAM_API_KEY\` was not present in the audit environment. No provider URL was generated, no iframe was loaded, and no playback claim is made.\n`,
  )
  console.log('NexStream audit skipped: NEXSTREAM_API_KEY is not configured.')
  process.exit(0)
}

let browser
let executablePath = ''
if (browserMode) {
  const { launchBrowser } = await import('./lib/browser.mjs')
  const launched = await launchBrowser()
  browser = launched.browser
  executablePath = launched.executablePath
}

const records = []
for (const target of targets) {
  const url = buildEmbedUrl({
    baseUrl,
    apiKey,
    mediaType: target.mediaType,
    tmdbId: target.tmdbId,
    season: target.season,
    episode: target.episode,
  })
  const record = {
    titleId: target.titleId,
    label: target.label,
    mediaType: target.mediaType,
    tmdbId: target.tmdbId,
    season: target.season,
    episode: target.episode,
    url: redactProviderUrl(url),
    urlGenerated: true,
    httpStatus: null,
    contentType: null,
    finalUrl: null,
    iframeLoaded: false,
    videoPlaybackVerified: false,
    correctContentVerified: false,
    rights: 'PERMISSION_UNKNOWN',
    classification: 'EXTERNAL_ONLY',
    browserVerified: false,
    error: null,
    checkedAt,
  }
  try {
    const response = await fetch(url, { redirect: 'manual', headers: { Accept: 'text/html' } })
    record.httpStatus = response.status
    record.contentType = response.headers.get('content-type')
    record.finalUrl = redactProviderUrl(response.url || url)
    record.iframeLoaded = response.ok && (response.headers.get('content-type') ?? '').includes('text/html')
  } catch (error) {
    record.error = error instanceof Error ? error.message : String(error)
  }

  if (browser && record.httpStatus) {
    const page = await browser.newPage()
    const consoleErrors = []
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text())
    })
    page.on('pageerror', (error) => consoleErrors.push(error.message))
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 })
      await page.waitForTimeout(8_000)
      const probe = await page.evaluate(() => {
        const videos = [...document.querySelectorAll('video')]
        return {
          title: document.title,
          videoCount: videos.length,
          videos: videos.map((video) => ({
            readyState: video.readyState,
            currentTime: video.currentTime,
            duration: Number.isFinite(video.duration) ? video.duration : null,
            paused: video.paused,
            error: video.error ? video.error.code : null,
          })),
          bodyText: document.body?.innerText?.slice(0, 220) ?? '',
        }
      })
      record.browserVerified = true
      record.browser = { ...probe, consoleErrors: consoleErrors.slice(0, 8) }
      record.videoPlaybackVerified = probe.videos.some((video) => video.readyState >= 2 || video.currentTime > 0)
      record.iframeLoaded = record.iframeLoaded || probe.videoCount > 0
      record.correctContentVerified = false
      record.classification = record.videoPlaybackVerified ? 'EXTERNAL_ONLY' : 'UNAVAILABLE'
    } catch (error) {
      record.error = error instanceof Error ? error.message : String(error)
      record.classification = 'BROKEN_LINK'
    } finally {
      await page.close()
    }
  }

  records.push(record)
  console.log(`${target.titleId} · ${target.mediaType} · HTTP ${record.httpStatus ?? '—'} · frame ${record.iframeLoaded ? 'loaded' : 'not loaded'} · video ${record.videoPlaybackVerified ? 'observed' : 'not verified'}`)
}

if (browser) await browser.close()

const payload = {
  version: 1,
  generatedAt: checkedAt,
  provider: 'nexstream-codespecter',
  configured: true,
  browserVerified: records.some((record) => record.browserVerified),
  note: 'A successful HTTP response and a visible iframe are not proof of playback or of the correct title. videoPlaybackVerified is only true when a browser observed a video element with readyState >= 2 or currentTime > 0. Rights and territory permission remain unknown unless separately reviewed.',
  records,
}
await writeFile(path.join(providerDir, 'nexstream-audit.json'), `${JSON.stringify(payload, null, 2)}\n`)

const report = `# NexStream audit\n\nGenerated: ${checkedAt}\nBrowser: ${browserMode ? `local Chromium (${executablePath})` : 'HTTP checks only (no --browser flag)'}\n\n| Title | Type | TMDB | HTTP | Iframe HTML | Browser | Video observed | Rights | Classification |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- |\n${records
  .map(
    (record) =>
      `| ${record.label} | ${record.mediaType} | ${record.tmdbId}${record.mediaType === 'tv' ? ` S${record.season}E${record.episode}` : ''} | ${record.httpStatus ?? '—'} | ${record.iframeLoaded ? 'yes' : 'no'} | ${record.browserVerified ? 'yes' : 'no'} | ${record.videoPlaybackVerified ? 'yes' : 'no'} | ${record.rights} | ${record.classification} |`,
  )
  .join('\n')}\n\n## Verification levels\n\n- URL generated: yes for every row above.\n- HTTP response: recorded where the provider responded.\n- Iframe loaded: an HTML response or a browser-observed video element, not proof of the selected title.\n- Video playback verified: only true when a real browser observed a media element with \`readyState >= 2\` or \`currentTime > 0\`.\n- Correct content verified: **false**. The provider iframe is cross-origin and does not expose an authoritative title/episode label to CINEMAX.\n- Rights/permission verified: **no**. The provider subscription does not by itself prove redistribution or public-performance rights in every territory.\n\n## Security\n\nThe audit never writes the unredacted \`apikey\` to the report or public JSON. Provider URLs are redacted. The key is still visible in the browser iframe URL by the provider's documented design; it is domain-locked.\n`
await writeFile(path.join(reports, 'NEXSTREAM_AUDIT.md'), report)
console.log(`\nAudit: ${records.length} targets · browserVerified=${payload.browserVerified}`)
