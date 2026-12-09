// Diagnostic: does the Account button ever stop moving on the live homepage?
// Playwright's boundingBox() waits for geometric stability, so a test timeout
// there means one of two things — the element is genuinely animating forever
// (a product bug worth fixing) or the page is too busy to settle (a test bug).
// This samples the rect across real animation frames to tell them apart.
import { launchBrowser } from './lib/browser.mjs'

const SITE = 'https://redonemakhlouf64-cyber.github.io/cinemax-movies/'
const { browser } = await launchBrowser()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })

await page.goto(SITE, { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.locator('h1').first().waitFor({ timeout: 30000 })
await page.waitForTimeout(3000)

const sample = await page.evaluate(async () => {
  const button = document.querySelector('button[aria-label="Account"]')
  if (!button) return { found: false }
  const boxes = []
  for (let i = 0; i < 90; i += 1) {
    const rect = button.getBoundingClientRect()
    boxes.push([Math.round(rect.x), Math.round(rect.y), Math.round(rect.width), Math.round(rect.height)])
    await new Promise((resolve) => requestAnimationFrame(resolve))
  }
  const unique = new Set(boxes.map((b) => b.join(',')))
  return {
    found: true,
    frames: boxes.length,
    uniquePositions: unique.size,
    first: boxes[0],
    last: boxes[boxes.length - 1],
    movingFrames: boxes.slice(1).filter((b, i) => b.join(',') !== boxes[i].join(',')).length,
  }
})

console.log(JSON.stringify(sample, null, 1))
if (sample.found) {
  const stable = sample.uniquePositions === 1
  console.log(stable
    ? 'VERDICT: element is geometrically stable across 90 frames — test-side timing issue.'
    : `VERDICT: element moved on ${sample.movingFrames}/${sample.frames - 1} frame transitions — real animation/relayout.`)
} else {
  console.log('VERDICT: no element matched button[aria-label="Account"].')
}
await browser.close()
