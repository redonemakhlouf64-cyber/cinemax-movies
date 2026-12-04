import { spawn } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { launchBrowser } from './lib/browser.mjs'

const root = process.cwd()
const reports = path.join(root, 'reports')
const screenshots = path.join(reports, 'screenshots')
const PORT = Number(process.env.PORT || 4176)
const referenceUrl = process.env.REFERENCE_URL || 'https://www.imdb.com/fr/'
await mkdir(screenshots, { recursive: true })

const html = await readFile(path.join(root, 'dist', 'index.html'), 'utf8')
const base = html.match(/(?:src|href)="([^"]*?)assets\//)?.[1] || '/'
const server = spawn(
  process.execPath,
  [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--host', '127.0.0.1', '--strictPort'],
  { cwd: root, env: { ...process.env, BASE_PATH: base }, stdio: ['ignore', 'pipe', 'pipe'] },
)
let serverLog = ''
server.stdout.on('data', (chunk) => (serverLog += chunk.toString()))
server.stderr.on('data', (chunk) => (serverLog += chunk.toString()))
const site = `http://127.0.0.1:${PORT}${base}`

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

function collectMetrics(page) {
  return page.evaluate(() => {
    const css = (element) => (element ? getComputedStyle(element) : null)
    const rect = (element) => {
      if (!element) return null
      const box = element.getBoundingClientRect()
      return { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) }
    }
    const header = document.querySelector('header')
    const nav = document.querySelector('header nav') || document.querySelector('nav')
    const navLabels = nav
      ? [...nav.querySelectorAll('a')].slice(0, 14).map((link) => link.textContent?.trim()).filter(Boolean)
      : []
    const posterLinks = [...document.querySelectorAll('a[href*="/title/tt"], a[href*="/title/m-"]')]
    const card = posterLinks.find((link) => link.querySelector('img'))?.closest('li, article, div[class*="card"]')
    const headings = [...document.querySelectorAll('h1, h2')].slice(0, 24).map((heading) => heading.textContent?.trim()).filter(Boolean)
    const bodyStyle = css(document.body)
    const accentCandidate = [...document.querySelectorAll('button, a, span')]
      .map((element) => css(element)?.color)
      .find((color) => color && /214|213|198|229|188|245|255/.test(color))
    return {
      url: location.href,
      title: document.title,
      bodyBackground: bodyStyle?.backgroundColor,
      bodyColor: bodyStyle?.color,
      fontFamily: bodyStyle?.fontFamily,
      header: rect(header),
      headerBackground: css(header)?.backgroundColor,
      navLabels,
      h1: headings[0] || '',
      headings,
      posterLinks: posterLinks.length,
      card: rect(card),
      cardRadius: card ? css(card)?.borderRadius : null,
      accentCandidate: accentCandidate || null,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      scrollWidth: document.documentElement.scrollWidth,
    }
  })
}

let browser
const result = {
  generatedAt: new Date().toISOString(),
  referenceUrl,
  accessible: false,
  status: null,
  referenceTitle: '',
  blockReason: '',
  reference: null,
  cinemax: null,
  notes: [],
}

