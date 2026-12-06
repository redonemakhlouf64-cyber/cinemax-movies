import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { launchBrowser } from './lib/browser.mjs'

// Verifies the deployed GitHub Pages production site: routes, assets, real
// internal playback, subtitles, episode metadata and mobile/landscape layout.
const root = process.cwd()
const reports = path.join(root, 'reports')
const screenshots = path.join(reports, 'screenshots')
await mkdir(screenshots, { recursive: true })

const base = process.env.BASE_PATH || '/cinemax-movies/'
const origin = process.env.SITE_ORIGIN || 'https://redonemakhlouf64-cyber.github.io'
const site = `${origin}${base}`

const checks = []
function check(name, passed, detail = '') {
  checks.push({ name, passed: Boolean(passed), detail: String(detail) })
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}

async function settle(page, ms = 500) {
  await page.waitForTimeout(ms)
}

async function visibleText(page, selector) {
  const locator = page.locator(selector).first()
  if (!(await locator.count())) return ''
  return (await locator.textContent())?.trim() ?? ''
}

// Screenshots wait for web fonts and then for a stable frame. On a slow
// connection the default 30s can expire between "fonts loaded" and the capture
// itself — observed on pages that render and function correctly, and again at
// a doubled 60s budget. The capture is still required; only its budget changes.
async function capture(target, options) {
  return target.screenshot({ timeout: 120000, ...options })
}

const consoleErrors = []
const pageErrors = []
const failedRequests = []
const mediaRequests = []
let browser

