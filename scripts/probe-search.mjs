// Diagnostic: does search actually return results locally, and how long does it
// take? The full suite timed out at 25s waiting for the first result link, which
// is either a slow search index or a genuinely broken query.
import { spawn } from 'node:child_process'
import path from 'node:path'
import { launchBrowser } from './lib/browser.mjs'

const root = path.resolve(process.cwd())
const PORT = 4190
const base = '/cinemax-movies/'
const site = `http://127.0.0.1:${PORT}${base}`

// Reuse an already-running preview when one is provided, so repeated runs do
// not fight over a port or pay startup cost each time.
let server = null
const existing = process.env.SITE_URL
if (existing) {
  console.log(`reusing preview at ${existing}`)
} else {
  server = spawn(
    process.execPath,
    [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--host', '127.0.0.1', '--strictPort'],
    { cwd: root, env: { ...process.env, BASE_PATH: base }, stdio: ['ignore', 'pipe', 'pipe'] },
  )
  server.stdout.on('data', () => {})
  server.stderr.on('data', () => {})
  const deadline = Date.now() + 45000
  let ready = false
  while (Date.now() < deadline) {
    try { if ((await fetch(site)).ok) { ready = true; break } } catch { /* not up */ }
    await new Promise((r) => setTimeout(r, 500))
  }
  if (!ready) { console.log('preview failed to start'); server.kill(); process.exit(1) }
}
const target = existing ?? site

const { browser } = await launchBrowser()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
const failedRequests = []
page.on('response', (r) => { if (r.status() >= 400) failedRequests.push(`${r.status()} ${r.url()}`) })

const t0 = Date.now()
await page.goto(target, { waitUntil: 'domcontentloaded', timeout: 60000 })
try {
  await page.locator('h1').first().waitFor({ state: 'visible', timeout: 60000 })
} catch { /* reported below */ }
console.log(`homepage ready in ${Date.now() - t0}ms`)

const btn = page.getByRole('button', { name: 'Open search' })
await btn.waitFor({ state: 'visible', timeout: 60000 })
const clickStart = Date.now()
await btn.click({ timeout: 90000 }).catch(async (error) => {
  console.log('click failed, falling back:', String(error.message).split('\n')[0])
  await btn.evaluate((element) => element.click())
})
console.log(`search opened in ${Date.now() - clickStart}ms`)

const input = page.locator('#global-search')
await input.waitFor({ timeout: 60000 })
console.log('search input visible')

const fillStart = Date.now()
await input.fill('sintel', { timeout: 60000 })
console.log(`filled in ${Date.now() - fillStart}ms`)

const dialog = page.getByRole('dialog', { name: 'Search' })
let results = 0
let waited = 0
for (let i = 0; i < 60; i += 1) {
  await page.waitForTimeout(1000)
  waited += 1000
  results = await dialog.locator('a[href*="/title/"]').count()
  if (results > 0) break
}
console.log(`search results: ${results} after ${waited}ms`)
const dialogText = (await dialog.textContent().catch(() => ''))?.trim().slice(0, 200)
console.log('dialog text:', JSON.stringify(dialogText))

console.log('console errors:', errors.length)
errors.slice(0, 5).forEach((e) => console.log('  -', e.slice(0, 200)))
console.log('failed requests:', failedRequests.length)
failedRequests.slice(0, 5).forEach((e) => console.log('  -', e.slice(0, 200)))

await browser.close()
server?.kill()
process.exit(0)
