/**
 * Browser regression checks for the CINEMAX internal player.
 *
 * Requires a built preview server, e.g.:
 *   npm run build
 *   npm run preview -- --port 4187 --strictPort
 *   node scripts/test/player-browser.mjs
 *
 * Optional: BASE_URL=http://127.0.0.1:4187
 *
 * Media bytes are served from a generated local test pattern so the checks do
 * not depend on archive.org being reachable. Source metadata and URLs in the
 * application are not modified.
 */
import assert from 'node:assert/strict'
import { launchBrowser } from '../lib/browser.mjs'
import { serveLocalMedia } from './media-fixture.mjs'

const baseUrl = (process.env.BASE_URL ?? 'http://127.0.0.1:4187').replace(/\/$/, '')
const progressKey = 'cinemax-playback-progress-v1'
const { browser } = await launchBrowser()

let passed = 0
function check(name, condition, detail = '') {
  assert.ok(condition, `${name}${detail ? ` — ${detail}` : ''}`)
  passed += 1
  console.log(`ok ${passed} - ${name}`)
}

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  await context.route('**/*.mp4', serveLocalMedia)
  const page = await context.newPage()
  const consoleErrors = []
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })

  await page.addInitScript(({ key }) => {
    localStorage.setItem(key, JSON.stringify({
      'm-45745:src-Sintel': {
        titleId: 'm-45745',
        sourceId: 'src-Sintel',
        title: 'Sintel',
        poster: '',
        type: 'movie',
        position: 120,
        duration: 888,
        updatedAt: new Date().toISOString(),
        completed: false,
      },
    }))
  }, { key: progressKey })

  await page.goto(`${baseUrl}/watch/m-45745`, { waitUntil: 'domcontentloaded' })
  const player = page.locator('[data-testid="internal-player"]')
  await player.waitFor({ timeout: 30000 })
  await page.waitForFunction(
    () => document.querySelector('[data-testid="internal-player"]')?.getAttribute('data-measured-resolution') !== 'Unknown',
    null,
    { timeout: 60000 },
  )

  check('measured resolution is SD', (await player.getAttribute('data-measured-resolution')) === 'SD')
  check('player reports a paused session after metadata', (await player.getAttribute('data-session-state')) === 'paused')

  await page.getByRole('button', { name: 'Player settings' }).click()
  const resolutionText = await page.getByTestId('measured-resolution').innerText()
  check('settings show measured dimensions, not a publisher label', resolutionText.includes('SD (564×240)'), resolutionText)
  const audioText = await page.getByTestId('audio-info').innerText()
  check('audio availability is explained without a fake selector', audioText.includes('switching unavailable'), audioText)
  await page.getByRole('button', { name: 'Player settings' }).click()

  const resumeToast = await page.getByRole('status').filter({ hasText: 'Resumed at 2:00' }).count()
  check('resume notice appears', resumeToast === 1)
  check('Start over is offered', await page.getByRole('button', { name: 'Start over' }).isVisible())

  await page.getByRole('button', { name: 'Subtitles' }).click()
  await page.getByRole('menuitemradio', { name: /العربية/ }).click()
  await page.locator('video').evaluate((video) => { video.currentTime = 119 })
  await page.waitForTimeout(700)
  const cue = page.getByTestId('active-subtitle')
  check('Arabic subtitle is visible', await cue.isVisible())
  check('Arabic subtitle is RTL', (await cue.getAttribute('dir')) === 'rtl')

  await page.getByRole('button', { name: 'Start over' }).click()
  await page.waitForTimeout(400)
  check('Start over seeks to the beginning', (await page.locator('video').evaluate((video) => video.currentTime)) < 1)
  check('Start over removes saved progress', (await page.evaluate((key) => localStorage.getItem(key), progressKey)) === '{}')

  const qualityClaims = await page.getByText(/Auto|2160p|1440p|1080p|4K/i).count()
  check('no unsupported quality switch is offered', qualityClaims === 0, `found ${qualityClaims} claim(s)`)

  await context.route('**/*.mp4', (route) => route.abort())
  const errorPage = await context.newPage()
  await errorPage.goto(`${baseUrl}/watch/m-45745`, { waitUntil: 'domcontentloaded' })
  const errorPlayer = errorPage.locator('[data-testid="internal-player"]')
  await errorPlayer.waitFor({ timeout: 30000 })
  await errorPage.waitForFunction(
    () => document.querySelector('[data-testid="internal-player"]')?.getAttribute('data-session-state') === 'error',
    null,
    { timeout: 30000 },
  )
  check('unknown resolution remains explicit after a media failure', (await errorPlayer.getAttribute('data-measured-resolution')) === 'Unknown')
  check('media failure shows an alert', await errorPage.getByRole('alert').isVisible())
  check('media failure hides the loading state cleanly', await errorPlayer.locator('video').count() === 1)

  check('no unexpected browser console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '))
  console.log(`\n${passed} player checks passed`)
} finally {
  await browser.close()
}
