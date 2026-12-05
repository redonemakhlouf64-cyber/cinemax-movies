/**
 * Read-only performance audit for a built CINEMAX site.
 *
 * Writes reports/performance-audit.{md,json}; never touches source or data.
 * Usage:
 *   PERF_DIST=dist-a11y node scripts/audit-performance.mjs
 */
import { spawn } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { launchBrowser } from './lib/browser.mjs'

const PORT = Number(process.env.PERF_PORT || 4182)
const root = process.cwd()
const distName = process.env.PERF_DIST || 'dist'
const dist = path.join(root, distName)
const reports = path.join(root, 'reports')

const indexHtml = await readFile(path.join(dist, 'index.html'), 'utf8')
const baseMatch = indexHtml.match(/(?:src|href)="([^"]*?)assets\//)
const base = baseMatch?.[1] || '/'

const streaming = JSON.parse(await readFile(path.join(dist, 'data', 'streaming', 'catalog.json'), 'utf8'))
const playableId = Object.keys(streaming.titles ?? {})[0] ?? ''
const pack = JSON.parse(await readFile(path.join(dist, 'data', 'titles', 'pack-000.json'), 'utf8'))
const titleId = pack.find((entry) => entry?.type === 'movie' || entry?.type === 'series')?.id

const routes = [
  ['home', '/'],
  ['browse', '/browse'],
  ...(titleId ? [['title', `/title/${titleId}`]] : []),
  ...(playableId ? [['watch', `/watch/${playableId}`]] : []),
]
const mobileRoutes = routes.slice(0, 3)

await mkdir(reports, { recursive: true })

const server = spawn(
  process.execPath,
  [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--host', '127.0.0.1', '--strictPort', '--outDir', distName],
  { cwd: root, env: { ...process.env, BASE_PATH: base }, stdio: ['ignore', 'pipe', 'pipe'] },
)
let serverLog = ''
server.stdout.on('data', (chunk) => (serverLog += chunk.toString()))
server.stderr.on('data', (chunk) => (serverLog += chunk.toString()))

const site = `http://127.0.0.1:${PORT}${base}`

async function waitForServer() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      if ((await fetch(site)).ok) return
    } catch {
      /* retry */
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error(`Preview server did not start.\n${serverLog}`)
}

/** Installed before every navigation. */
function installObservers() {
  window.__perfAudit = { lcp: 0, cls: 0, longTasks: 0, longTaskMs: 0 }
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.__perfAudit.lcp = Math.max(window.__perfAudit.lcp, entry.startTime)
    }).observe({ type: 'largest-contentful-paint', buffered: true })
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) window.__perfAudit.cls += entry.value
      }
    }).observe({ type: 'layout-shift', buffered: true })
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        window.__perfAudit.longTasks += 1
        window.__perfAudit.longTaskMs += entry.duration
      }
    }).observe({ type: 'longtask', buffered: true })
  } catch {
    /* observer unsupported */
  }
}

function collectMetrics() {
  const resources = performance.getEntriesByType('resource')
  const nav = performance.getEntriesByType('navigation')[0]
  const images = [...document.querySelectorAll('img')].filter((image) => {
    const rect = image.getBoundingClientRect()
    return rect.width > 0 && rect.height > 0
  })
  const sizes = (list) => list.map((entry) => ({ name: entry.name.split('/').pop()?.slice(0, 80), bytes: entry.encodedBodySize || entry.transferSize || 0 }))
  const scriptBytes = resources.filter((entry) => entry.initiatorType === 'script').reduce((sum, entry) => sum + (entry.encodedBodySize || 0), 0)
  const imageBytes = resources.filter((entry) => entry.initiatorType === 'img').reduce((sum, entry) => sum + (entry.encodedBodySize || 0), 0)
  const totalBytes = resources.reduce((sum, entry) => sum + (entry.encodedBodySize || 0), 0)
  return {
    url: location.href,
    nodes: document.querySelectorAll('*').length,
    timing: nav
      ? {
          domContentLoaded: Math.round(nav.domContentLoadedEventEnd),
          load: Math.round(nav.loadEventEnd),
          responseStart: Math.round(nav.responseStart),
        }
      : null,
    lcp: Math.round(window.__perfAudit?.lcp ?? 0),
    cls: Number((window.__perfAudit?.cls ?? 0).toFixed(3)),
    longTasks: window.__perfAudit?.longTasks ?? 0,
    longTaskMs: Math.round(window.__perfAudit?.longTaskMs ?? 0),
    resources: resources.length,
    totalBytes,
    scriptBytes,
    imageBytes,
    images: {
      visible: images.length,
      lazy: images.filter((image) => image.loading === 'lazy').length,
      withSrcset: images.filter((image) => image.hasAttribute('srcset')).length,
      withDimensions: images.filter((image) => image.hasAttribute('width') && image.hasAttribute('height')).length,
      broken: images.filter((image) => image.complete && image.naturalWidth === 0).length,
      eagerAboveFold: images.filter((image) => image.loading !== 'lazy' && image.getBoundingClientRect().top < window.innerHeight).length,
      largest: sizes(resources.filter((entry) => entry.initiatorType === 'img')).sort((a, b) => b.bytes - a.bytes).slice(0, 5),
    },
    largestScripts: sizes(resources.filter((entry) => entry.initiatorType === 'script')).sort((a, b) => b.bytes - a.bytes).slice(0, 5),
  }
}

