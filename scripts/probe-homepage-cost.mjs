// Diagnostic: what is starving the homepage main thread — image decode work or
// JavaScript/render? Blocking image responses and re-measuring separates them:
// if the hero appears quickly with images blocked, the fix is lazy-loading and
// decode pressure; if it stays slow, the cost is in JS or layout.
import { spawn } from 'node:child_process'
import path from 'node:path'
import { launchBrowser } from './lib/browser.mjs'

const root = path.resolve(process.cwd())
const PORT = 4189
const base = '/cinemax-movies/'

const server = spawn(
  process.execPath,
  [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--host', '127.0.0.1', '--strictPort'],
  { cwd: root, env: { ...process.env, BASE_PATH: base }, stdio: ['ignore', 'pipe', 'pipe'] },
)
const site = `http://127.0.0.1:${PORT}${base}`
const deadline = Date.now() + 30000
let ready = false
while (Date.now() < deadline) {
  try { if ((await fetch(site)).ok) { ready = true; break } } catch { /* not up */ }
  await new Promise((r) => setTimeout(r, 400))
}
if (!ready) { console.log('preview failed to start'); server.kill(); process.exit(1) }

const { browser } = await launchBrowser()

async function measure(label, blockImages) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  if (blockImages) {
    await context.route('**/*', (route) => {
      const type = route.request().resourceType()
      if (type === 'image') return route.abort()
      return route.continue()
    })
  }
  const page = await context.newPage()
  const started = Date.now()
  await page.goto(site, { waitUntil: 'domcontentloaded', timeout: 60000 })
  const domMs = Date.now() - started
  let h1Ms = -1
  try {
    await page.locator('h1').first().waitFor({ state: 'visible', timeout: 60000 })
    h1Ms = Date.now() - started
  } catch { /* -1 */ }
  const sections = await page.locator('main h2, section h2').count()
  const cards = await page.locator('a[href*="/title/"]').count()
  const images = await page.locator('img').count()
  const eager = await page.locator('img:not([loading="lazy"])').count()
  console.log(`${label}: dom=${domMs}ms h1=${h1Ms}ms sections=${sections} cards=${cards} imgs=${images} eager=${eager}`)
  await context.close()
}

await measure('with images   ', false)
await measure('images blocked', true)

await browser.close()
server.kill()
process.exit(0)
