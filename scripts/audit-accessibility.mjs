/**
 * CINEMAX accessibility & interaction audit.
 *
 * Read-only against the built site. Its only outputs are
 * reports/accessibility-audit.{md,json}; it never touches public/data, src/,
 * config/, or the primary AI's in-progress files.
 *
 * Coverage:
 *   - structure: lang, main landmark, headings, alt text, names, labels, ids
 *   - keyboard: tab order, focus visibility, accessible names while tabbing
 *   - media: broken visible images, lazy-loading attributes
 *   - mobile: horizontal overflow at 390x844 on key routes
 *   - player: control names, keyboard seek, subtitle menu semantics
 *
 * It is NOT a WCAG conformance test. Colour contrast, motion preferences and
 * real screen-reader behaviour still need a human pass.
 *
 * Usage:
 *   node scripts/audit-accessibility.mjs            # report only
 *   node scripts/audit-accessibility.mjs --strict   # exit 1 on any issue
 *   A11Y_DIST=dist-a11y node scripts/audit-accessibility.mjs
 */
import { spawn } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { launchBrowser } from './lib/browser.mjs'

const STRICT = process.argv.includes('--strict') || process.env.A11Y_STRICT === '1'
const PORT = Number(process.env.A11Y_PORT || 4180)
const root = process.cwd()
const distName = process.env.A11Y_DIST || 'dist'
const dist = path.join(root, distName)
const reports = path.join(root, 'reports')

const indexHtml = await readFile(path.join(dist, 'index.html'), 'utf8')
const baseMatch = indexHtml.match(/(?:src|href)="([^"]*?)assets\//)
const base = baseMatch?.[1] || '/'

const streaming = JSON.parse(await readFile(path.join(dist, 'data', 'streaming', 'catalog.json'), 'utf8'))
const playableId = Object.keys(streaming.titles ?? {})[0] ?? ''

const titlesPack = JSON.parse(await readFile(path.join(dist, 'data', 'titles', 'pack-000.json'), 'utf8'))
const peoplePack = JSON.parse(await readFile(path.join(dist, 'data', 'people', 'pack-000.json'), 'utf8'))
const firstTitle = titlesPack.find((entry) => entry?.type === 'movie' || entry?.type === 'series')?.id
const firstPerson = peoplePack.find((entry) => entry?.id)?.id

const routes = [
  ['home', '/'],
  ['browse', '/browse'],
  ['movies', '/movies'],
  ['anime', '/anime'],
  ['people', '/people'],
  ['about', '/about'],
  ...(firstTitle ? [['title', `/title/${firstTitle}`]] : []),
  ...(firstPerson ? [['person', `/person/${firstPerson}`]] : []),
  ...(playableId ? [['watch', `/watch/${playableId}`]] : []),
  ['not-found', '/this-route-does-not-exist'],
]

const mobileRoutes = [
  ['home', '/'],
  ['browse', '/browse'],
  ...(firstTitle ? [['title', `/title/${firstTitle}`]] : []),
  ...(playableId ? [['watch', `/watch/${playableId}`]] : []),
]

await mkdir(reports, { recursive: true })

