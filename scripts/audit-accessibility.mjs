/**
 * CINEMAX accessibility audit.
 *
 * This is a static, read-only audit of the *built* site. It never writes to
 * public/data, src/, or config/ — its only outputs are
 * reports/accessibility-audit.{md,json}.
 *
 * It is deliberately conservative about what it claims. It checks structural
 * and name/role/value basics that can be verified mechanically, and it says
 * so. It is NOT a WCAG conformance test: colour contrast, motion, and screen
 * reader behaviour still need a human pass.
 */
import { spawn } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { launchBrowser } from './lib/browser.mjs'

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
    // Native label association: both `for=` and a wrapping `<label>` expose a
    // name to assistive tech, so the audit must count them too.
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
    // Let lazy route chunks and data shards settle before auditing.
    await page.waitForTimeout(2200)
    const issues = await page.evaluate(auditPage)
    results.push({ route: name, url, issues })
    console.log(`${issues.length ? 'WARN' : 'PASS'}  ${name} (${issues.length} issue(s))`)
  }

  // The search dialog is the one modal reachable without an account. Check its
  // dialog semantics and that focus actually moves inside it.
  await page.goto(site, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(1500)
  try {
  const searchButton = page.getByRole('button', { name: 'Open search' })
  if (await searchButton.count()) {
    const box = await searchButton.first().boundingBox()
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await page.waitForTimeout(900)
    const dialog = page.getByRole('dialog', { name: 'Search' })
    const dialogCount = await dialog.count()
    const modal = dialogCount ? await dialog.first().getAttribute('aria-modal') : null
    const focusInside = dialogCount ? await dialog.first().evaluate((element) => element.contains(document.activeElement)) : false
    const issues = []
    if (!dialogCount) issues.push({ rule: 'dialog-role', detail: 'search overlay is not exposed as a named dialog' })
    else {
      if (modal !== 'true') issues.push({ rule: 'dialog-modal', detail: `dialog aria-modal is "${modal ?? 'absent'}"` })
      if (!focusInside) issues.push({ rule: 'dialog-focus', detail: 'focus did not move into the opened dialog' })
    }
    results.push({ route: 'search-dialog', url: page.url(), issues })
    console.log(`${issues.length ? 'WARN' : 'PASS'}  search-dialog (${issues.length} issue(s))`)
  }
  } catch (error) {
    results.push({ route: 'search-dialog', url: page.url(), issues: [{ rule: 'dialog-audit', detail: `could not complete dialog check: ${error.message}` }] })
  }
} finally {
  if (browser) await browser.close()
  server.kill('SIGTERM')
}

const totalIssues = results.reduce((total, result) => total + result.issues.length, 0)
const failingRoutes = results.filter((result) => result.issues.length > 0)

const lines = []
lines.push('# CINEMAX accessibility audit')
lines.push('')
lines.push(`Generated: ${new Date().toISOString()}`)
lines.push('')
lines.push(`Target: \`${site}\` (base path \`${base}\`)`)
lines.push('')
lines.push('This is a mechanical audit of the built site. It covers landmarks, headings,')
lines.push('image alternatives, accessible names, form labels, duplicate ids, skip links and')
lines.push('dialog semantics. It is **not** a WCAG conformance test — colour contrast,')
lines.push('motion preferences, and real screen-reader behaviour still require human review.')
lines.push('')
lines.push(`Result: **${totalIssues === 0 ? 'no mechanical issues found' : `${totalIssues} issue(s) across ${failingRoutes.length} route(s)`}**`)
lines.push('')
lines.push('| Route | Issues |')
lines.push('| --- | ---: |')
for (const result of results) lines.push(`| ${result.route} | ${result.issues.length} |`)
lines.push('')

for (const result of failingRoutes) {
  lines.push(`## ${result.route}`)
  lines.push('')
  lines.push(`URL: ${result.url}`)
  lines.push('')
  for (const issue of result.issues) lines.push(`- **${issue.rule}** — ${issue.detail}`)
  lines.push('')
}

if (consoleErrors.length) {
  lines.push('## Console errors observed')
  lines.push('')
  for (const error of consoleErrors.slice(0, 20)) lines.push(`- ${error}`)
  lines.push('')
} else {
  lines.push('## Console errors observed')
  lines.push('')
  lines.push('None.')
  lines.push('')
}

lines.push('## Method')
lines.push('')
lines.push('- Routes are loaded in a real Chromium via Playwright against `vite preview`.')
lines.push('- Only visible elements are checked, so off-screen menus are not false positives.')
lines.push('- An image counts as decorative when it has an explicit empty `alt=""`.')
lines.push('- Accessible names are resolved in order: `aria-label`, `aria-labelledby`, `title`,')
lines.push('  text content, then an inner image alt.')

await writeFile(path.join(reports, 'accessibility-audit.md'), `${lines.join('\n')}\n`)
await writeFile(
  path.join(reports, 'accessibility-audit.json'),
  `${JSON.stringify({ generatedAt: new Date().toISOString(), target: site, totalIssues, routes: results, consoleErrors }, null, 2)}\n`,
)

console.log(`accessibility: ${totalIssues} issue(s) across ${results.length} route(s) → reports/accessibility-audit.md`)