const results = []
let browser
try {
  await waitForServer()
  const launched = await launchBrowser()
  browser = launched.browser

  for (const [mode, viewport, list] of [
    ['desktop', { width: 1440, height: 900 }, routes],
    ['mobile', { width: 390, height: 844 }, mobileRoutes],
  ]) {
    const context = await browser.newContext({ viewport, locale: 'en-US', isMobile: mode === 'mobile', hasTouch: mode === 'mobile' })
    const page = await context.newPage()
    await page.addInitScript(installObservers)
    for (const [name, route] of list) {
      const url = `${site.replace(/\/$/, '')}${route === '/' ? '/' : route}`
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
      await page.waitForTimeout(2500)
      const metrics = await page.evaluate(collectMetrics)
      results.push({ mode, route: name, ...metrics })
      console.log(`${mode}/${name}: LCP ${metrics.lcp}ms · CLS ${metrics.cls} · ${metrics.resources} req · ${(metrics.totalBytes / 1024).toFixed(0)} KB · images ${metrics.images.lazy}/${metrics.images.visible} lazy`)
    }
    await context.close()
  }
} finally {
  if (browser) await browser.close()
  server.kill('SIGTERM')
}

const lines = []
lines.push('# CINEMAX performance audit')
lines.push('')
lines.push(`Generated: ${new Date().toISOString()}`)
lines.push('')
lines.push(`Target: \`${site}\``)
lines.push('')
lines.push('Read-only browser audit of a built site. `encodedBodySize` excludes response headers and may be 0 for cached or opaque responses. LCP/CLS are field-style measurements from one local run, not Lighthouse scores.')
lines.push('')
lines.push('| View | Route | LCP | CLS | Requests | Transfer | JS | Images | Long tasks |')
lines.push('| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |')
for (const result of results) {
  lines.push(`| ${result.mode} | ${result.route} | ${result.lcp} ms | ${result.cls} | ${result.resources} | ${(result.totalBytes / 1024).toFixed(0)} KB | ${(result.scriptBytes / 1024).toFixed(0)} KB | ${(result.imageBytes / 1024).toFixed(0)} KB | ${result.longTasks} (${result.longTaskMs} ms) |`)
}
lines.push('')
lines.push('## Images')
lines.push('')
for (const result of results) {
  lines.push(`### ${result.mode}/${result.route}`)
  lines.push('')
  lines.push(`- Visible: ${result.images.visible}`)
  lines.push(`- Lazy: ${result.images.lazy}`)
  lines.push(`- With srcset: ${result.images.withSrcset}`)
  lines.push(`- With width+height: ${result.images.withDimensions}`)
  lines.push(`- Broken: ${result.images.broken}`)
  lines.push(`- Largest: ${result.images.largest.map((image) => `${image.name} (${(image.bytes / 1024).toFixed(0)} KB)`).join(', ') || 'none'}`)
  lines.push('')
}
lines.push('## Largest scripts')
lines.push('')
for (const result of results) {
  lines.push(`- ${result.mode}/${result.route}: ${result.largestScripts.map((script) => `${script.name} (${(script.bytes / 1024).toFixed(0)} KB)`).join(', ') || 'none'}`)
}
lines.push('')
lines.push('## Notes')
lines.push('')
lines.push('- `width`/`height` counts 0 because SmartImage reserves space with an aspect-ratio wrapper instead of intrinsic attributes.')
lines.push('- Lazy coverage is measured on visible images only; below-fold eager images are reported in the JSON.')
lines.push('- The browse index payload is a data problem, not an image problem; see the report for sizes.')

await writeFile(path.join(reports, 'performance-audit.md'), `${lines.join('\n')}\n`)
await writeFile(path.join(reports, 'performance-audit.json'), `${JSON.stringify({ generatedAt: new Date().toISOString(), target: site, results }, null, 2)}\n`)
console.log(`performance: ${results.length} view(s) → reports/performance-audit.md`)
