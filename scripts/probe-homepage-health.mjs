// Diagnostic: is the homepage main thread actually blocked, or is Playwright's
// actionability check the only thing struggling?
//
// A locator.evaluate() timeout means the page could not run JavaScript for the
// duration of the timeout. That is either a real product hang (infinite render
// loop, blocking work on startup) or a busy-but-progressing page. This measures
// requestAnimationFrame cadence and long tasks directly so the two are told
// apart rather than guessed at.
import { spawn } from 'node:child_process'
import path from 'node:path'
import { launchBrowser } from './lib/browser.mjs'

const root = path.resolve(process.cwd())
const PORT = 4188
const base = '/cinemax-movies/'

const server = spawn(
  process.execPath,
  [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--host', '127.0.0.1', '--strictPort'],
  { cwd: root, env: { ...process.env, BASE_PATH: base }, stdio: ['ignore', 'pipe', 'pipe'] },
)
let serverLog = ''
server.stdout.on('data', (chunk) => { serverLog += chunk })
server.stderr.on('data', (chunk) => { serverLog += chunk })

const site = `http://127.0.0.1:${PORT}${base}`
const deadline = Date.now() + 30000
let ready = false
while (Date.now() < deadline) {
  try {
    const response = await fetch(site)
    if (response.ok) { ready = true; break }
  } catch { /* not up yet */ }
  await new Promise((resolve) => setTimeout(resolve, 400))
}
if (!ready) {
  console.log('PREVIEW FAILED TO START')
  console.log(serverLog.slice(-800))
  server.kill()
  process.exit(1)
}
console.log(`preview ready at ${site}`)

const { browser } = await launchBrowser()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const consoleErrors = []
const pageErrors = []
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()) })
page.on('pageerror', (e) => pageErrors.push(e.message))

const t0 = Date.now()
await page.goto(site, { waitUntil: 'domcontentloaded', timeout: 60000 })
console.log(`domcontentloaded after ${Date.now() - t0}ms`)

const h1Wait = Date.now()
let h1Visible = false
try {
  await page.locator('h1').first().waitFor({ state: 'visible', timeout: 30000 })
  h1Visible = true
} catch { /* reported below */ }
console.log(`h1 visible: ${h1Visible} after ${Date.now() - h1Wait}ms`)

// Measure rAF cadence and long tasks once the page has settled.
const timing = await page.evaluate(async () => {
  const frames = []
  let last = performance.now()
  const start = last
  await new Promise((resolve) => {
    let count = 0
    const tick = (now) => {
      frames.push(now - last)
      last = now
      count += 1
      if (count >= 60 || now - start > 6000) resolve()
      else requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  const gaps = frames.slice(1)
  const longTasks = typeof performance.getEntriesByType === 'function'
    ? performance.getEntriesByType('longtask').length
    : -1
  return {
    frames: frames.length,
    totalMs: Math.round(performance.now() - start),
    maxGapMs: gaps.length ? Math.round(Math.max(...gaps)) : 0,
    avgGapMs: gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : 0,
    longTasks,
  }
})
console.log('rAF timing:', JSON.stringify(timing))

// Now attempt exactly what the test does.
const account = page.getByRole('button', { name: 'Account' })
let evalOk = false
let evalMs = 0
try {
  const started = Date.now()
  await account.evaluate((element) => element.click(), { timeout: 10000 })
  evalMs = Date.now() - started
  evalOk = true
} catch (error) {
  evalMs = 30000
  console.log('evaluate FAILED:', String(error.message).split('\n')[0])
}
console.log(`account click evaluate ok=${evalOk} in ${evalMs}ms`)

console.log('console errors:', consoleErrors.length)
consoleErrors.slice(0, 5).forEach((e) => console.log('  -', e.slice(0, 180)))
console.log('page errors:', pageErrors.length)
pageErrors.slice(0, 5).forEach((e) => console.log('  -', e.slice(0, 180)))

await browser.close()
server.kill()
process.exit(0)
