import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const forbiddenFiles = [
  'src/components/auth/SignInModal.tsx',
  'src/components/auth/SignInModal.module.css',
  'src/context/AuthContext.tsx',
  'src/services/auth/auth-service.ts',
]

const forbiddenPatterns = [
  /accounts\.google\.com/i,
  /VITE_GOOGLE_CLIENT_ID/,
  /google-signin-button/i,
  /signInWithGoogle/,
  /Google Identity Services/i,
  /\bAuthProvider\b/,
  /\buseAuth\b/,
  /\bSignInModal\b/,
]

function walk(directory) {
  const files = []
  for (const entry of readdirSync(directory)) {
    const full = path.join(directory, entry)
    if (statSync(full).isDirectory()) files.push(...walk(full))
    else files.push(full)
  }
  return files
}

const sourceFiles = [
  ...walk(path.join(root, 'src')),
  path.join(root, 'index.html'),
  path.join(root, 'vite.config.ts'),
  path.join(root, 'package.json'),
  ...walk(path.join(root, '.github', 'workflows')),
].filter((file) => existsSync(file))

test('legacy Google auth files are removed', () => {
  for (const file of forbiddenFiles) {
    assert.equal(existsSync(path.join(root, file)), false, `legacy auth file still exists: ${file}`)
  }
})

test('no Google OAuth or Google identity references remain in app or deployment code', () => {
  const hits = []
  for (const file of sourceFiles) {
    const text = readFileSync(file, 'utf8')
    for (const pattern of forbiddenPatterns) {
      if (pattern.test(text)) hits.push(`${path.relative(root, file)} :: ${pattern}`)
    }
  }
  assert.deepEqual(hits, [], `Google auth references remain:\n${hits.join('\n')}`)
})

test('watch actions are not gated by authentication', () => {
  const titleDetails = readFileSync(path.join(root, 'src/pages/TitleDetails.tsx'), 'utf8')
  assert.equal(/setSignInOpen|signInOpen|event\.preventDefault\(\)/.test(titleDetails), false)
  const app = readFileSync(path.join(root, 'src/App.tsx'), 'utf8')
  assert.equal(/AuthProvider/.test(app), false)
})
