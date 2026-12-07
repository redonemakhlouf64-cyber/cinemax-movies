import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { buildEmbedUrl, normalizeBaseUrl, redactProviderUrl } from './lib/nexstream.mjs'

const root = process.cwd()
const apiKey = (process.env.NEXSTREAM_API_KEY ?? '').trim()
const baseUrl = normalizeBaseUrl(process.env.NEXSTREAM_BASE_URL)
const allTargets = JSON.parse(await readFile(path.join(root, 'config', 'nexstream-audit-targets.json'), 'utf8'))
const idsArg = process.argv.find((arg) => arg.startsWith('--ids='))
const onlyIds = idsArg
  ? new Set(idsArg.slice('--ids='.length).split(',').map((value) => value.trim()).filter(Boolean))
  : null
const targets = onlyIds ? allTargets.filter((target) => onlyIds.has(target.titleId)) : allTargets
const tmdbMapFile = JSON.parse(await readFile(path.join(root, 'public', 'data', 'providers', 'tmdb-ids.json'), 'utf8'))
const tmdbMap = tmdbMapFile.titles && typeof tmdbMapFile.titles === 'object' ? tmdbMapFile.titles : {}
const browserMode = process.argv.includes('--browser')
const frameOrigin = process.env.NEXSTREAM_FRAME_ORIGIN?.trim() || ''
const reports = path.join(root, 'reports')
const providerDir = path.join(root, 'public', 'data', 'providers')
await mkdir(reports, { recursive: true })
await mkdir(providerDir, { recursive: true })

const checkedAt = new Date().toISOString()

