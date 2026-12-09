/**
 * Browser regression checks for series seasons, episode routing, episode
 * progress and the episode source registry.
 *
 * The registry check uses a TEST-ONLY in-browser interception that maps the
 * already verified Sintel source object to one catalogue episode. That mapping
 * is never written to the repository and is not a claim that the episode has a
 * real source. It only proves that the route, player and progress architecture
 * accept a verified source without code changes. Media bytes are served from a
 * generated local test pattern because archive.org was unreachable during the
 * test run; the source URL and metadata are unchanged.
 *
 * Requires a built preview server, e.g.:
 *   npm run build
 *   npm run preview -- --port 4187 --strictPort
 *   node scripts/test/episode-browser.mjs
 *
 * Optional: BASE_URL=http://127.0.0.1:4187
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { launchBrowser } from '../lib/browser.mjs'
import { serveLocalMedia } from './media-fixture.mjs'

const baseUrl = (process.env.BASE_URL ?? 'http://127.0.0.1:4187').replace(/\/$/, '')
const progressKey = 'cinemax-playback-progress-v1'
const langKey = 'cinemax-lang'

// A small, real, multi-season catalogue record.
const SERIES = 't-82319'
const SERIES_FIRST_EPISODE = 'tt35653228'
const MOVIE = 'm-45745'
const MOVIE_SOURCE = 'src-Sintel'

const episodeShard = JSON.parse(readFileSync(new URL(`../../public/data/episodes/${SERIES}.json`, import.meta.url), 'utf8'))
const seasonOne = episodeShard.seasons.find((season) => season.season === 1)
const seasonTwo = episodeShard.seasons.find((season) => season.season === 2)
assert.ok(seasonOne?.episodes.length && seasonTwo?.episodes.length, 'expected two populated seasons in t-82319')
const unnumberedShard = JSON.parse(readFileSync(new URL('../../public/data/episodes/t-25062.json', import.meta.url), 'utf8'))
const unnumbered = unnumberedShard.seasons
  .flatMap((season) => season.episodes.map((episode) => ({ season: season.season, episode })))
  .find((entry) => typeof entry.episode.number !== 'number')
assert.ok(unnumbered, 'expected an unnumbered catalogue episode in t-25062')

const sources = JSON.parse(readFileSync(new URL('../../public/data/streaming/sources.json', import.meta.url), 'utf8'))
const sintel = sources.find((source) => source.id === 'src-Sintel')
assert.ok(sintel, 'Sintel source is required for the registry playback check')

const testRegistry = {
  version: 1,
  generatedAt: new Date().toISOString(),
  policy: 'TEST ONLY — Sintel test asset mapped to t-82319:tt35653228 by scripts/test/episode-browser.mjs. Never shipped.',
  sources: { [`${SERIES}:${SERIES_FIRST_EPISODE}`]: [sintel] },
}

const { browser } = await launchBrowser()
let passed = 0

function check(name, condition, detail = '') {
  assert.ok(condition, `${name}${detail ? ` — ${detail}` : ''}`)
  passed += 1
  console.log(`ok ${passed} - ${name}`)
}

function seedProgress({ key, movie, source }) {
  if (localStorage.getItem(key)) return
  localStorage.setItem(key, JSON.stringify({
    [`${movie}:${source}`]: {
      titleId: movie,
      sourceId: source,
      title: 'Sintel',
      poster: '',
      type: 'movie',
      position: 120,
      duration: 888,
      updatedAt: new Date().toISOString(),
      completed: false,
    },
  }))
}

try {
  // ── Metadata-only catalogue browsing and episode routes ────────────────────
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await context.newPage()
  const consoleErrors = []
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })

  await page.goto(`${baseUrl}/title/${SERIES}`, { waitUntil: 'domcontentloaded' })
  await page.getByTestId('season-tab').first().waitFor({ timeout: 30000 })
  const seasonTabs = await page.getByTestId('season-tab').count()
  check('series page lists catalogue seasons', seasonTabs >= 2, `found ${seasonTabs}`)
  const seasonOneLinks = await page.getByTestId('episode-link').evaluateAll((links) => links.map((link) => link.getAttribute('href')))
  check('every season-1 episode links to its own route', seasonOneLinks.length === seasonOne.episodes.length && seasonOneLinks.every((href) => href?.startsWith(`/watch/${SERIES}/season/1/episode/`)), seasonOneLinks.join(', '))
  check('episode link numbering is exact', seasonOneLinks[0]?.endsWith(`/episode/${seasonOne.episodes[0].number}`) && seasonOneLinks.at(-1)?.endsWith(`/episode/${seasonOne.episodes.at(-1).number}`))

  await page.getByTestId('season-tab').nth(1).click()
  await page.waitForFunction((expected) => document.querySelectorAll('[data-testid="episode-link"]').length === expected, seasonTwo.episodes.length)
  const seasonTwoHref = await page.getByTestId('episode-link').first().getAttribute('href')
  check('switching season updates the episode routes', seasonTwoHref === `/watch/${SERIES}/season/2/episode/1`, seasonTwoHref ?? '')

  await page.goto(`${baseUrl}/watch/${SERIES}/season/1/episode/4`, { waitUntil: 'domcontentloaded' })
  await page.getByTestId('episode-code').waitFor({ timeout: 30000 })
  check('episode route opens the exact episode', (await page.getByTestId('episode-code').innerText()).startsWith('S1E04'))
  check('metadata-only state is explicit', await page.getByTestId('episode-unavailable').isVisible())
  check('no video element is fabricated for a metadata-only episode', (await page.locator('video').count()) === 0)
  check('metadata gaps are disclosed', (await page.getByTestId('episode-metadata-gaps').innerText()).includes('synopsis'))
  check('previous episode stays inside season 1', (await page.getByTestId('episode-prev').getAttribute('href')) === `/watch/${SERIES}/season/1/episode/3`)
  check('next episode crosses the season boundary', (await page.getByTestId('episode-next').getAttribute('href')) === `/watch/${SERIES}/season/2/episode/1`)

  await page.getByTestId('episode-next').click()
  await page.waitForURL(`**/watch/${SERIES}/season/2/episode/1`)
  await page.getByTestId('episode-code').waitFor({ timeout: 30000 })
  check('season transition lands on S2E01', (await page.getByTestId('episode-code').innerText()).startsWith('S2E01'))
  check('last episode disables next', await page.getByTestId('episode-next-disabled').isVisible())
  check('previous returns to the season-1 finale', (await page.getByTestId('episode-prev').getAttribute('href')) === `/watch/${SERIES}/season/1/episode/4`)

  await page.goto(`${baseUrl}/watch/${SERIES}/season/9/episode/1`, { waitUntil: 'domcontentloaded' })
  await page.getByTestId('episode-not-found').waitFor({ timeout: 30000 })
  check('missing episode is reported honestly', await page.getByTestId('episode-not-found').isVisible())

  await page.goto(`${baseUrl}/watch/t-25062/season/0/episode/${encodeURIComponent(unnumbered.episode.id)}`, { waitUntil: 'domcontentloaded' })
  await page.getByTestId('episode-code').waitFor({ timeout: 30000 })
  const unnumberedText = await page.getByTestId('episode-code').innerText()
  check('unnumbered special resolves by episode id, not a fake number', unnumberedText.startsWith('S0—') && unnumberedText.includes(unnumbered.episode.title))
  check('unnumbered special is labelled honestly', (await page.getByTestId('episode-details').innerText()).includes('Unnumbered'))

  // ── Episode source registry + real playback + episode progress ─────────────
  const playbackContext = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  await playbackContext.route('**/*.mp4', serveLocalMedia)
  await playbackContext.route('**/data/streaming/episode-sources.json', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(testRegistry) }),
  )
  const playbackPage = await playbackContext.newPage()
  await playbackPage.addInitScript(seedProgress, { key: progressKey, movie: MOVIE, source: MOVIE_SOURCE })
  playbackPage.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })

  await playbackPage.goto(`${baseUrl}/watch/${SERIES}/season/1/episode/1`, { waitUntil: 'domcontentloaded' })
  const player = playbackPage.locator('[data-testid="internal-player"]')
  await player.waitFor({ timeout: 30000 })
  check('registry entry activates the real internal player', await player.isVisible())
  check('verified-source badge is shown only with a registry source', (await playbackPage.getByText('Verified internal source', { exact: false }).count()) >= 1)
  check('episode route still identifies S1E01 during playback', (await playbackPage.getByTestId('episode-code').innerText()).startsWith('S1E01'))

  await playbackPage.waitForFunction(
    () => document.querySelector('[data-testid="internal-player"]')?.getAttribute('data-measured-resolution') !== 'Unknown',
    null,
    { timeout: 60000 },
  )
  check('real media metadata measured', (await player.getAttribute('data-measured-resolution')) === 'SD')

  // French subtitle availability in the real player.
  await playbackPage.getByRole('button', { name: 'Subtitles' }).click()
  await playbackPage.getByRole('menuitemradio', { name: /Français/ }).click()
  await playbackPage.locator('video').evaluate((video) => { video.currentTime = 119 })
  await playbackPage.waitForTimeout(900)
  const frCue = playbackPage.getByTestId('active-subtitle')
  check('French subtitle track is usable', await frCue.isVisible())
  check('French subtitle direction is LTR', (await frCue.getAttribute('dir')) !== 'rtl')

  await playbackPage.locator('video').evaluate(async (video) => {
    video.currentTime = 120
    await video.play().catch(() => {})
  })
  await playbackPage.waitForTimeout(1500)
  check('verified media actually advances', (await playbackPage.locator('video').evaluate((video) => video.currentTime)) > 120)
  await playbackPage.locator('video').evaluate((video) => video.pause())
  await playbackPage.waitForTimeout(900)

  const stored = await playbackPage.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), progressKey)
  const episodeKey = `${SERIES}:${MOVIE_SOURCE}:${SERIES_FIRST_EPISODE}`
  const episodeEntry = stored[episodeKey]
  check('episode progress uses an episode-specific key', Boolean(episodeEntry), Object.keys(stored).join(', '))
  check('episode progress carries season and episode identity', episodeEntry?.seasonNumber === 1 && episodeEntry?.episodeNumber === 1 && episodeEntry?.episodeLabel === 'S1E01' && episodeEntry?.episodeId === SERIES_FIRST_EPISODE)
  check('episode progress has a real position', typeof episodeEntry?.position === 'number' && episodeEntry.position >= 120)
  check('movie progress is not overwritten by episode playback', stored[`${MOVIE}:${MOVIE_SOURCE}`]?.position === 120)

  await playbackPage.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' })
  const card = playbackPage.getByTestId('continue-watching-card').first()
  await card.waitFor({ timeout: 30000 })
  const cardText = await card.innerText()
  check('continue watching shows the episode label', cardText.includes('S1E01'), cardText.replace(/\s+/g, ' '))
  check('continue watching links to the exact episode route', (await card.getByRole('link').first().getAttribute('href')) === `/watch/${SERIES}/season/1/episode/1`)

  // Existing movie playback path still works.
  await playbackPage.goto(`${baseUrl}/watch/${MOVIE}`, { waitUntil: 'domcontentloaded' })
  const moviePlayer = playbackPage.locator('[data-testid="internal-player"]')
  await moviePlayer.waitFor({ timeout: 30000 })
  check('movie playback route still loads its verified player', await moviePlayer.isVisible())
  check('movie resume notice still works', (await playbackPage.getByRole('status').filter({ hasText: 'Resumed at 2:00' }).count()) === 1)

  await playbackContext.close()

  // ── Arabic RTL + mobile layout ─────────────────────────────────────────────
  const rtlContext = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const rtlPage = await rtlContext.newPage()
  await rtlPage.addInitScript((key) => localStorage.setItem(key, 'ar'), langKey)
  await rtlPage.goto(`${baseUrl}/watch/${SERIES}/season/1/episode/4`, { waitUntil: 'domcontentloaded' })
  await rtlPage.getByTestId('episode-code').waitFor({ timeout: 30000 })
  check('Arabic UI sets RTL direction', (await rtlPage.evaluate(() => document.documentElement.dir)) === 'rtl')
  check('Arabic episode navigation is translated', (await rtlPage.getByTestId('episode-prev').innerText()).includes('الحلقة السابقة'))
  check('Arabic episode route has no horizontal overflow', await rtlPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
  check('metadata-only state is visible on mobile', await rtlPage.getByTestId('episode-unavailable').isVisible())

  await rtlPage.goto(`${baseUrl}/title/${SERIES}`, { waitUntil: 'domcontentloaded' })
  await rtlPage.getByTestId('season-tab').nth(1).click()
  await rtlPage.waitForFunction((expected) => document.querySelectorAll('[data-testid="episode-link"]').length === expected, seasonTwo.episodes.length)
  check('season switching works on mobile RTL', (await rtlPage.getByTestId('episode-link').first().getAttribute('href')) === `/watch/${SERIES}/season/2/episode/1`)
  check('series page has no horizontal overflow on mobile RTL', await rtlPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
  await rtlContext.close()

  check('no unexpected browser console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '))
  console.log(`\n${passed} episode checks passed`)
} finally {
  await browser.close()
}