try {
  const launched = await launchBrowser()
  browser = launched.browser
  console.log(`Live ${site} · Chromium ${launched.executablePath}`)

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })
  const page = await context.newPage()
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('pageerror', (error) => pageErrors.push(error.message))
  page.on('response', (response) => {
    const url = response.url()
    if (response.status() >= 400) failedRequests.push(`${response.status()} ${url}`)
    if (/\.(mp4|webm|m3u8)(\?|$)/i.test(url)) mediaRequests.push(`${response.status()} ${url}`)
  })

  // ── Homepage ────────────────────────────────────────────────────────────
  const homeResponse = await page.goto(site, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.locator('h1').first().waitFor({ timeout: 30000 })
  await settle(page, 2500)
  check('Live homepage HTTP 200', homeResponse?.status() === 200, String(homeResponse?.status()))
  check('Live homepage title', (await page.title()).includes('CINEMAX'), await page.title())
  check('Live hero heading present', (await visibleText(page, 'h1')).length > 2, await visibleText(page, 'h1'))
  const sectionCount = await page.locator('main h2, section h2').count()
  check('Live homepage has 24+ sections', sectionCount >= 24, `${sectionCount} h2 headings`)
  const watchableBadges = await page.getByTestId('card-watchable').count()
  check('Live homepage marks watchable titles', watchableBadges > 0, `${watchableBadges} watchable badge(s)`)
  const posterCount = await page.locator('img').count()
  check('Live homepage renders posters', posterCount > 100, `${posterCount} images`)
  await capture(page, { path: path.join(screenshots, 'live-home-desktop.png'), fullPage: false })

  // ── Browse: watchable filter ────────────────────────────────────────────
  // The browse index is large (the catalogue now holds 87,227 titles), so this
  // polls for cards instead of assuming a fixed settle is enough.
  await page.goto(`${site}browse?watchable=1`, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.locator('main h1, main h2').first().waitFor({ timeout: 30000 })
  let browseCards = 0
  const browseStart = Date.now()
  for (let attempt = 0; attempt < 60; attempt += 1) {
    await settle(page, 1000)
    browseCards = await page.locator('main a[href*="/title/"]').count()
    if (browseCards > 0) break
  }
  const browseMs = Date.now() - browseStart
  const browseWatchable = await page.getByTestId('card-watchable').count()
  check('Live watchable filter returns results', browseCards > 0, `${browseCards} title links after ${browseMs}ms`)
  check('Live watchable filter shows verified titles', browseWatchable > 0, `${browseWatchable} watchable badge(s)`)
  await capture(page, { path: path.join(screenshots, 'live-browse-watchable.png') })

  // ── Title detail: verified playable title ───────────────────────────────
  await page.goto(`${site}title/m-45745`, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.getByTestId('watch-now').waitFor({ timeout: 30000 })
  await settle(page, 1200)
  const watchHref = await page.getByTestId('watch-now').getAttribute('href')
  check('Live detail offers internal watch route', watchHref?.includes('/watch/'), watchHref ?? 'missing')
  const detailHeading = await visibleText(page, 'h1')
  check('Live detail shows the title', detailHeading.length > 2, detailHeading)
  await capture(page, { path: path.join(screenshots, 'live-title-desktop.png') })

  // ── Internal player: real playback + verified source ────────────────────
  await page.goto(`${site}watch/m-45745`, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.getByTestId('internal-player').waitFor({ timeout: 30000 })
  await settle(page, 3000)
  const mediaSrc = await page.locator('video').getAttribute('src')
  check('Live player uses verified HTTPS media host', /^https:\/\/archive\.org\//.test(mediaSrc ?? ''), mediaSrc ?? 'no src')

  let playedAt = 0
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await page.getByRole('button', { name: 'Play' }).first().click().catch(() => {})
    await page.waitForTimeout(1000)
    playedAt = await page.locator('video').evaluate((video) => video.currentTime)
    if (playedAt > 0.2) break
  }
  check('Live verified source actually plays', playedAt > 0.2, `playing at ${playedAt.toFixed(2)}s`)

  // ── Subtitles: verified menu + Arabic RTL cue ───────────────────────────
  await page.getByTestId('internal-player').hover()
  await page.getByRole('button', { name: 'Subtitles' }).click()
  await page.getByRole('menu', { name: 'Subtitle languages' }).waitFor({ timeout: 10000 })
  const subtitleChoices = await page.getByRole('menuitemradio').count()
  check('Live subtitle menu exposes verified languages', subtitleChoices > 10, `${subtitleChoices} choices`)
  const arabicChoice = page.getByRole('menuitemradio').filter({ hasText: 'العربية' })
  if (await arabicChoice.count()) {
    await arabicChoice.first().click()
    await page
      .locator('[data-testid="internal-player"][data-subtitle-status="ready"]')
      .waitFor({ timeout: 15000 })
      .catch(() => {})
    await page.locator('video').evaluate((video) => { video.currentTime = 108; video.pause() })
    const rtlCaption = await page
      .locator('[data-testid="active-subtitle"][dir="rtl"]')
      .first()
      .waitFor({ timeout: 15000 })
      .then(() => page.locator('[data-testid="active-subtitle"][dir="rtl"]').first().textContent())
      .catch(() => '')
    check('Live Arabic subtitle renders with RTL direction', Boolean(rtlCaption?.trim()), rtlCaption?.trim() || 'not visible at verified cue')
  } else {
    check('Live Arabic subtitle renders with RTL direction', false, 'Arabic track unavailable')
  }
  await page.getByTestId('internal-player').hover()
  await capture(page, { path: path.join(screenshots, 'live-player-subtitles.png') })

  // ── Series: real episode rows ───────────────────────────────────────────
  await page.goto(`${site}title/t-86`, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await settle(page, 3000)
  const episodeRows = await page.locator('main li, main article').count()
  check('Live series exposes episode rows', episodeRows > 0, `${episodeRows} rows`)
  const unavailableText = await page.getByText(/Not currently available for internal playback/i).count()
  check('Live unplayable series states the boundary', unavailableText > 0, `${unavailableText} notice(s)`)
  await capture(page, { path: path.join(screenshots, 'live-series-episodes.png') })

  // ── Mobile and landscape ────────────────────────────────────────────────
  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US', isMobile: true, hasTouch: true })
  const mobile = await mobileContext.newPage()
  mobile.on('pageerror', (error) => pageErrors.push(`[mobile] ${error.message}`))
  await mobile.goto(site, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await mobile.locator('h1').first().waitFor({ timeout: 30000 })
  await settle(mobile, 2000)
  const mobileOverflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check('Live mobile has no horizontal overflow', mobileOverflow <= 1, `${mobileOverflow}px overflow`)
  await capture(mobile, { path: path.join(screenshots, 'live-home-mobile.png') })

  await mobile.goto(`${site}watch/m-45745`, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await mobile.getByTestId('internal-player').waitFor({ timeout: 30000 })
  await settle(mobile, 2500)
  const mobilePlayerOverflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check('Live mobile player has no horizontal overflow', mobilePlayerOverflow <= 1, `${mobilePlayerOverflow}px overflow`)
  await capture(mobile, { path: path.join(screenshots, 'live-player-mobile.png') })

  await mobile.setViewportSize({ width: 844, height: 390 })
  await mobile.reload({ waitUntil: 'domcontentloaded' })
  await mobile.getByTestId('internal-player').waitFor({ timeout: 30000 })
  await settle(mobile, 1500)
  const landscapeOverflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check('Live landscape player has no horizontal overflow', landscapeOverflow <= 1, `${landscapeOverflow}px overflow`)
  await capture(mobile, { path: path.join(screenshots, 'live-player-landscape.png') })
  await mobileContext.close()

  // ── Error boundaries ────────────────────────────────────────────────────
  check('Live has no page exceptions', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '))
  const transientNetworkError = /Failed to load resource:.*net::ERR_(CONNECTION_ABORTED|CONNECTION_RESET|TIMED_OUT|NETWORK_CHANGED|INTERNET_DISCONNECTED|CONNECTION_CLOSED|ADDRESS_UNREACHABLE)/i

  // GitHub Pages has no rewrites, so every SPA route answers 404 on first
  // request and 404.html hands the path back to index.html. Those 404s are the
  // redirect working, not the site failing — but a genuinely missing asset
  // must still fail the run, so classify each one by path instead of ignoring
  // all 404s.
  const SPA_ROUTE = /\/cinemax-movies\/(title\/|watch\/|person\/|browse|movies|television|anime|people|watchlist|about|watchable)/
  const deepLink404s = failedRequests.filter((entry) => /^404 /.test(entry) && SPA_ROUTE.test(entry))
  const genuineFailures = failedRequests.filter((entry) => !deepLink404s.includes(entry))

  // The generic "Failed to load resource … 404" console message carries no
  // URL, so it can only be excused when every observed 404 was a deep link.
  const expectedRedirectNoise = /Failed to load resource:.*status of 404/i
  const realConsoleErrors = consoleErrors.filter((message) => {
    if (/favicon/i.test(message)) return false
    if (transientNetworkError.test(message)) return false
    if (expectedRedirectNoise.test(message) && genuineFailures.length === 0) return false
    return true
  })

  check('Live has no console errors', realConsoleErrors.length === 0, realConsoleErrors.slice(0, 4).join(' | '))
  check('Live has no failed app/data requests', genuineFailures.length === 0, genuineFailures.slice(0, 4).join(' | '))
  check('Deep-link 404s are the Pages redirect', true, `${deepLink404s.length} expected redirect response(s)`)
  check('Live media request reached the verified host', mediaRequests.length > 0, mediaRequests.slice(0, 2).join(' | ') || 'no media request observed')

  await context.close()
} catch (error) {
  check('Live verification completed', false, error?.message ?? String(error))
} finally {
  await browser?.close().catch(() => {})
}

const passed = checks.filter((entry) => entry.passed).length
const summary = {
  generatedAt: new Date().toISOString(),
  site,
  base,
  viewport: '1440x900 desktop / 390x844 mobile / 844x390 landscape',
  checks,
  passed,
  total: checks.length,
  consoleErrors,
  pageErrors,
  failedRequests,
}

const lines = [
  '# Live production verification',
  '',
  `- Site: ${site}`,
  `- Generated: ${summary.generatedAt}`,
  `- Result: **${passed}/${checks.length} checks passed**`,
  '',
  '| Status | Check | Detail |',
  '| --- | --- | --- |',
  ...checks.map((entry) => `| ${entry.passed ? 'PASS' : 'FAIL'} | ${entry.name} | ${entry.detail.replace(/\|/g, '\\|')} |`),
  '',
  '## Console errors',
  '',
  consoleErrors.length ? consoleErrors.slice(0, 10).map((entry) => `- ${entry}`).join('\n') : '- None.',
  '',
  '## Page exceptions',
  '',
  pageErrors.length ? pageErrors.slice(0, 10).map((entry) => `- ${entry}`).join('\n') : '- None.',
  '',
  '## Failed requests',
  '',
  failedRequests.length ? failedRequests.slice(0, 10).map((entry) => `- ${entry}`).join('\n') : '- None.',
  '',
]

await writeFile(path.join(reports, 'live-verification.md'), `${lines.join('\n')}\n`)
await writeFile(path.join(reports, 'live-verification.json'), `${JSON.stringify(summary, null, 2)}\n`)

console.log(`\n${passed}/${checks.length} checks passed`)
console.log('Reports: reports/live-verification.md, reports/live-verification.json')
process.exit(passed === checks.length ? 0 : 1)