function redact(value) {
  return String(value ?? '').replace(/(apikey=)[^&"'\s]+/gi, '$1[redacted]')
}

function normalize(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function expectedTitle(target) {
  return target.label.replace(/\s+—\s+S\d+\s+E\d+$/i, '').replace(/\s+\(\d{4}\)$/,'').trim()
}

function providerTitleMatches(target, providerTitle) {
  const title = normalize(providerTitle)
  const expected = normalize(expectedTitle(target))
  if (!title || !expected || !title.includes(expected)) return false
  if (target.mediaType !== 'tv') return true
  const marker = `s${String(target.season).padStart(2, '0')}e${String(target.episode).padStart(2, '0')}`
  return title.includes(marker)
}

async function fetchWithRetry(url, attempts = 3) {
  let lastError
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return { response: await fetch(url, { redirect: 'manual', headers: { Accept: 'text/html' } }), error: null }
    } catch (error) {
      lastError = error
      if (attempt < attempts - 1) await new Promise((resolve) => setTimeout(resolve, 1_000 * (attempt + 1)))
    }
  }
  return { response: null, error: lastError }
}

if (!apiKey) {
  const empty = {
    version: 2,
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
  const mapping = tmdbMap[target.titleId]
  const idResolved =
    Boolean(mapping) &&
    mapping.tmdbId === target.tmdbId &&
    mapping.mediaType === target.mediaType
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
    idResolved,
    mapEvidence: mapping?.evidence ?? null,
    urlGenerated: true,
    url: redactProviderUrl(url),
    httpStatus: null,
    contentType: null,
    responseIsHtml: false,
    finalUrl: null,
    httpError: null,
    iframeLoaded: false,
    iframeUrl: null,
    providerTitle: null,
    providerContentTitleMatched: false,
    downstream: [],
    videoObserved: false,
    videoPlaybackVerified: false,
    correctContentVerified: false,
    rights: 'PERMISSION_UNKNOWN',
    classification: 'EXTERNAL_ONLY',
    browserVerified: false,
    error: null,
    checkedAt,
  }
  const { response, error: fetchError } = await fetchWithRetry(url)
  if (response) {
    record.httpStatus = response.status
    record.contentType = response.headers.get('content-type')
    record.responseIsHtml = (response.headers.get('content-type') ?? '').includes('text/html')
    record.finalUrl = redactProviderUrl(response.url || url)
  } else {
    record.httpError = redact(fetchError instanceof Error ? fetchError.message : String(fetchError))
  }

  if (browser) {
    const page = await browser.newPage()
    const consoleErrors = []
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(redact(message.text()))
    })
    page.on('pageerror', (error) => consoleErrors.push(redact(error.message)))
    try {
      if (frameOrigin) {
        await page.goto(frameOrigin, { waitUntil: 'domcontentloaded', timeout: 30_000 })
      } else {
        await page.setContent('<!doctype html><html><body style="margin:0;background:#111"></body></html>')
      }
      const framePromise = new Promise((resolve) => {
        const timer = setTimeout(() => resolve(null), 30_000)
        page.on('framenavigated', (frame) => {
          if (frame === page.mainFrame()) return
          if (frame.url().startsWith(`${new URL(baseUrl).origin}/`)) {
            clearTimeout(timer)
            resolve(frame)
          }
        })
      })
      await page.evaluate((iframeUrl) => {
        const frame = document.createElement('iframe')
        frame.id = 'nexstream-audit-frame'
        frame.src = iframeUrl
        frame.width = '960'
        frame.height = '540'
        frame.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture'
        frame.sandbox = 'allow-scripts allow-same-origin allow-forms allow-presentation'
        frame.style.border = '0'
        document.body.appendChild(frame)
      }, url)
      const frame = await framePromise
      record.browserVerified = true
      record.iframeLoaded = Boolean(frame)
      if (frame) {
        record.iframeUrl = redactProviderUrl(frame.url())
        try {
          let probe = null
          for (let attempt = 0; attempt < 10; attempt += 1) {
            await page.waitForTimeout(2_000)
            probe = await frame.evaluate(() => {
              const videos = [...document.querySelectorAll('video')]
              const iframes = [...document.querySelectorAll('iframe')]
              return {
                title: document.title,
                bodyText: document.body?.innerText?.slice(0, 300) ?? '',
                videoCount: videos.length,
                videos: videos.map((video) => ({
                  readyState: video.readyState,
                  currentTime: video.currentTime,
                  duration: Number.isFinite(video.duration) ? video.duration : null,
                  paused: video.paused,
                  error: video.error ? video.error.code : null,
                  src: video.currentSrc || video.src || null,
                })),
                iframes: iframes.map((frameElement) => ({
                  src: frameElement.src,
                  title: frameElement.title,
                })),
              }
            })
            if (probe.title && probe.title !== 'NexStream Player' && providerTitleMatches(target, probe.title)) break
          }
          record.providerTitle = probe.title
          record.providerContentTitleMatched = providerTitleMatches(target, probe.title)
          record.videoObserved = probe.videos.some((video) => video.readyState >= 2 || video.currentTime > 0)
          record.videoPlaybackVerified = record.videoObserved
          record.correctContentVerified = false
          record.browser = {
            title: probe.title,
            bodyText: redact(probe.bodyText),
            videoCount: probe.videoCount,
            videos: probe.videos.map((video) => ({ ...video, src: video.src ? redact(video.src) : null })),
            iframes: probe.iframes.map((entry) => ({ ...entry, src: redact(entry.src) })),
            consoleErrors: consoleErrors.slice(0, 10),
          }
          const innerFrames = [...new Set(probe.iframes.map((entry) => entry.src).filter(Boolean))]
          for (const innerUrl of innerFrames.slice(0, 3)) {
            const { response: innerResponse, error: innerError } = await fetchWithRetry(innerUrl, 2)
            if (innerResponse) {
              record.downstream.push({
                url: redact(innerUrl),
                httpStatus: innerResponse.status,
                contentType: innerResponse.headers.get('content-type'),
                cfMitigated: innerResponse.headers.get('cf-mitigated'),
                xFrameOptions: innerResponse.headers.get('x-frame-options'),
              })
            } else {
              record.downstream.push({
                url: redact(innerUrl),
                httpStatus: null,
                error: redact(innerError instanceof Error ? innerError.message : String(innerError)),
              })
            }
          }
          record.classification = record.videoObserved ? 'EXTERNAL_ONLY' : 'UNAVAILABLE'
        } catch (error) {
          record.error = error instanceof Error ? error.message : String(error)
          record.classification = 'BROKEN_LINK'
          record.browser = { title: null, consoleErrors: consoleErrors.slice(0, 10) }
        }
      } else {
        record.classification = record.httpStatus ? 'HTTP_ONLY' : 'BROKEN_LINK'
        record.browser = { title: null, consoleErrors: consoleErrors.slice(0, 10) }
      }
    } catch (error) {
      record.error = error instanceof Error ? error.message : String(error)
      record.classification = 'BROKEN_LINK'
    } finally {
      await page.close()
    }
  } else {
    record.classification = record.httpStatus ? 'HTTP_ONLY' : 'BROKEN_LINK'
  }

  // Mission §7 honest status vocabulary, additive to `classification`.
  // A status is assigned only when the recorded evidence supports it:
  // an HTTP 200 on the shell is never treated as playback.
  const downstream = record.downstream ?? []
  const blockedByProvider = downstream.some(
    (entry) => entry.cfMitigated === 'challenge' || entry.xFrameOptions === 'SAMEORIGIN',
  )
  if (record.videoObserved && record.correctContentVerified) {
    record.providerStatus = 'PLAYBACK_VERIFIED'
  } else if (record.httpStatus === 401) {
    record.providerStatus = 'INVALID_API_KEY'
  } else if (record.httpStatus === 404) {
    record.providerStatus = 'INVALID_CONTENT_ID'
  } else if (blockedByProvider) {
    record.providerStatus = 'PROVIDER_BLOCKED'
  } else if (!record.httpStatus) {
    record.providerStatus = 'PROVIDER_UNAVAILABLE'
  } else {
    record.providerStatus = 'EMBED_LOADS_BUT_VIDEO_UNVERIFIED'
  }

  records.push(record)
  console.log(
    `${target.titleId} · ${target.mediaType} · id ${record.idResolved ? 'resolved' : 'unresolved'} · HTTP ${record.httpStatus ?? '—'} · frame ${record.iframeLoaded ? 'loaded' : 'not loaded'} · video ${record.videoObserved ? 'observed' : 'not observed'} · provider title ${record.providerContentTitleMatched ? 'matched' : 'not matched'}`,
  )
}

