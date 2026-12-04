import { existsSync } from 'node:fs'

// Playwright does not officially support Android/Termux yet. Its module
// initialisation refuses to run when process.platform === 'android', even when
// an explicit executablePath is supplied. The shim below only changes the
// platform string used for cache/default-path selection; Chromium is launched
// from the path supplied by the caller. This is a test-environment workaround,
// not a browser sandbox bypass.
Object.defineProperty(process, 'platform', { value: 'linux' })

const candidates = [
  process.env.CHROMIUM_PATH,
  '/data/data/com.termux/files/usr/bin/chromium-browser',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
].filter(Boolean)

export function findChromium() {
  return candidates.find((candidate) => existsSync(candidate))
}

export async function launchBrowser() {
  const executablePath = findChromium()
  if (!executablePath) {
    throw new Error(
      'No Chromium executable found. Set CHROMIUM_PATH to a local Chromium/Chrome binary.',
    )
  }
  const { chromium } = await import('playwright-core')
  const browser = await chromium.launch({
    executablePath,
    args: [
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--hide-scrollbars',
      '--mute-audio',
    ],
  })
  return { browser, executablePath }
}