const server = spawn(
  process.execPath,
  [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--host', '127.0.0.1', '--strictPort', '--outDir', distName],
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

/** In-page structural audit. Must be self-contained: it is serialised. */
function auditPage() {
  const doc = document
  const issues = []

  const isVisible = (element) => {
    if (element.closest('[hidden],[aria-hidden="true"]')) return false
    const style = doc.defaultView.getComputedStyle(element)
    if (style.display === 'none' || style.visibility === 'hidden') return false
    const rect = element.getBoundingClientRect()
    return rect.width > 0 || rect.height > 0
  }

  const accessibleName = (element) => {
    const aria = element.getAttribute('aria-label')
    if (aria && aria.trim()) return aria.trim()
    const labelledBy = element.getAttribute('aria-labelledby')
    if (labelledBy) {
      const text = labelledBy
        .split(/\s+/)
        .map((id) => doc.getElementById(id)?.textContent ?? '')
        .join(' ')
        .trim()
      if (text) return text
    }
    const labels = element.labels ? [...element.labels] : []
    if (labels.length) {
      const text = labels.map((label) => label.textContent ?? '').join(' ').trim()
      if (text) return text
    }
    const title = element.getAttribute('title')
    if (title && title.trim()) return title.trim()
    const text = (element.innerText || element.textContent || '').trim()
    if (text) return text
    const image = element.querySelector('img[alt]')
    if (image?.alt?.trim()) return image.alt.trim()
    return ''
  }

  const lang = doc.documentElement.getAttribute('lang')
  if (!lang || !lang.trim()) issues.push({ rule: 'html-lang', detail: 'html element has no lang attribute' })

  const mains = [...doc.querySelectorAll('main,[role="main"]')]
  if (mains.length === 0) issues.push({ rule: 'main-landmark', detail: 'no main landmark found' })
  if (mains.length > 1) issues.push({ rule: 'main-landmark', detail: `${mains.length} main landmarks found` })

  const h1s = [...doc.querySelectorAll('h1')].filter(isVisible)
  if (h1s.length === 0) issues.push({ rule: 'page-h1', detail: 'no visible h1 heading' })
  if (h1s.length > 1) issues.push({ rule: 'page-h1', detail: `${h1s.length} visible h1 headings` })

  const headings = [...doc.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(isVisible)
  let previousLevel = 0
  for (const heading of headings) {
    const level = Number(heading.tagName.slice(1))
    if (previousLevel && level > previousLevel + 1) {
      issues.push({
        rule: 'heading-order',
        detail: `h${previousLevel} followed by h${level} ("${(heading.textContent || '').trim().slice(0, 60)}")`,
      })
    }
    previousLevel = level
  }

  const images = [...doc.querySelectorAll('img')].filter(isVisible)
  const missingAlt = images.filter((image) => !image.hasAttribute('alt'))
  if (missingAlt.length) {
    issues.push({ rule: 'image-alt', detail: `${missingAlt.length}/${images.length} visible images missing alt attribute: ${missingAlt.slice(0, 3).map((image) => image.getAttribute('src')?.slice(0, 80)).join(', ')}` })
  }
  const broken = images.filter((image) => image.complete && image.naturalWidth === 0)
  if (broken.length) {
    issues.push({ rule: 'image-load', detail: `${broken.length}/${images.length} visible images failed to load: ${broken.slice(0, 3).map((image) => image.getAttribute('src')?.slice(0, 80)).join(', ')}` })
  }
  const eagerBelowFold = images.filter((image) => image.loading !== 'lazy' && image.getBoundingClientRect().top > window.innerHeight)
  if (eagerBelowFold.length) {
    issues.push({ rule: 'image-lazy', detail: `${eagerBelowFold.length} below-the-fold images are not lazy-loaded` })
  }

  const nameTargets = [...doc.querySelectorAll('button,a[href],input:not([type="hidden"]),select,textarea,[role="button"],[role="link"],[role="tab"],[role="menuitem"]')].filter(isVisible)
  const unnamed = nameTargets.filter((element) => !accessibleName(element))
  if (unnamed.length) {
    issues.push({
      rule: 'control-name',
      detail: `${unnamed.length}/${nameTargets.length} visible controls have no accessible name: ${unnamed.slice(0, 3).map((element) => element.outerHTML.slice(0, 100)).join(' | ')}`,
    })
  }

  const fields = [...doc.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]),select,textarea')].filter(isVisible)
  const unlabeled = fields.filter((field) => {
    if (field.getAttribute('aria-label')?.trim() || field.getAttribute('aria-labelledby')) return false
    if (field.id && doc.querySelector(`label[for="${CSS.escape(field.id)}"]`)) return false
    if (field.closest('label')) return false
    return true
  })
  if (unlabeled.length) {
    issues.push({ rule: 'form-label', detail: `${unlabeled.length}/${fields.length} visible form fields have no associated label` })
  }

  const ids = [...doc.querySelectorAll('[id]')].map((element) => element.id)
  const duplicates = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))]
  if (duplicates.length) {
    issues.push({ rule: 'duplicate-id', detail: `duplicate ids: ${duplicates.slice(0, 5).join(', ')}` })
  }

  const skip = [...doc.querySelectorAll('a[href^="#"]')].find((anchor) => /skip/i.test(anchor.textContent || ''))
  if (!skip) {
    issues.push({ rule: 'skip-link', detail: 'no skip-to-content link found' })
  } else {
    const targetId = skip.getAttribute('href').slice(1)
    if (targetId && !doc.getElementById(targetId)) {
      issues.push({ rule: 'skip-link', detail: `skip link points to missing #${targetId}` })
    }
  }

  return issues
}