if (browser) await browser.close()

const payload = {
  version: 2,
  generatedAt: checkedAt,
  provider: 'nexstream-codespecter',
  configured: true,
  browserVerified: records.some((record) => record.browserVerified),
  providerStatusVocabulary: [
    'PLAYBACK_VERIFIED',
    'EMBED_LOADS_BUT_VIDEO_UNVERIFIED',
    'PROVIDER_BLOCKED',
    'DOMAIN_NOT_AUTHORIZED',
    'INVALID_API_KEY',
    'INVALID_CONTENT_ID',
    'PROVIDER_UNAVAILABLE',
    'UNSUPPORTED_FORMAT',
    'NO_AUTHORIZED_SOURCE',
  ],
  note: 'ID resolved means the target matches the published TMDB map. URL generated means the documented route was built. HTTP response is a direct request. Iframe loaded means a real browser attached the provider frame. Video observed means a media element had readyState >= 2 or currentTime > 0. Correct content remains false because the cross-origin player does not expose an authoritative frame-level title/episode. Rights and territory permission remain unknown unless separately reviewed.',
  records,
}
await writeFile(path.join(providerDir, 'nexstream-audit.json'), `${JSON.stringify(payload, null, 2)}\n`)

const commonErrors = [...new Set(records.flatMap((record) => record.browser?.consoleErrors ?? []))]
const summary = {
  idsResolved: records.filter((record) => record.idResolved).length,
  urlsGenerated: records.filter((record) => record.urlGenerated).length,
  http200: records.filter((record) => record.httpStatus === 200).length,
  iframesLoaded: records.filter((record) => record.iframeLoaded).length,
  videosObserved: records.filter((record) => record.videoObserved).length,
  providerTitlesMatched: records.filter((record) => record.providerContentTitleMatched).length,
  downstreamBlocked: records.filter((record) => record.downstream?.some((entry) => entry.error || entry.cfMitigated || (entry.httpStatus ?? 0) >= 400)).length,
  correctVideoContent: records.filter((record) => record.correctContentVerified).length,
}

