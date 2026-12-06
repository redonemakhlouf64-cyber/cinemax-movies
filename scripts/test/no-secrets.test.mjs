import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import test from 'node:test'

const root = process.cwd()
const skippedDirs = new Set(['node_modules', '.git', 'dist', 'dist-a11y', 'dist-perf', 'dist-test', '.data-cache', 'test-results', 'playwright-report', 'screenshots'])
const skippedFiles = new Set(['package-lock.json'])

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (skippedDirs.has(entry.name)) continue
      files.push(...await walk(path.join(dir, entry.name)))
    } else if (entry.isFile() && !skippedFiles.has(entry.name)) {
      files.push(path.join(dir, entry.name))
    }
  }
  return files
}

test('no provider key, TMDB bearer token or JWT is committed', async () => {
  const files = await walk(root)
  const findings = []
  const patterns = [
    { name: 'NexStream key', pattern: /nx_(?!test|unit|fake|redacted)[A-Za-z0-9_-]{20,}/g },
    { name: 'JWT bearer token', pattern: /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/g },
    { name: 'Bearer JWT', pattern: /Bearer\s+eyJ[A-Za-z0-9_-]{20,}/g },
    { name: 'long api_key query', pattern: /[?&]api_key=[A-Za-z0-9_-]{24,}/g },
  ]
  for (const file of files) {
    const relative = path.relative(root, file)
    if (relative.startsWith('reports/screenshots/')) continue
    const content = await readFile(file, 'utf8').catch(() => '')
    for (const { name, pattern } of patterns) {
      for (const match of content.matchAll(pattern)) {
        findings.push(`${relative}: ${name} (${match[0].slice(0, 8)}…)`)
      }
    }
  }
  assert.deepEqual(findings, [])
})

test('the generated NexStream runtime config is never tracked', () => {
  const file = path.join('public', 'data', 'providers', 'nexstream.json')
  if (!existsSync(path.join(root, file))) return
  const tracked = spawnSync('git', ['ls-files', '--error-unmatch', file], { cwd: root, encoding: 'utf8' })
  assert.notEqual(tracked.status, 0, `${file} must be generated at build time and gitignored, not committed`)
})