const results = []
const consoleErrors = []

let browser
try {
  await waitForServer()
  const launched = await launchBrowser()
  browser = launched.browser

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })
  const page = await context.newPage()
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(`${page.url()} :: ${message.text()}`)
  })
  page.on('pageerror', (error) => consoleErrors.push(`${page.url()} :: ${error.message}`))

  for (const [name, route] of routes) {
    const url = `${site.replace(/\/$/, '')}${route === '/' ? '/' : route}`
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.waitForTimeout(2200)
    const issues = await page.evaluate(auditPage)
    results.push({ route: name, kind: 'structure', url, issues })
    console.log(`${issues.length ? 'WARN' : 'PASS'}  structure/${name} (${issues.length} issue(s))`)
  }

  // ── Keyboard: tab order, names, and visible focus indicator ─────────────
  await page.goto(site, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(1500)
  const keyboardIssues = []
  const focused = []
  for (let step = 0; step < 12; step += 1) {
    await page.keyboard.press('Tab')
    const state = await page.evaluate(() => {
      const element = document.activeElement
      if (!element || element === document.body) return null
      const style = getComputedStyle(element)
      const visibleIndicator =
        (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0) ||
        style.boxShadow !== 'none' ||
        element.matches(':focus-visible')
      const name = (
        element.getAttribute('aria-label') ||
        element.getAttribute('title') ||
        (element.innerText || element.textContent || '').trim() ||
        element.querySelector('img[alt]')?.getAttribute('alt') ||
        ''
      ).slice(0, 60)
      return { tag: element.tagName.toLowerCase(), name, visibleIndicator }
    })
    if (state) focused.push(state)
  }
  const uniqueFocused = new Set(focused.map((entry) => `${entry.tag}:${entry.name}`))
  if (uniqueFocused.size < 5) keyboardIssues.push({ rule: 'keyboard-order', detail: `only ${uniqueFocused.size} distinct element(s) reachable in 12 Tab presses` })
  const unnamedFocus = focused.filter((entry) => !entry.name)
  if (unnamedFocus.length) keyboardIssues.push({ rule: 'keyboard-name', detail: `${unnamedFocus.length} focused element(s) have no accessible name: ${unnamedFocus.slice(0, 3).map((entry) => entry.tag).join(', ')}` })
  const noIndicator = focused.filter((entry) => entry.visibleIndicator === false)
  if (noIndicator.length) keyboardIssues.push({ rule: 'focus-visible', detail: `${noIndicator.length}/${focused.length} focused element(s) show no visible focus indicator` })
  results.push({ route: 'keyboard', kind: 'keyboard', url: site, issues: keyboardIssues })
  console.log(`${keyboardIssues.length ? 'WARN' : 'PASS'}  keyboard (${keyboardIssues.length} issue(s))`)

  // ── Search dialog: semantics + focus containment ─────────────────────────
  const dialogIssues = []
  const searchButton = page.getByRole('button', { name: 'Open search' })
  if (await searchButton.count()) {
    // Dispatch the click directly: the header has a looping animation, so
    // Playwright's actionability "stability" wait never settles.
    await searchButton.first().evaluate((element) => element.click())
    await page.waitForTimeout(900)
    const dialog = page.getByRole('dialog', { name: 'Search' })
    const dialogCount = await dialog.count()
    const modal = dialogCount ? await dialog.first().getAttribute('aria-modal') : null
    const focusInside = dialogCount ? await dialog.first().evaluate((element) => element.contains(document.activeElement)) : false
    if (!dialogCount) dialogIssues.push({ rule: 'dialog-role', detail: 'search overlay is not exposed as a named dialog' })
    else {
      if (modal !== 'true') dialogIssues.push({ rule: 'dialog-modal', detail: `dialog aria-modal is "${modal ?? 'absent'}"` })
      if (!focusInside) dialogIssues.push({ rule: 'dialog-focus', detail: 'focus did not move into the opened dialog' })
    }
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    const closed = (await page.getByRole('dialog', { name: 'Search' }).count()) === 0
    if (!closed) dialogIssues.push({ rule: 'dialog-escape', detail: 'Escape did not close the search dialog' })
  }
  results.push({ route: 'search-dialog', kind: 'dialog', url: page.url(), issues: dialogIssues })
  console.log(`${dialogIssues.length ? 'WARN' : 'PASS'}  search-dialog (${dialogIssues.length} issue(s))`)

  // ── Player controls on the verified watch route ──────────────────────────
  if (playableId) {
    const playerIssues = []
    await page.goto(`${origin}${base}watch/${playableId}`, { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.getByTestId('internal-player').waitFor({ timeout: 30000 })
    await page.waitForTimeout(1200)
    const player = page.getByTestId('internal-player')
    const tabIndex = await player.getAttribute('tabindex')
    const playerName = await player.getAttribute('aria-label')
    if (tabIndex !== '0') playerIssues.push({ rule: 'player-focusable', detail: `player tabindex is "${tabIndex ?? 'absent'}", expected 0` })
    if (!playerName) playerIssues.push({ rule: 'player-name', detail: 'player container has no aria-label' })
    const videoSrc = await page.locator('video').getAttribute('src')
    if (!/^https:\/\//.test(videoSrc ?? '')) playerIssues.push({ rule: 'player-source', detail: `video src is not HTTPS: ${videoSrc ?? 'missing'}` })
    for (const label of ['Play', 'Mute', 'Volume', 'Player settings', 'Video source', 'Fullscreen']) {
      const count = await page.getByRole('button', { name: label, exact: false }).count() + (label === 'Volume' ? await page.getByRole('slider', { name: label }).count() : 0)
      if (count === 0 && !(label === 'Play' && (await page.getByRole('button', { name: 'Pause' }).count()))) {
        playerIssues.push({ rule: 'player-control', detail: `missing control: ${label}` })
      }
    }
    // Keyboard seek while paused.
    const before = await page.locator('video').evaluate((video) => video.currentTime)
    await player.focus()
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(400)
    const after = await page.locator('video').evaluate((video) => video.currentTime)
    if (!(after > before)) playerIssues.push({ rule: 'player-keyboard', detail: `ArrowRight did not seek (${before.toFixed(2)} → ${after.toFixed(2)})` })
    // Subtitle menu semantics, when the verified source publishes tracks.
    if (await page.getByRole('button', { name: 'Subtitles' }).count()) {
      await page.getByRole('button', { name: 'Subtitles' }).evaluate((element) => element.click())
      await page.waitForTimeout(300)
      const menu = page.getByRole('menu', { name: 'Subtitle languages' })
      if (!(await menu.count())) playerIssues.push({ rule: 'subtitle-menu', detail: 'subtitle menu is not exposed as a named menu' })
      else {
        const checked = await menu.getByRole('menuitemradio').count()
        if (!checked) playerIssues.push({ rule: 'subtitle-menu', detail: 'subtitle menu has no menuitemradio options' })
      }
      await page.keyboard.press('Escape')
    }
    results.push({ route: 'player', kind: 'player', url: page.url(), issues: playerIssues })
    console.log(`${playerIssues.length ? 'WARN' : 'PASS'}  player (${playerIssues.length} issue(s))`)
  }

  // ── Mobile layout at 390x844 ────────────────────────────────────────────
  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US', isMobile: true, hasTouch: true })
  const mobilePage = await mobileContext.newPage()
  for (const [name, route] of mobileRoutes) {
    const issues = []
    await mobilePage.goto(`${site.replace(/\/$/, '')}${route === '/' ? '/' : route}`, { waitUntil: 'domcontentloaded', timeout: 60000 })
    await mobilePage.waitForTimeout(2000)
    const metrics = await mobilePage.evaluate(() => ({
      overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      bodyOverflow: Math.max(0, document.body.scrollWidth - window.innerWidth),
    }))
    if (metrics.overflow > 1 || metrics.bodyOverflow > 1) {
      issues.push({ rule: 'mobile-overflow', detail: `${Math.max(metrics.overflow, metrics.bodyOverflow)}px horizontal overflow` })
    }
    const structural = await mobilePage.evaluate(auditPage)
    issues.push(...structural)
    results.push({ route: `mobile/${name}`, kind: 'mobile', url: mobilePage.url(), issues })
    console.log(`${issues.length ? 'WARN' : 'PASS'}  mobile/${name} (${issues.length} issue(s))`)
  }
  await mobileContext.close()
} finally {
  if (browser) await browser.close()
  server.kill('SIGTERM')
}

const totalIssues = results.reduce((total, result) => total + result.issues.length, 0)
const failing = results.filter((result) => result.issues.length > 0)

const lines = []
lines.push('# CINEMAX accessibility & interaction audit')
lines.push('')
lines.push(`Generated: ${new Date().toISOString()}`)
lines.push('')
lines.push(`Target: \`${site}\` (base path \`${base}\`)`)
lines.push('')
lines.push('Mechanical audit of the built site. It covers landmarks, headings, image')
lines.push('alternatives and loading, accessible names, form labels, duplicate ids, skip')
lines.push('links, keyboard tab order, focus visibility, dialog semantics, player controls,')
lines.push('keyboard seek, and mobile horizontal overflow at 390×844. It is **not** a WCAG')
lines.push('conformance test — colour contrast, motion preferences, and real screen-reader')
lines.push('behaviour still require human review.')
lines.push('')
lines.push(`Result: **${totalIssues === 0 ? 'no mechanical issues found' : `${totalIssues} issue(s) across ${failing.length} check group(s)`}**`)
lines.push('')
lines.push('| Check | Kind | Issues |')
lines.push('| --- | --- | ---: |')
for (const result of results) lines.push(`| ${result.route} | ${result.kind} | ${result.issues.length} |`)
lines.push('')

for (const result of failing) {
  lines.push(`## ${result.route}`)
  lines.push('')
  lines.push(`URL: ${result.url}`)
  lines.push('')
  for (const issue of result.issues) lines.push(`- **${issue.rule}** — ${issue.detail}`)
  lines.push('')
}

lines.push('## Console errors observed')
lines.push('')
if (consoleErrors.length) {
  for (const error of consoleErrors.slice(0, 20)) lines.push(`- ${error}`)
} else {
  lines.push('None.')
}
lines.push('')
lines.push('## Method')
lines.push('')
lines.push('- Routes load in real Chromium via Playwright against `vite preview`.')
lines.push('- Only visible elements are checked, so off-screen menus are not false positives.')
lines.push('- `alt=""` counts as an intentional decorative image.')
lines.push('- Accessible names resolve in order: `aria-label`, `aria-labelledby`, native')
lines.push('  `<label>` association, `title`, text content, then inner image alt.')
lines.push('- Focus visibility accepts a real outline, a box-shadow, or `:focus-visible`.')
lines.push('- Mobile pass uses a 390×844 touch viewport and flags >1px horizontal overflow.')

await writeFile(path.join(reports, 'accessibility-audit.md'), `${lines.join('\n')}\n`)
await writeFile(
  path.join(reports, 'accessibility-audit.json'),
  `${JSON.stringify({ generatedAt: new Date().toISOString(), target: site, totalIssues, strict: STRICT, results, consoleErrors }, null, 2)}\n`,
)

console.log(`accessibility: ${totalIssues} issue(s) across ${results.length} check group(s) → reports/accessibility-audit.md`)
if (STRICT && totalIssues > 0) {
  console.error('strict mode: failing because issues were found')
  process.exitCode = 1
}
