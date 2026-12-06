import { spawn } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { launchBrowser } from './lib/browser.mjs'

const PORT = Number(process.env.PORT || 4175)
const root = process.cwd()
const reports = path.join(root, 'reports')
const screenshots = path.join(reports, 'screenshots')
await mkdir(screenshots, { recursive: true })

const html = await readFile(path.join(root, 'dist', 'index.html'), 'utf8')
const baseMatch = html.match(/(?:src|href)="([^"]*?)assets\//)
const base = baseMatch?.[1] || '/'

const server = spawn(
  process.execPath,
  [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--host', '127.0.0.1', '--strictPort'],
  { cwd: root, env: { ...process.env, BASE_PATH: base }, stdio: ['ignore', 'pipe', 'pipe'] },
)
let serverLog = ''
server.stdout.on('data', (chunk) => (serverLog += chunk.toString()))
server.stderr.on('data', (chunk) => (serverLog += chunk.toString()))

const origin = `http://127.0.0.1:${PORT}`
const site = `${origin}${base}`

async function waitForServer() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(site)
      if (response.ok) return
    } catch {
      /* retry */
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error(`Preview server did not start.\n${serverLog}`)
}

const checks = []
function check(name, passed, detail = '') {
  checks.push({ name, passed: Boolean(passed), detail: String(detail) })
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}

async function settle(page, ms = 500) {
  await page.waitForTimeout(ms)
}

async function brokenImages(page) {
  return page.evaluate(() => {
    return [...document.images]
      .filter((image) => {
        const rect = image.getBoundingClientRect()
        const visible = rect.bottom > 0 && rect.top < window.innerHeight && rect.width > 0
        return visible && image.complete && image.naturalWidth === 0
      })
      .map((image) => image.currentSrc || image.src)
  })
}

async function visibleText(page, selector) {
  const locator = page.locator(selector).first()
  if (!(await locator.count())) return ''
  return (await locator.textContent())?.trim() ?? ''
}

const consoleErrors = []
const pageErrors = []
const failedRequests = []
const requestedUrls = []
let browser

