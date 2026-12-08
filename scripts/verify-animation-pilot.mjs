#!/usr/bin/env node
/**
 * Plays each of the 20 animation-pilot titles in a real browser and records
 * decoded video dimensions, duration and an advancing playback clock.
 *
 * Local mode (default): builds are served from dist on port 4176.
 * Production mode: set PILOT_ORIGIN and PILOT_BASE_PATH.
 */
import { spawn } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { launchBrowser } from './lib/browser.mjs'

const root = process.cwd()
const reports = path.join(root, 'reports')
const screenshots = path.join(reports, 'screenshots')
await mkdir(screenshots, { recursive: true })

const configuredOrigin = process.env.PILOT_ORIGIN
const configuredBase = process.env.PILOT_BASE_PATH
const localPort = Number(process.env.PILOT_PORT || 4176)
let server
let origin = configuredOrigin
let base = configuredBase

if (!origin) {
  const html = await readFile(path.join(root, 'dist', 'index.html'), 'utf8')
  const match = html.match(/(?:src|href)="([^"]*?)assets\//)
  base = match?.[1] || '/'
  server = spawn(
    process.execPath,
    [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(localPort), '--host', '127.0.0.1', '--strictPort'],
    { cwd: root, env: { ...process.env, BASE_PATH: base }, stdio: ['ignore', 'pipe', 'pipe'] },
  )
  origin = `http://127.0.0.1:${localPort}`
  let log = ''
  server.stdout.on('data', (chunk) => (log += chunk.toString()))
  server.stderr.on('data', (chunk) => (log += chunk.toString()))
  let up = false
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(`${origin}${base}`)
      if (response.ok) { up = true; break }
    } catch { /* retry */ }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  if (!up) throw new Error(`Preview server did not start.\n${log}`)
}
const site = `${origin}${base}`
const evidence = JSON.parse(await readFile(path.join(root, 'config/media-pilot-evidence.json'), 'utf8'))
const rows = []

const browserLaunch = await launchBrowser()
const browser = browserLaunch.browser
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US' })
  const page = await context.newPage()
  page.on('console', (message) => {
    if (message.type() === 'error') console.log(`  console: ${message.text().slice(0, 180)}`)
  })
  page.on('pageerror', (error) => console.log(`  pageerror: ${error.message.slice(0, 180)}`))

  for (const [index, expected] of evidence.rows.entries()) {
    const started = Date.now()
    const row = { ...expected, status: 'FAILED', currentTime: 0, duration: null, videoWidth: 0, videoHeight: 0, readyState: 0, error: null, attempts: 0 }
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      row.attempts = attempt
      try {
        await page.goto(`${site}watch/${expected.titleId}`, { waitUntil: 'domcontentloaded', timeout: 60_000 })
        await page.locator('[data-testid="internal-player"]').waitFor({ state: 'visible', timeout: 45_000 })
        await page.waitForFunction(() => {
          const video = document.querySelector('video')
          return Boolean(video && video.readyState >= 2 && video.videoWidth > 0)
        }, null, { timeout: 90_000 }).catch(() => {})
        await page.getByRole('button', { name: 'Play' }).first().click().catch(() => {})
        await page.waitForTimeout(3500)
        const media = await page.locator('video').evaluate((video) => ({
          currentTime: video.currentTime,
          duration: Number.isFinite(video.duration) ? video.duration : null,
          videoWidth: video.videoWidth,
          videoHeight: video.videoHeight,
          readyState: video.readyState,
          networkState: video.networkState,
          error: video.error ? { code: video.error.code, message: video.error.message } : null,
          src: video.currentSrc || video.src,
          paused: video.paused,
        }))
        Object.assign(row, media)
        const durationDiff = media.duration ? Math.abs(media.duration - expected.durationSeconds) : Infinity
        row.durationDiff = Number.isFinite(durationDiff) ? Number(durationDiff.toFixed(2)) : null
        row.status = media.currentTime > 0.2 && media.videoWidth > 0 && media.videoHeight > 0 && media.readyState >= 2 && durationDiff < Math.max(5, expected.durationSeconds * 0.03)
          ? 'PASSED'
          : 'FAILED'
        if (media.error) row.error = media.error.message
        else if (row.status !== 'PASSED') row.error = `currentTime=${media.currentTime}, readyState=${media.readyState}, dimensions=${media.videoWidth}x${media.videoHeight}, duration=${media.duration}`
        if (index === 0) await page.screenshot({ path: path.join(screenshots, 'animation-pilot-first.png'), timeout: 120_000 }).catch(() => {})
      } catch (error) {
        row.error = error instanceof Error ? error.message : String(error)
      }
      if (row.status === 'PASSED') break
      if (attempt < 3) await page.waitForTimeout(1500)
    }
    row.elapsedMs = Date.now() - started
    rows.push(row)
    console.log(`${row.status === 'PASSED' ? 'PASS' : 'FAIL'} ${index + 1}/20 ${expected.titleId} ${expected.title} · ${row.currentTime?.toFixed?.(2) ?? row.currentTime}s · ${row.videoWidth}x${row.videoHeight} · duration ${row.duration ?? '—'}s · attempt ${row.attempts}${row.error ? ` — ${row.error}` : ''}`)
  }

  const passed = rows.filter((row) => row.status === 'PASSED').length
  const report = {
    version: 1,
    generatedAt: new Date().toISOString(),
    site,
    mode: configuredOrigin ? 'production' : 'local-preview',
    executablePath: browserLaunch.executablePath,
    expected: evidence.count,
    passed,
    failed: rows.length - passed,
    rows,
  }
  await writeFile(path.join(reports, 'animation-pilot-verification.json'), JSON.stringify(report, null, 2))
  const md = `# Animation pilot browser verification

Generated: ${report.generatedAt}

- Site: ${site}
- Mode: ${report.mode}
- Chromium: ${report.executablePath}
- Expected: **${report.expected}**
- Passed: **${passed}**
- Failed: **${rows.length - passed}**

Each title was loaded at \`/watch/{titleId}\`, the native player was opened,
Play was pressed, and the page reported decoded dimensions, duration and a
advancing \`currentTime\`.

| # | Title | ID | Status | Clock | Dimensions | Duration | Expected | Source |
| ---: | --- | --- | --- | ---: | --- | ---: | ---: | --- |
${rows.map((row, index) => `| ${index + 1} | ${row.title} | \`${row.titleId}\` | **${row.status}** | ${Number(row.currentTime).toFixed(2)}s | ${row.videoWidth}x${row.videoHeight} | ${row.duration ? Number(row.duration).toFixed(2) : '—'}s | ${row.durationSeconds.toFixed(2)}s | ${row.src ?? '—'} |`).join('\n')}
`
  await writeFile(path.join(reports, 'animation-pilot-verification.md'), md)
  console.log(`\n${passed}/${rows.length} passed`)
  if (passed !== rows.length) process.exitCode = 1
} finally {
  await browser.close()
  if (server) server.kill('SIGTERM')
}
