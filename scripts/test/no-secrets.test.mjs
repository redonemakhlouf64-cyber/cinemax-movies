import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import test from 'node:test'

const root = process.cwd()
const skippedFiles = new Set(['package-lock.json'])

/**
 * Scan only files that git considers part of the repository: tracked files plus
 * untracked files that are not ignored. Local integration credentials live in
 * `.env.local`, and the build-generated provider config is gitignored. Both are
 * intentionally present during a live audit and must not be treated as
 * committed secrets.
 */
async function repositoryFiles() {
  const listed = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
    cwd: root,
    encoding: 'utf8',
  })
  if (listed.status !== 0) throw new Error(listed.stderr || 'git ls-files failed')
  return listed.stdout
    .split('\0')
    .filter(Boolean)
    .map((relative) => path.join(root, relative))
    .filter((file) => !skippedFiles.has(path.basename(file)))
    .filter((file) => existsSync(file))
}

test('no provider key, TMDB bearer token or JWT is committed', async () => {
  const files = await repositoryFiles()
  const findings = []
  const patterns = [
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

