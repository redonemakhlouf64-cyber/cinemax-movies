#!/usr/bin/env node
/**
 * Optional media-probe worker.
 *
 * Run outside GitHub Pages, for example in Termux or a GitHub Actions job:
 *   node --experimental-strip-types scripts/integrations/probe-media.ts <file> [--out report.json]
 *
 * It only reads a local file and calls the installed `ffprobe` binary. It never
 * fetches a remote URL, never writes into public/ and never bundles a binary.
 */

import { execFile } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { parseFfprobeJson, type QualityReport } from '../../src/integrations/quality/probe.ts'

const execFileAsync = promisify(execFile)

export async function probeMediaFile(inputPath: string): Promise<QualityReport> {
  if (!inputPath || inputPath.startsWith('-')) throw new Error('a local media file path is required')
  const result = await execFileAsync(
    'ffprobe',
    ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', inputPath],
    { timeout: 60_000, maxBuffer: 16 * 1024 * 1024 },
  )
  return parseFfprobeJson(JSON.parse(result.stdout))
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const inputPath = args[0]
  if (!inputPath) {
    console.error('usage: node --experimental-strip-types scripts/integrations/probe-media.ts <file> [--out report.json]')
    process.exitCode = 2
    return
  }
  const outputIndex = args.indexOf('--out')
  const outputPath = outputIndex >= 0 ? args[outputIndex + 1] : null
  const report = await probeMediaFile(inputPath)
  const json = `${JSON.stringify(report, null, 2)}\n`
  if (outputPath) {
    await mkdir(dirname(outputPath), { recursive: true })
    await writeFile(outputPath, json)
  }
  process.stdout.write(json)
  if (!report.valid) process.exitCode = 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  })
}