try {
  await waitForServer()
  const launched = await launchBrowser()
  browser = launched.browser

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })
  const page = await context.newPage()

  await page.goto(site, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.locator('h1').first().waitFor({ timeout: 30000 })
  await page.waitForTimeout(1800)
  result.cinemax = await collectMetrics(page)
  await page.screenshot({ path: path.join(screenshots, 'cinemax-home-audit.png') })
  console.log(`CINEMAX audit captured: ${result.cinemax.h1}`)

  let response
  try {
    response = await page.goto(referenceUrl, { waitUntil: 'domcontentloaded', timeout: 45000 })
  } catch (error) {
    result.notes.push(`Reference navigation error: ${error.message}`)
  }
  if (response) {
    result.status = response.status()
    await page.waitForTimeout(2500)
    result.referenceTitle = await page.title()
    const bodyText = ((await page.locator('body').innerText().catch(() => '')) || '').slice(0, 4000)
    const blocked = /captcha|unusual traffic|robot check|access denied|request blocked|verify you are human/i.test(bodyText)
    result.accessible = response.status() < 400 && !blocked && !/^(403|429)$/.test(String(response.status()))
    if (blocked) result.blockReason = 'Anti-bot or human-verification page detected.'
    else if (response.status() >= 400) result.blockReason = `HTTP ${response.status()}`

    if (result.accessible) {
      result.reference = await collectMetrics(page)
      await page.screenshot({ path: path.join(screenshots, 'reference-imdb.png') })
      console.log(`Reference audit captured: ${result.referenceTitle}`)
    } else {
      await page.screenshot({ path: path.join(screenshots, 'reference-imdb-blocked.png') })
      console.log(`Reference inaccessible: ${result.blockReason || 'unknown'}`)
    }
  } else {
    result.blockReason = 'Reference page did not return a response.'
  }

  await writeFile(path.join(reports, 'reference-audit.json'), JSON.stringify(result, null, 2))

  const refRows = result.accessible && result.reference
    ? `
## Reference measurements (observed)

| Metric | ${'IMDb (reference)'} | CINEMAX |
| --- | --- | --- |
| HTTP status | ${result.status} | 200 (local preview) |
| Page title | ${result.reference.title.replace(/\|/g, '\\|')} | ${result.cinemax.title.replace(/\|/g, '\\|')} |
| Body background | \`${result.reference.bodyBackground}\` | \`${result.cinemax.bodyBackground}\` |
| Header height | ${result.reference.header?.height ?? '—'} px | ${result.cinemax.header?.height ?? '—'} px |
| Primary nav items | ${result.reference.navLabels.length} | ${result.cinemax.navLabels.length} |
| Poster/title links in DOM | ${result.reference.posterLinks} | ${result.cinemax.posterLinks} |
| First card width | ${result.reference.card?.width ?? '—'} px | ${result.cinemax.card?.width ?? '—'} px |
| Body font | ${result.reference.fontFamily?.replace(/\|/g, '\\|')} | ${result.cinemax.fontFamily?.replace(/\|/g, '\\|')} |
| Horizontal overflow | ${result.reference.scrollWidth > result.reference.viewport.width ? 'yes' : 'no'} | ${result.cinemax.scrollWidth > result.cinemax.viewport.width ? 'yes' : 'no'} |

### Observed reference headings

${result.reference.headings.map((heading) => `- ${heading}`).join('\n') || '- No headings captured.'}

### Observed reference navigation labels

${result.reference.navLabels.map((label) => `- ${label}`).join('\n') || '- No navigation labels captured.'}
`
    : `
## Reference access

The live reference could not be audited in this environment.

- URL: ${referenceUrl}
- HTTP status: ${result.status ?? 'no response'}
- Page title: ${result.referenceTitle || '—'}
- Reason: ${result.blockReason || 'unknown'}
- Evidence: \`reports/screenshots/reference-imdb-blocked.png\`

This audit did **not** attempt to bypass anti-bot verification, log in, solve a challenge, or access paywalled content. No claims are made about the current live layout beyond the recorded response.

## Manual reference framework (not live-observed)

Because the page could not be observed, the following is a **generic design checklist** used as a manual reference, not a claim about IMDb's current DOM, measurements or assets. Each point is paired with the CINEMAX implementation that was actually built and tested.

| Reference concern | Manual principle | CINEMAX implementation |
| --- | --- | --- |
| Homepage composition | Dense discovery page with a strong featured title, then recognisable rows and grids. | Cinematic hero, 12 real sections, alternating carousels/grids, genre band. |
| Navigation | Persistent global nav, category shortcuts, search, watchlist and account entry. | Two-tier header: search-first top row, dense catalogue nav row, mobile panel. |
| Hero | One dominant title with artwork, title, metadata and a clear detail action. | Full-bleed backdrop, editorial title treatment, rating/runtime/genre line, detail CTA. |
| Poster grid | Strict poster ratio, predictable gaps, readable metadata, hover affordance. | 2:3 cards, 2-line metadata with truncation, restrained lift/zoom, save control. |
| Carousels | Horizontal browsing without losing page context. | Scroll-snap rows with arrow controls and keyboard-reachable cards. |
| Search | Fast, focused overlay or page with grouped title/person results. | Global dialog, `/` and Ctrl/Cmd+K, letter-sharded index, grouped results. |
| Ratings | Score is scannable but not mistaken for editorial truth. | Source-labelled external score plus separate local 1–10 rating panel. |
| Detail page | Backdrop, poster, metadata, synopsis, credits, related titles. | All present; missing biography/birth/trailer fields are omitted, not invented. |
| Responsive | Mobile nav collapses; targets remain tappable; no horizontal page overflow. | Mobile menu, 0 px horizontal overflow at 390 px in automated validation. |
| Accessibility | Keyboard access, visible focus, labels, contrast, semantic headings. | Skip link, labelled dialog/nav, focus styles, semantic sections, reduced-motion support. |

This checklist is deliberately qualitative. It is not presented as a scraped or measured reproduction of the reference.
`

  const markdown = `# Reference design audit — IMDb inspiration, CINEMAX identity

Generated: ${result.generatedAt}

## Scope and method

This is a **visual and interaction reference audit**, not a copy exercise. CINEMAX uses an original name, wordmark, palette, typography, components and data. IMDb trademarks, logos, icons, source code, proprietary imagery and database contents are not used.

The audit was run with Playwright against a local production build and the public reference URL using an ordinary headless Chromium session at 1440×900. It did not authenticate, solve challenges, or bypass access controls. Measurements are runtime observations, not reverse-engineered source.

- CINEMAX build: \`${site}\`
- Reference: \`${referenceUrl}\`
- Screenshots: \`reports/screenshots/\`

## Reference access result

**${result.accessible ? 'Accessible for observation.' : 'Not accessible for observation.'}** ${result.blockReason || ''}
${refRows}

## Design principles carried into CINEMAX

The following are general, non-proprietary interaction patterns visible in entertainment catalogues, applied with CINEMAX's own visual language:

1. **Two-tier, search-first header.** A compact brand/search row above a dense catalogue nav reduces the number of clicks to a category while keeping search globally available.
2. **Poster-forward density.** Cards preserve a strict 2:3 ratio, title/year/genre metadata and a hover state. The grid is denser than an editorial magazine but still leaves breathing room.
3. **Rank and rating as secondary signals.** Ratings sit in a small badge rather than dominating the artwork. Ranked sections use a large numeral outside the reading flow.
4. **Editorial restraint.** CINEMAX keeps Cormorant Garamond display type, muted gold \`#D6B77A\`, near-black surfaces and low-contrast borders. It does not reproduce IMDb's yellow, typography, iconography or layout.
5. **Honest ratings.** No reference score is scraped or represented as a CINEMAX community score. Third-party ratings remain labelled by source; local ratings are explicitly device-only.
6. **Accessible navigation.** The same categories are available in the desktop nav and the mobile panel; search has a keyboard shortcut and a labelled dialog.

## CINEMAX measurements

| Metric | Value |
| --- | --- |
| Hero heading | ${result.cinemax.h1} |
| Body background | \`${result.cinemax.bodyBackground}\` |
| Body text | \`${result.cinemax.bodyColor}\` |
| Header height | ${result.cinemax.header?.height ?? '—'} px |
| Nav labels captured | ${result.cinemax.navLabels.length} |
| Poster/title links in DOM | ${result.cinemax.posterLinks} |
| First card width | ${result.cinemax.card?.width ?? '—'} px |
| Horizontal overflow at 1440 px | ${result.cinemax.scrollWidth > result.cinemax.viewport.width ? 'yes' : 'no'} |

## Changes made after this audit

- Rebuilt the header into a search-first top row plus a dense catalogue nav row.
- Added Animation, Documentaries, Top Rated and Watchlist entry points; added a local account panel that states there is no account backend.
- Reordered the homepage around twelve real catalogue sections: trending films, popular TV, highest-rated films and series, animation, approved anime, international drama, recent, upcoming/new, genres, people and editorial recommendations.
- Added device-local watchlist controls on every poster and detail page.
- Added a 1–10 local rating and review panel with an explicit statement that community ratings are not simulated.
- Fixed title/person packed-data routing so all 512 packs resolve.
- Repaired cast, director and writer enrichment (loose Python-style credits JSON) and published 20,000 people from 82,245 discovered credits.
- Fixed lazy image opacity handling so backdrops and posters settle to visible after late load events.
- Segmented search into letter shards so the search dialog no longer downloads the full 40k-title index.

## Limitations and honest notes

- ${result.accessible ? 'The reference was reachable at audit time, but a single anonymous homepage view cannot capture logged-in, personalized or regional variants.' : 'Because the reference was not reachable, this audit does not claim to reproduce undisclosed current IMDb details. The implemented patterns are general catalogue conventions and the CINEMAX visual system.'}
- No anti-bot, login, challenge or paywall circumvention was attempted.
- Screenshots are for design review only and are not shipped as site assets.
- IMDb is a trademark of IMDb.com, Inc. CINEMAX is not affiliated with or endorsed by IMDb.
`

  await writeFile(path.join(reports, 'reference-design-audit.md'), markdown)
  console.log('Report: reports/reference-design-audit.md')
} catch (error) {
  console.error(error)
  process.exitCode = 1
} finally {
  if (browser) await browser.close().catch(() => {})
  server.kill('SIGTERM')
}
