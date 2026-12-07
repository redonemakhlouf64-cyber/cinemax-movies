import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { isProviderKeyShape, normalizeBaseUrl } from './lib/nexstream.mjs'

const root = process.cwd()
const outDir = path.join(root, 'public', 'data', 'providers')
const target = path.join(outDir, 'nexstream.json')
const apiKey = (process.env.NEXSTREAM_API_KEY ?? '').trim()
const baseUrlInput = (process.env.NEXSTREAM_BASE_URL ?? '').trim() || undefined

await mkdir(outDir, { recursive: true })

if (!apiKey) {
  await writeFile(
    target,
    `${JSON.stringify(
      {
        enabled: false,
        baseUrl: baseUrlInput ?? 'https://api.codespecters.com',
        generatedAt: new Date().toISOString(),
        reason: 'NEXSTREAM_API_KEY is not configured for this build.',
      },
      null,
      2,
    )}\n`,
  )
  console.log('NexStream: disabled (no NEXSTREAM_API_KEY in the build environment)')
  process.exit(0)
}

if (!isProviderKeyShape(apiKey)) {
  throw new Error('NexStream: NEXSTREAM_API_KEY does not match the documented nx_ key shape. Refusing to publish a broken player.')
}

const baseUrl = normalizeBaseUrl(baseUrlInput)
await writeFile(
  target,
  `${JSON.stringify(
    {
      enabled: true,
      baseUrl,
      apiKey,
      generatedAt: new Date().toISOString(),
      keyExposure: 'public-iframe-domain-locked',
    },
    null,
    2,
  )}\n`,
  { mode: 0o600 },
)
console.log(`NexStream: configured for ${baseUrl} (key redacted)`)
