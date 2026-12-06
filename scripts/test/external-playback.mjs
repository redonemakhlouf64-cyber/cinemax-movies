import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { launchBrowser } from '../lib/browser.mjs'

const root = process.cwd()
const port = Number(process.env.PORT || 4188)
const origin = `http://127.0.0.1:${port}`
const site = `${origin}/`
const testKey = 'nx_test_only_not_a_real_provider_key'
const configPath = path.join(root, 'public', 'data', 'providers', 'nexstream.json')

const previousConfig = existsSync(configPath) ? await readFile(configPath, 'utf8') : null
let server
let browser
const checks = []

function check(name, passed, detail = '') {
  checks.push({ name, passed: Boolean(passed), detail: String(detail) })
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}

async function waitForServer() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const response = await fetch(site)
      if (response.ok) return
    } catch {
      /* retry */
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error('Preview server did not start.')
}

async function mockProvider(page) {
  await page.route('https://api.codespecters.com/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><html><head><title>Mock NexStream</title></head><body><video controls></video></body></html>',
    })
  })
}

try {
  const build = spawnSync('npm', ['run', 'build'], {
    cwd: root,
    env: {
      ...process.env,
      BASE_PATH: '/',
      NEXSTREAM_API_KEY: testKey,
      NEXSTREAM_BASE_URL: 'https://api.codespecters.com',
    },
    encoding: 'utf8',
  })
  if (build.status !== 0) {
    throw new Error(`Build failed.\n${build.stdout}\n${build.stderr}`)
  }

  server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(port), '--host', '127.0.0.1', '--strictPort'], {
    cwd: root,
    env: { ...process.env, BASE_PATH: '/' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  await waitForServer()

  const launched = await launchBrowser()
  browser = launched.browser
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  await mockProvider(page)

  await page.goto(`${site}watch/m-597`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('[data-testid="external-player"]', { timeout: 20_000 })
  const movieSrc = await page.locator('[data-testid="external-player"] iframe').getAttribute('src')
  const movieUrl = new URL(movieSrc)
  check('movie embed uses the documented TMDB route', movieUrl.pathname === '/embed/movie/597', movieUrl.pathname)
  check('movie embed uses the provider origin', movieUrl.origin === 'https://api.codespecters.com', movieUrl.origin)
  check('external iframe is clearly labelled', (await page.locator('[data-testid="external-player"]').innerText()).includes('NexStream by CodeSpecter'))
  check('external disclosure rejects an internal-playback claim', (await page.locator('[data-testid="external-disclosure"]').innerText()).toLowerCase().includes('does not host'))
  const sandbox = await page.locator('[data-testid="external-player"] iframe').getAttribute('sandbox')
  const allow = await page.locator('[data-testid="external-player"] iframe').getAttribute('allow')
  check('iframe is sandboxed without popups', Boolean(sandbox?.includes('allow-scripts')) && !sandbox?.includes('allow-popups'), sandbox ?? '')
  check('iframe permits fullscreen and encrypted media', Boolean(allow?.includes('fullscreen')) && Boolean(allow?.includes('encrypted-media')), allow ?? '')
  check('external player does not create an internal video element', (await page.locator('[data-testid="external-player"] video').count()) === 0)

  await page.goto(`${site}watch/t-82?season=1&episode=1`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('[data-testid="external-player"]', { timeout: 20_000 })
  const tvSrc = await page.locator('[data-testid="external-player"] iframe').getAttribute('src')
  const tvUrl = new URL(tvSrc)
  check('TV embed uses the documented season/episode route', tvUrl.pathname === '/embed/tv/1399/1/1', tvUrl.pathname)
  check('TV heading identifies the selected episode', (await page.locator('[data-testid="watch-episode-heading"]').innerText()).includes('S1 E01'))
  const episodeLinks = await page.locator('[data-testid="watch-episode-navigation"] a').count()
  check('real episode navigation is rendered', episodeLinks > 1, String(episodeLinks))

  const invalidEpisode = await context.newPage()
  await mockProvider(invalidEpisode)
  await invalidEpisode.goto(`${site}watch/t-82?season=1&episode=99`, { waitUntil: 'domcontentloaded' })
  await invalidEpisode.waitForSelector('[data-testid="internal-unavailable"]', { timeout: 20_000 })
  check('missing episode is rejected, not invented', (await invalidEpisode.locator('[data-testid="external-player"]').count()) === 0)

  const invalidSeason = await context.newPage()
  await mockProvider(invalidSeason)
  await invalidSeason.goto(`${site}watch/t-82?season=99&episode=1`, { waitUntil: 'domcontentloaded' })
  await invalidSeason.waitForSelector('[data-testid="internal-unavailable"]', { timeout: 20_000 })
  check('missing season is rejected, not invented', (await invalidSeason.locator('[data-testid="external-player"]').count()) === 0)

  const missingId = await context.newPage()
  await mockProvider(missingId)
  await missingId.goto(`${site}watch/t-169?season=1&episode=1`, { waitUntil: 'domcontentloaded' })
  await missingId.waitForSelector('[data-testid="internal-unavailable"]', { timeout: 20_000 })
  check('unmapped series does not get a guessed TMDB id', (await missingId.locator('[data-testid="external-player"]').count()) === 0)

  const noConfigContext = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const noConfig = await noConfigContext.newPage()
  await noConfig.route('**/data/providers/nexstream.json', (route) => route.fulfill({ status: 404, contentType: 'text/plain', body: 'not configured' }))
  await noConfig.goto(`${site}watch/m-597`, { waitUntil: 'domcontentloaded' })
  await noConfig.waitForSelector('[data-testid="internal-unavailable"]', { timeout: 20_000 })
  check('missing provider configuration shows an honest unavailable state', (await noConfig.locator('[data-testid="external-player"]').count()) === 0)

  const internal = await context.newPage()
  await internal.goto(`${site}watch/m-45745`, { waitUntil: 'domcontentloaded' })
  await internal.waitForSelector('video', { timeout: 20_000 })
  check('verified internal playback remains on the internal player', (await internal.locator('[data-testid="external-player"]').count()) === 0 && (await internal.locator('video').count()) === 1)

  const arabicContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ar' })
  const arabic = await arabicContext.newPage()
  await mockProvider(arabic)
  await arabic.goto(`${site}watch/m-597`, { waitUntil: 'domcontentloaded' })
  await arabic.waitForSelector('[data-testid="external-player"]', { timeout: 20_000 })
  check('Arabic layout is RTL', (await arabic.locator('html').getAttribute('dir')) === 'rtl')
  check('Arabic external disclosure is localised', (await arabic.locator('[data-testid="external-disclosure"]').innerText()).includes('NexStream by CodeSpecter'))

  const failed = checks.filter((entry) => !entry.passed)
  console.log(`\n${checks.length - failed.length}/${checks.length} external playback checks passed`)
  if (failed.length) process.exitCode = 1
} finally {
  if (browser) await browser.close().catch(() => {})
  if (server) server.kill('SIGTERM')
  if (previousConfig !== null) await writeFile(configPath, previousConfig)
  else await unlink(configPath).catch(() => {})
}
