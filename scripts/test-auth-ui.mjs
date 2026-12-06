/**
 * End-to-end acceptance checks for authentication and anonymous browsing.
 *
 * Modes:
 *   AUTH_TEST_MODE=unconfigured  (default) -> tests the built `dist/` with no
 *       Supabase variables. Verifies honest setup notices and that verified
 *       playback/catalogue still work.
 *   AUTH_TEST_MODE=configured    -> starts Vite dev with a dummy public Supabase
 *       URL and a locally generated *anon* JWT. Verifies the real Google button,
 *       playback gate, and that clicking it issues an OAuth authorize request
 *       with provider=google and the exact callback redirect. No real project
 *       is contacted because the request is intercepted.
 *
 * Run the unconfigured mode after `npm run build`.
 */
import { spawn } from 'node:child_process'
import path from 'node:path'
import { launchBrowser } from './lib/browser.mjs'

const mode = process.env.AUTH_TEST_MODE === 'configured' ? 'configured' : 'unconfigured'
const PORT = Number(process.env.PORT || (mode === 'configured' ? 4177 : 4176))
const root = process.cwd()
const origin = `http://127.0.0.1:${PORT}`
const site = `${origin}/`

function anonJwt() {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ role: 'anon', iss: 'supabase', ref: 'example' })}.test-signature`
}

const env = {
  ...process.env,
  ...(mode === 'configured'
    ? {
        VITE_SUPABASE_URL: 'https://example.supabase.co',
        VITE_SUPABASE_ANON_KEY: anonJwt(),
        VITE_REQUIRE_AUTH_FOR_PLAYBACK: 'true',
      }
    : {}),
}

const serverArgs =
  mode === 'configured'
    ? [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(PORT), '--host', '127.0.0.1', '--strictPort']
    : [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--host', '127.0.0.1', '--strictPort']

const server = spawn(process.execPath, serverArgs, {
  cwd: root,
  env,
  stdio: ['ignore', 'pipe', 'pipe'],
})
let serverLog = ''
server.stdout.on('data', (chunk) => (serverLog += chunk.toString()))
server.stderr.on('data', (chunk) => (serverLog += chunk.toString()))

async function waitForServer() {
  for (let attempt = 0; attempt < 120; attempt += 1) {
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

async function text(page, selector) {
  const locator = page.locator(selector).first()
  if (!(await locator.count())) return ''
  return (await locator.textContent())?.trim() ?? ''
}

let browser
try {
  await waitForServer()
  const launched = await launchBrowser()
  browser = launched.browser
  console.log(`Mode: ${mode} · ${site} · Chromium ${launched.executablePath}`)

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })
  const consoleErrors = []
  const pageErrors = []
  const page = await context.newPage()
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('pageerror', (error) => pageErrors.push(error.message))

  const oauthRequests = []

  if (mode === 'configured') {
    await page.route('https://example.supabase.co/**', async (route) => {
      oauthRequests.push(route.request().url())
      await route.abort()
    })
  }

  // -----------------------------------------------------------------------
  // Catalogue remains public in every mode.
  // -----------------------------------------------------------------------
  const home = await page.goto(site, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.locator('h1').first().waitFor({ timeout: 30000 })
  await page.waitForTimeout(1200)
  check('Homepage returns HTTP 200', home?.status() === 200, String(home?.status()))
  check('Homepage renders a heading', (await text(page, 'h1')).length > 2, await text(page, 'h1'))

  const details = await page.goto(`${site}title/m-45745`, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.locator('h1').first().waitFor({ timeout: 30000 })
  await page.waitForTimeout(800)
  check('Title details load without an account', details?.status() === 200, String(details?.status()))
  check('Title heading matches the requested title', /Sintel/i.test(await text(page, 'h1')), await text(page, 'h1'))

  const browse = await page.goto(`${site}browse?q=Sintel`, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(1200)
  check('Browse route opens while signed out', browse?.status() === 200, String(browse?.status()))

  // Search is served by segmented shards through the real search dialog.
  await page.goto(site, { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Open search' }).first().waitFor({ timeout: 20000 })
  await page.getByRole('button', { name: 'Open search' }).first().click()
  const searchInput = page.locator('#global-search')
  await searchInput.waitFor({ timeout: 15000 })
  await searchInput.fill('sintel')
  const searchDialog = page.getByRole('dialog', { name: 'Search' })
  await searchDialog.locator('a[href*="/title/"]').first().waitFor({ timeout: 25000 })
  check(
    'Search returns results while signed out',
    (await searchDialog.locator('a[href*="/title/"]').count()) > 0,
    `${await searchDialog.locator('a[href*="/title/"]').count()} result(s)`,
  )
  await page.keyboard.press('Escape')

  // -----------------------------------------------------------------------
  // Anonymous watchlist persists in the browser.
  // -----------------------------------------------------------------------
  await page.goto(`${site}title/m-45745`, { waitUntil: 'domcontentloaded' })
  const watchlistButton = page.getByRole('button', { name: /watchlist/i }).first()
  await watchlistButton.waitFor({ state: 'visible', timeout: 20000 })
  if (await watchlistButton.count()) {
    if ((await watchlistButton.getAttribute('aria-pressed')) !== 'true') {
      await watchlistButton.click()
      await page.waitForTimeout(400)
    }
    await page.reload({ waitUntil: 'domcontentloaded' })
    const reloadedButton = page.getByRole('button', { name: /watchlist/i }).first()
    await reloadedButton.waitFor({ state: 'visible', timeout: 20000 })
    const pressed = await reloadedButton.getAttribute('aria-pressed')
    check('Signed-out watchlist survives a reload', pressed === 'true', String(pressed))
    await page.goto(`${site}watchlist`, { waitUntil: 'domcontentloaded' })
    const savedCard = page.locator('a[href*="/title/m-45745"]').first()
    await savedCard.waitFor({ timeout: 20000 }).catch(() => {})
    check(
      'Signed-out watchlist page shows the saved title',
      (await page.locator('a[href*="/title/m-45745"]').count()) > 0,
    )
  } else {
    check('Signed-out watchlist button exists', false, 'no watchlist button on title page')
  }

  // -----------------------------------------------------------------------
  // Unconfigured build is honest; configured build offers a real OAuth action.
  // -----------------------------------------------------------------------
  await page.goto(`${site}login`, { waitUntil: 'domcontentloaded' })
  await page.locator('#login-title').waitFor({ timeout: 20000 })
  await page.waitForTimeout(300)
  if (mode === 'unconfigured') {
    const body = await page.content()
    check('Unconfigured login shows the setup notice', /not configured/i.test(body))
    check('Unconfigured login has no fake Google button', (await page.getByTestId('google-signin').count()) === 0)
  } else {
    const button = page.getByTestId('google-signin')
    check('Configured login shows the real Google button', (await button.count()) === 1)
    check('Configured login does not show a setup blocker', !/not configured/i.test(await page.content()))

    await button.click()
    await page.waitForTimeout(1500)
    const authorize = oauthRequests.find((url) => url.includes('/auth/v1/authorize'))
    check('Google click calls Supabase OAuth authorize', Boolean(authorize), authorize ? authorize.slice(0, 120) : 'no request')
    check('OAuth provider is google', Boolean(authorize && /provider=google/.test(authorize)))
    check(
      'OAuth redirect_to is the app callback',
      Boolean(authorize && decodeURIComponent(authorize).includes('/auth/callback')),
      authorize ? decodeURIComponent(authorize).slice(0, 200) : '',
    )
  }

  // -----------------------------------------------------------------------
  // Account and playback gating.
  // -----------------------------------------------------------------------
  await page.goto(`${site}account`, { waitUntil: 'domcontentloaded' })
  await page.getByText('Your CINEMAX account').first().waitFor({ timeout: 20000 })
  await page.waitForTimeout(300)
  const accountBody = await page.content()
  if (mode === 'unconfigured') {
    check('Unconfigured account explains accounts are unavailable', /not configured/i.test(accountBody))
  } else {
    check('Signed-out account offers Google sign-in', (await page.getByTestId('google-signin').count()) === 1)
    check('Signed-out account stays a guest surface', /Your CINEMAX account/i.test(accountBody))
  }

  await page.goto(`${site}watch/m-45745`, { waitUntil: 'domcontentloaded' })
  if (mode === 'unconfigured') {
    await page.locator('video, [data-testid="internal-unavailable"]').first().waitFor({ timeout: 25000 })
    check(
      'Verified playback remains available without auth when unconfigured',
      (await page.getByTestId('watch-auth-required').count()) === 0,
    )
    check('Verified source mounts a video element', (await page.locator('video').count()) >= 1)
  } else {
    await page.getByTestId('watch-auth-required').waitFor({ timeout: 25000 })
    check('Configured build gates playback behind sign-in', (await page.getByTestId('watch-auth-required').count()) === 1)
    check('Playback gate includes the Google button', (await page.getByTestId('google-signin').count()) === 1)
  }

  // -----------------------------------------------------------------------
  // Mobile layout has no horizontal overflow.
  // -----------------------------------------------------------------------
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US', isMobile: true })
  const mobilePage = await mobile.newPage()
  await mobilePage.goto(site, { waitUntil: 'domcontentloaded' })
  await mobilePage.waitForTimeout(1000)
  const overflow = await mobilePage.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  check('Mobile homepage has no horizontal overflow', overflow <= 1, `${overflow}px`)
  await mobilePage.goto(`${site}title/m-45745`, { waitUntil: 'domcontentloaded' })
  await mobilePage.waitForTimeout(700)
  const detailsOverflow = await mobilePage.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  check('Mobile title page has no horizontal overflow', detailsOverflow <= 1, `${detailsOverflow}px`)
  await mobile.close()

  check('No uncaught page errors', pageErrors.length === 0, pageErrors.join(' | '))
  check('No console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '))

  const failed = checks.filter((entry) => !entry.passed)
  console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`)
  await context.close()
  if (failed.length) process.exitCode = 1
} catch (error) {
  console.error(error)
  process.exitCode = 1
} finally {
  await browser?.close()
  server.kill('SIGTERM')
}