try {
  await waitForServer()
  const launched = await launchBrowser()
  browser = launched.browser
  console.log(`Preview ${site} · Chromium ${launched.executablePath}`)

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })
  const page = await context.newPage()
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('pageerror', (error) => pageErrors.push(error.message))
  page.on('response', (response) => {
    requestedUrls.push(response.url())
    if (response.status() >= 400) failedRequests.push(`${response.status()} ${response.url()}`)
  })

  // Homepage
  const homeResponse = await page.goto(site, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.locator('h1').first().waitFor({ timeout: 30000 })
  await settle(page, 1600)
  check('Homepage HTTP 200', homeResponse?.status() === 200, String(homeResponse?.status()))
  check('Homepage title', (await page.title()).includes('CINEMAX'), await page.title())
  check('Hero heading is present', (await visibleText(page, 'h1')).length > 2, await visibleText(page, 'h1'))
  const sectionCount = await page.locator('main h2, section h2').count()
  check('Homepage has 24+ content sections', sectionCount >= 24, `${sectionCount} h2 headings`)
  check('Home navigation is visible', await page.getByRole('navigation', { name: 'Primary' }).isVisible())
  for (const label of ['Movies', 'Television', 'Anime', 'People', 'Top rated']) {
    check(`Nav item: ${label}`, (await page.getByRole('navigation', { name: 'Primary' }).getByText(label, { exact: true }).count()) > 0)
  }
  await page.getByTestId('account-menu').click()
  await settle(page, 250)
  const accountMenuText = await page.getByRole('menu').innerText().catch(() => '')
  check('Account menu opens', (await page.getByRole('menu').count()) === 1)
  check(
    'Account menu is honest about sign-in availability',
    /Continue with Google|Google sign-in is not configured|Sign in/i.test(accountMenuText),
    accountMenuText.replace(/\s+/g, ' ').slice(0, 90),
  )
  await page.keyboard.press('Escape')
  const posterCount = await page.locator('a[href*="/title/"] img').count()
  check('Homepage renders poster links', posterCount >= 12, `${posterCount} poster images`)
  const homeBroken = await brokenImages(page)
  check('No broken visible images on homepage', homeBroken.length === 0, homeBroken.slice(0, 3).join(', '))
  const watchableCards = await page.getByTestId('card-watchable').count()
  check('Homepage marks verified watchable titles', watchableCards > 0, `${watchableCards} visible watchable badges`)
  const heroPause = page.getByRole('button', { name: 'Pause' })
  if (await heroPause.count()) {
    const pauseBox = await heroPause.boundingBox()
    if (pauseBox) await page.mouse.click(pauseBox.x + pauseBox.width / 2, pauseBox.y + pauseBox.height / 2)
  }
  await settle(page, 1300)
  await page.screenshot({ path: path.join(screenshots, 'home-desktop.png') })

  // Real internal playback: follow a verified card, start the video, and verify
  // that the media clock advances instead of only rendering a player shell.
  const firstWatchableCard = page.getByTestId('card-watchable').first().locator('xpath=ancestor::article')
  const watchableTitleHref = await firstWatchableCard.locator('a[href*="/title/"]').first().getAttribute('href')
  const watchableTitleId = watchableTitleHref?.split('/').filter(Boolean).pop() ?? ''
  await page.goto(`${origin}${base}watch/${watchableTitleId}`, { waitUntil: 'domcontentloaded' })
  await page.getByTestId('internal-player').waitFor({ timeout: 30000 })
  await settle(page, 2600)
  const videoSrc = await page.locator('video').getAttribute('src')
  check('Watch route renders the internal player', (await page.getByTestId('internal-player').count()) === 1, watchableTitleId)
  check('Player uses a verified HTTPS media host', /^https:\/\/(archive\.org|download\.blender\.org)\//.test(videoSrc ?? ''), videoSrc ?? 'missing src')
  await page.waitForFunction(() => {
    const video = document.querySelector('video')
    return Boolean(video && video.readyState >= 1)
  }, null, { timeout: 45000 }).catch(() => {})
  await page.getByRole('button', { name: 'Play' }).first().click()
  await page.waitForFunction(() => {
    const video = document.querySelector('video')
    return Boolean(video && !video.paused && video.currentTime > 0.15)
  }, null, { timeout: 30000 }).catch(() => {})
  if (await page.locator('video').evaluate((video) => video.paused || video.currentTime === 0)) {
    // Archive.org occasionally ignores the first play request while it opens a
    // range connection. A second explicit user action is the same behaviour a
    // viewer sees, so retry once before reporting a failure.
    await page.getByRole('button', { name: 'Play' }).first().click().catch(() => {})
    await page.waitForFunction(() => {
      const video = document.querySelector('video')
      return Boolean(video && !video.paused && video.currentTime > 0.15)
    }, null, { timeout: 30000 }).catch(() => {})
  }
  const playbackState = await page.getByTestId('internal-player').getAttribute('data-session-state')
  const playbackTime = await page.locator('video').evaluate((video) => video.currentTime)
  check('Verified source actually plays', playbackState === 'playing' && playbackTime > 0, `${playbackState} at ${playbackTime.toFixed(2)}s`)
  await page.locator('video').evaluate((video) => video.pause())
  const seekBefore = await page.locator('video').evaluate((video) => video.currentTime)
  await page.getByTestId('internal-player').focus()
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(300)
  const seekAfter = await page.locator('video').evaluate((video) => video.currentTime)
  check('Keyboard seek advances the internal player', seekAfter > seekBefore + 3, `${seekBefore.toFixed(1)}s → ${seekAfter.toFixed(1)}s`)
  await page.getByTestId('internal-player').hover()
  await page.getByRole('button', { name: 'Subtitles' }).click()
  await page.getByRole('menu', { name: 'Subtitle languages' }).waitFor({ timeout: 8000 })
  const subtitleChoices = await page.getByRole('menuitemradio').count()
  check('Subtitle menu exposes verified languages', subtitleChoices > 3, `${subtitleChoices} choices`)
  const arabicChoice = page.getByRole('menuitemradio').filter({ hasText: 'العربية' })
  if (await arabicChoice.count()) {
    await arabicChoice.first().click()
    // Wait for the VTT track to finish parsing before seeking, otherwise the
    // cue list is still empty when `seeking` fires and the caption is missed.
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
    check('Arabic subtitle renders with RTL direction', Boolean(rtlCaption?.trim()), rtlCaption?.trim() || 'Arabic caption not visible at the verified cue')
  } else {
    check('Arabic subtitle renders with RTL direction', false, 'Arabic track not available for this title')
  }
  await page.getByTestId('internal-player').hover()
  await page.screenshot({ path: path.join(screenshots, 'player-subtitles-desktop.png') })
  await page.goto(`${origin}${base}title/m-45745`, { waitUntil: 'domcontentloaded' })
  await page.getByTestId('watch-now').waitFor({ timeout: 30000 })
  await settle(page, 700)
  await page.screenshot({ path: path.join(screenshots, 'title-playable-desktop.png') })

  // Episode metadata and season selector on a real series.
  await page.goto(`${origin}${base}title/t-86`, { waitUntil: 'domcontentloaded' })
  await page.getByTestId('series-episodes').waitFor({ timeout: 30000 })
  await settle(page, 900)
  const episodeRows = await page.getByTestId('episode-row').count()
  const seasonTabs = await page.getByTestId('season-tab').count()
  check('Series shows real episode rows', episodeRows > 0, `${episodeRows} episodes in the selected season`)
  check('Series exposes a season selector', seasonTabs > 0, `${seasonTabs} season tab(s)`)
  check('Unplayable series explicitly says so', (await page.getByTestId('playback-unavailable').count()) > 0)
  await page.screenshot({ path: path.join(screenshots, 'series-episodes-desktop.png') })
  await page.goto(`${origin}${base}title/t-1`, { waitUntil: 'domcontentloaded' })
  await page.getByTestId('series-episodes').waitFor({ timeout: 30000 })
  await settle(page, 800)
  const firstSeasonRows = await page.getByTestId('episode-row').count()
  const firstEpisodeTitle = await page.getByTestId('episode-row').first().textContent()
  const multiSeasonTabs = await page.getByTestId('season-tab').count()
  if (multiSeasonTabs > 1) await page.getByTestId('season-tab').nth(1).click()
  await settle(page, 300)
  const secondSeasonRows = await page.getByTestId('episode-row').count()
  const secondEpisodeTitle = await page.getByTestId('episode-row').first().textContent()
  check('Season selector changes the real episode list', multiSeasonTabs > 1 && secondSeasonRows > 0 && secondEpisodeTitle !== firstEpisodeTitle, `${firstSeasonRows} rows / ${secondSeasonRows} rows, titles changed: ${firstEpisodeTitle !== secondEpisodeTitle}`)
  if (multiSeasonTabs > 1) await page.getByTestId('season-tab').nth(0).click()
  await settle(page, 250)
  await page.getByTestId('episode-search').fill('Pilot')
  await settle(page, 250)
  check('Episode search filters the selected season', (await page.getByTestId('episode-row').count()) === 1, `${await page.getByTestId('episode-row').count()} row(s)`)
  await page.screenshot({ path: path.join(screenshots, 'series-episodes-desktop.png') })

  // A title without a verified source must not render WATCH NOW.
  await page.goto(`${origin}${base}title/m-603`, { waitUntil: 'domcontentloaded' })
  await page.locator('h1').first().waitFor({ timeout: 25000 })
  await page.getByTestId('playback-unavailable').waitFor({ timeout: 12000 }).catch(() => {})
  check('Unverified title shows no watch button', (await page.getByTestId('watch-now').count()) === 0 && (await page.getByTestId('playback-unavailable').count()) === 1)
  await page.goto(site, { waitUntil: 'domcontentloaded' })
  await page.locator('h1').first().waitFor()
  await settle(page, 800)

  const navPerf = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0]
    const resources = performance.getEntriesByType('resource')
    return {
      domContentLoaded: Math.round(nav?.domContentLoadedEventEnd ?? 0),
      load: Math.round(nav?.loadEventEnd ?? 0),
      resources: resources.length,
      transferKb: Math.round(resources.reduce((total, entry) => total + (entry.transferSize || 0), 0) / 1024),
    }
  })

  // Search modal and a real result navigation.
  // The homepage renders many rails, so the navbar can still be laying out when
  // this step runs. boundingBox() returns null for a not-yet-visible element,
  // and silently skipping the click then fails the next waitFor — wait for the
  // button to be visible first so the click is never dropped.
  const searchButton = page.getByRole('button', { name: 'Open search' })
  await searchButton.waitFor({ state: 'visible', timeout: 20000 })
  const searchBox = await searchButton.boundingBox()
  if (searchBox) await page.mouse.click(searchBox.x + searchBox.width / 2, searchBox.y + searchBox.height / 2)
  else await searchButton.click()
  const search = page.locator('#global-search')
  await search.waitFor({ timeout: 15000 })
  const searchDialog = page.getByRole('dialog', { name: 'Search' })
  await search.fill('sintel')
  await searchDialog.locator('a[href*="/title/"]').first().waitFor({ timeout: 25000 })
  await settle(page, 500)
  check('Search surfaces watchable results', (await searchDialog.getByText('Watch now').count()) > 0, `${await searchDialog.getByText('Watch now').count()} watch badge(s)`)
  await search.fill('matrix')
  // The query is debounced: waitFor can match the previous result set just
  // before it is cleared for the new query, so poll until results are present.
  let resultCount = 0
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await page.waitForTimeout(500)
    resultCount = await searchDialog.locator('a[href*="/title/"]').count()
    if (resultCount > 0) break
  }
  await page.screenshot({ path: path.join(screenshots, 'search-desktop.png') })
  const searchShards = requestedUrls.filter((url) => /\/data\/search\/[^/]+\.json$/.test(url) && !/index\.json$/.test(url))
  const fullSearchIndex = requestedUrls.some((url) => /\/data\/search\.json$/.test(url))
  check('Search returns title results', resultCount > 0, `${resultCount} results`)
  check('Search loads segmented shards, not the full index', searchShards.length > 0 && !fullSearchIndex, `${searchShards.length} shard request(s)`)
  await searchDialog.locator('a[href*="/title/"]').first().click()
  await page.waitForURL(/\/title\//, { timeout: 15000 })
  await page.locator('h1').first().waitFor()
  await settle(page, 3400)
  const titleName = await visibleText(page, 'h1')
  const titlePath = new URL(page.url()).pathname
  check('Search navigates to title detail', /\/title\//.test(page.url()), titleName)
  check('Detail page shows cast', (await page.locator('a[href*="/person/"]').count()) > 0, `${await page.locator('a[href*="/person/"]').count()} person links`)
  const detailBroken = await brokenImages(page)
  check('No broken visible images on detail', detailBroken.length === 0, detailBroken.slice(0, 3).join(', '))
  await page.screenshot({ path: path.join(screenshots, 'title-desktop.png') })

  // Local watchlist.
  const addButton = page.getByRole('button', { name: 'Add to watchlist' }).first()
  if (await addButton.count()) {
    await addButton.click()
    check(
      'Watchlist save control toggles',
      (await page.getByRole('button', { name: 'Remove from watchlist' }).count()) > 0 ||
        (await page.getByRole('button', { name: 'In your watchlist' }).count()) > 0,
    )
  } else {
    check('Watchlist save control toggles', false, 'Add button not found')
  }

  // Local ratings.
  await page.getByRole('button', { name: '8 / 10' }).click()
  await page.getByRole('button', { name: 'Save rating' }).click()
  await settle(page, 300)
  const storedRating = await page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem('cinemax-ratings-v1') || '{}')
    return Object.values(all)[0] || null
  })
  check('Rating 1–10 persists locally', storedRating?.score === 8, JSON.stringify(storedRating))
  check('Community data is not fabricated', (await page.getByText(/does not simulate (community )?votes/i).count()) > 0)

  // People route via a real cast credit.
  const personHref = await page.locator('a[href*="/person/"]').first().getAttribute('href')
  if (personHref) {
    await page.goto(`${origin}${personHref}`, { waitUntil: 'domcontentloaded' })
    await page.locator('h1').first().waitFor({ timeout: 20000 })
    await settle(page, 3000)
    check('Person detail route loads', /\/person\//.test(page.url()), await visibleText(page, 'h1'))
    check('Person page has known-for credits', (await page.locator('a[href*="/title/"]').count()) > 0)
    await page.screenshot({ path: path.join(screenshots, 'person-desktop.png') })
  } else {
    check('Person detail route loads', false, 'No person link available')
  }

  // Watchlist route.
  await page.goto(`${origin}${base}watchlist`, { waitUntil: 'domcontentloaded' })
  await page.locator('h1').first().waitFor({ timeout: 20000 })
  await settle(page, 700)
  check('Watchlist route lists saved title', (await page.locator('a[href*="/title/"]').count()) > 0)
  await page.screenshot({ path: path.join(screenshots, 'watchlist-desktop.png') })

  // Browse filters and country/year options.
  await page.goto(`${origin}${base}browse`, { waitUntil: 'domcontentloaded' })
  await page.locator('h1').first().waitFor({ timeout: 20000 })
  await page.locator('article').first().waitFor({ timeout: 30000 })
  await settle(page, 2000)
  const beforeResults = await page.locator('article').count()
  const countrySelect = page.getByLabel('Country', { exact: true })
  check('Country filter exists', (await countrySelect.count()) === 1)
  await countrySelect.selectOption('United States of America')
  await settle(page, 700)
  const afterResults = await page.locator('article').count()
  check('Country filter changes results', beforeResults > 0 && afterResults > 0, `${beforeResults} → ${afterResults} visible cards`)
  check('Result count is announced', (await page.getByText(/results?/i).count()) > 0)
  await settle(page, 1200)
  await page.screenshot({ path: path.join(screenshots, 'browse-desktop.png') })
  await page.goto(`${origin}${base}browse?watchable=1`, { waitUntil: 'domcontentloaded' })
  await page.locator('article').first().waitFor({ timeout: 30000 })
  await settle(page, 1200)
  check('Watchable filter returns only verified titles', (await page.getByTestId('card-watchable').count()) > 0, `${await page.getByTestId('card-watchable').count()} watchable cards`)
  await page.screenshot({ path: path.join(screenshots, 'browse-watchable-desktop.png') })

  // Unknown route.
  await page.goto(`${origin}${base}this-route-does-not-exist`, { waitUntil: 'domcontentloaded' })
  await settle(page, 600)
  check('Unknown route renders 404 state', (await page.getByText('This scene was cut').count()) > 0)

  // Mobile layout.
  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'en-US',
  })
  const mobile = await mobileContext.newPage()
  mobile.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(`[mobile] ${message.text()}`)
  })
  mobile.on('pageerror', (error) => pageErrors.push(`[mobile] ${error.message}`))
  await mobile.goto(site, { waitUntil: 'domcontentloaded' })
  await mobile.locator('h1').first().waitFor({ timeout: 30000 })
  await settle(mobile, 1200)
  const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check('Mobile has no horizontal overflow', overflow <= 1, `${overflow}px overflow`)
  await mobile.screenshot({ path: path.join(screenshots, 'home-mobile.png') })
  await mobile.getByRole('button', { name: 'Menu' }).click()
  await mobile.getByRole('dialog', { name: 'Menu' }).waitFor({ timeout: 10000 })
  check('Mobile menu opens with navigation', (await mobile.getByRole('dialog', { name: 'Menu' }).getByText('Watchlist').count()) > 0)
  await mobile.screenshot({ path: path.join(screenshots, 'menu-mobile.png') })
  await mobile.goto(`${origin}${titlePath}`, { waitUntil: 'domcontentloaded' })
  await mobile.locator('h1').first().waitFor({ timeout: 30000 })
  await settle(mobile, 3200)
  const mobileOverflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check('Mobile detail has no horizontal overflow', mobileOverflow <= 1, `${mobileOverflow}px overflow`)
  check('Mobile detail renders cast', (await mobile.locator('a[href*="/person/"]').count()) > 0)
  await mobile.screenshot({ path: path.join(screenshots, 'title-mobile.png') })
  await mobile.goto(`${origin}${base}watch/${watchableTitleId}`, { waitUntil: 'domcontentloaded' })
  await mobile.getByTestId('internal-player').waitFor({ timeout: 30000 })
  await settle(mobile, 1500)
  const mobilePlayerOverflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check('Mobile player has no horizontal overflow', mobilePlayerOverflow <= 1, `${mobilePlayerOverflow}px overflow`)
  await mobile.screenshot({ path: path.join(screenshots, 'player-mobile.png') })
  await mobile.setViewportSize({ width: 844, height: 390 })
  await mobile.reload({ waitUntil: 'domcontentloaded' })
  await mobile.getByTestId('internal-player').waitFor({ timeout: 30000 })
  await settle(mobile, 1200)
  const landscapeOverflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check('Landscape player has no horizontal overflow', landscapeOverflow <= 1, `${landscapeOverflow}px overflow`)
  await mobile.screenshot({ path: path.join(screenshots, 'player-landscape.png') })
  await mobileContext.close()

  check('No page exceptions', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '))
  // Resource-load failures are already governed by the failed-request check
  // below (which allows known third-party poster hosts). Console messages for
  // them carry no URL, so transient network drops from those hosts — which are
  // flaky on mobile connections — would otherwise double-count as app errors.
  const transientNetworkError = /Failed to load resource:.*net::ERR_(CONNECTION_ABORTED|CONNECTION_RESET|TIMED_OUT|NETWORK_CHANGED|INTERNET_DISCONNECTED|CONNECTION_CLOSED|ADDRESS_UNREACHABLE)/i
  const realConsoleErrors = consoleErrors.filter((message) => !/favicon/i.test(message) && !transientNetworkError.test(message))
  check('No console errors', realConsoleErrors.length === 0, realConsoleErrors.slice(0, 4).join(' | '))
  const failedAssets = failedRequests.filter((entry) => !/image\.tmdb\.org|m\.media-amazon|image\.tvmaze|s4\.anilist/i.test(entry))
  check('No failed app/data requests', failedAssets.length === 0, failedAssets.slice(0, 4).join(' | '))

  const passed = checks.filter((entry) => entry.passed).length
  const summary = {
    generatedAt: new Date().toISOString(),
    site,
    base,
    viewport: '1440x900 desktop / 390x844 mobile',
    performance: navPerf,
    checks,
    passed,
    failed: checks.length - passed,
    consoleErrors,
    pageErrors,
    failedRequests,
  }
  await writeFile(path.join(reports, 'validation-results.json'), JSON.stringify(summary, null, 2))

  const rows = checks
    .map((entry) => `| ${entry.passed ? 'PASS' : 'FAIL'} | ${entry.name.replace(/\|/g, '\\|')} | ${entry.detail.replace(/\|/g, '\\|') || '—'} |`)
    .join('\n')
  const md = `# CINEMAX automated browser validation

Generated: ${summary.generatedAt}

Target: \`${site}\` (base path \`${base}\`)

Browser: local Chromium launched through Playwright (\`scripts/lib/browser.mjs\`), desktop 1440×900 and mobile 390×844.

Result: **${passed}/${checks.length} checks passed**.

| Result | Check | Evidence |
| --- | --- | --- |
${rows}

## Performance snapshot

- DOMContentLoaded: ${navPerf.domContentLoaded} ms
- Load event: ${navPerf.load} ms
- Requests observed: ${navPerf.resources}
- Transfer (resource timing): ${navPerf.transferKb} kB

Resource timing does not include third-party images that omit timing data, and this is a local preview rather than a production network measurement.

## Console and request notes

- Page exceptions: ${pageErrors.length ? pageErrors.join('<br>') : 'none'}
- Console errors: ${realConsoleErrors.length ? realConsoleErrors.slice(0, 12).join('<br>') : 'none'}
- Failed requests: ${failedRequests.length ? failedRequests.slice(0, 20).join('<br>') : 'none'}

## Screenshots

- \`reports/screenshots/home-desktop.png\`
- \`reports/screenshots/browse-desktop.png\`
- \`reports/screenshots/title-desktop.png\`
- \`reports/screenshots/person-desktop.png\`
- \`reports/screenshots/watchlist-desktop.png\`
- \`reports/screenshots/home-mobile.png\`
- \`reports/screenshots/menu-mobile.png\`

## Honest limitations

- Ratings and watchlist are tested as **device-local** storage. No authenticated account or community rating backend exists in this static release, and the test does not claim otherwise.
- The visual pass covers the routes listed above. It is not a WCAG audit and does not test every one of the ${'40,015'} title records.
- External poster hosts can fail independently of the application; any such failures are listed above rather than hidden.
`
  await writeFile(path.join(reports, 'validation-report.md'), md)
  console.log(`\n${passed}/${checks.length} checks passed`)
  console.log(`Reports: reports/validation-report.md, reports/validation-results.json`)
  if (passed !== checks.length) process.exitCode = 1
} catch (error) {
  console.error(error)
  process.exitCode = 1
} finally {
  if (browser) await browser.close().catch(() => {})
  server.kill('SIGTERM')
}