const report = `# NexStream audit\n\nGenerated: ${checkedAt}\nBrowser: ${browserMode ? `local Chromium (${executablePath})${frameOrigin ? `, frame origin ${frameOrigin}` : ', frame origin about:blank'}` : 'HTTP checks only (no --browser flag)'}\nSelection: ${onlyIds ? `subset ${[...onlyIds].join(', ')} of ${allTargets.length} generated targets` : `all ${allTargets.length} generated targets`}\n\n## Live result summary\n\n- IDs resolved from the published map: ${summary.idsResolved}/${records.length}\n- URLs generated: ${summary.urlsGenerated}/${records.length}\n- HTTP 200 responses: ${summary.http200}/${records.length}\n- Provider iframes loaded: ${summary.iframesLoaded}/${records.length}\n- Provider page titles matching the request: ${summary.providerTitlesMatched}/${records.length}\n- Downstream player blocked: ${summary.downstreamBlocked}/${records.length}\n- Videos observed: ${summary.videosObserved}/${records.length}\n- Correct video content confirmed: ${summary.correctVideoContent}/${records.length}\n\n${commonErrors.length ? `The browser recorded these external errors: ${commonErrors.map((error) => String(error).replace(/\.$/, '')).join(' | ')}. Where the provider shell resolves the requested title, its inner video host refuses framing, so no video element exists to observe.` : 'No browser error was recorded.'}\n\n| Title | Type | TMDB | ID resolved | URL generated | HTTP | Iframe loaded | Video observed | Provider title matched | Correct video content | Rights | Classification |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |\n${records
  .map(
    (record) =>
      `| ${record.label} | ${record.mediaType} | ${record.tmdbId}${record.mediaType === 'tv' ? ` S${record.season}E${record.episode}` : ''} | ${record.idResolved ? 'yes' : 'no'} | ${record.urlGenerated ? 'yes' : 'no'} | ${record.httpStatus ?? '—'} | ${record.iframeLoaded ? 'yes' : 'no'} | ${record.videoObserved ? 'yes' : 'no'} | ${record.providerContentTitleMatched ? 'yes' : 'no'} | ${record.correctContentVerified ? 'yes' : 'no'} | ${record.rights} | ${record.classification} |`,
  )
  .join('\n')}\n\n## Per-target evidence\n\n${records
  .map(
    (record) => `### ${record.label}\n\n- ID resolved: ${record.idResolved ? 'yes' : 'no'} (TMDB map evidence: ${record.mapEvidence ?? 'none'})\n- URL generated: ${record.url}\n- HTTP response: ${record.httpStatus ?? 'no response'}${record.contentType ? ` (${record.contentType})` : ''}\n- Iframe loaded: ${record.iframeLoaded ? 'yes' : 'no'}${record.iframeUrl ? ` — ${record.iframeUrl}` : ''}\n- Provider page title: ${record.providerTitle ?? '—'}\n- Provider title matched requested title/episode: ${record.providerContentTitleMatched ? 'yes' : 'no'}\n- Downstream player: ${record.downstream?.length ? record.downstream.map((entry) => `${entry.url} → ${entry.httpStatus ?? 'no response'}${entry.cfMitigated ? `, cf-mitigated=${entry.cfMitigated}` : ''}${entry.xFrameOptions ? `, x-frame-options=${entry.xFrameOptions}` : ''}${entry.error ? `, error=${entry.error}` : ''}`).join('; ') : 'none'}\n- Video observed: ${record.videoObserved ? 'yes' : 'no'}\n- Correct video content confirmed: ${record.correctContentVerified ? 'yes' : 'no'}\n- Rights status: ${record.rights}\n- Browser errors: ${record.browser?.consoleErrors?.length ? record.browser.consoleErrors.join(' | ') : 'none recorded'}\n- Classification: ${record.classification}`,
  )
  .join('\n\n')}\n\n## Verification levels\n\n- **ID resolved**: the target matches the committed TMDB id map. This is metadata resolution, not playback.\n- **URL generated**: the documented route was built with the provider key. The key is redacted in this report and JSON.\n- **HTTP response**: a direct request to the provider route. A 200 response only proves the player shell was served.\n- **Iframe loaded**: a real browser attached the provider frame. It does not prove the inner video host allows framing.\n- **Downstream player**: the provider shell's inner source URL was fetched directly. A 403/Cloudflare challenge means the shell is not playable even though the shell loaded.\n- **Video observed**: only true when the browser found a media element with \`readyState >= 2\` or \`currentTime > 0\`.\n- **Provider title matched**: the provider page title contained the requested title and TV season/episode marker.\n- **Correct video content confirmed**: **false**. The provider is cross-origin and does not expose an authoritative frame-level title, episode, language, or playback state.\n- **Rights/permission verified**: **no** unless separately recorded. A provider subscription is not a redistribution or public-performance licence.\n\n## Security\n\nThe audit never writes the unredacted \`apikey\` to the report or public JSON. Provider URLs and browser resource URLs are redacted. The key is still visible in the browser iframe URL by the provider's documented design; it is domain-locked, not secret.\n`
await writeFile(path.join(reports, 'NEXSTREAM_AUDIT.md'), report)
console.log(`\nAudit: ${records.length} targets · browserVerified=${payload.browserVerified} · videoObserved=${records.filter((record) => record.videoObserved).length}`)
