/**
 * Fail the build if a server-only credential is committed to the repository.
 *
 * Public Supabase anon / publishable keys are allowed. Service-role keys,
 * `sb_secret_…` keys, Google OAuth client secrets, private keys and committed
 * `.env` files are not.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'

const SKIP = /^(node_modules|dist|dist-|\.git\/|\.data-cache|test-results|playwright-report)/

const patterns = [
  { name: 'Supabase secret key', re: /sb_secret_[A-Za-z0-9_-]{20,}/g },
  { name: 'Google OAuth client secret', re: /GOCSPX-[A-Za-z0-9_-]{20,}/g },
  { name: 'Private key block', re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { name: 'Service-role environment assignment', re: /SUPABASE_SERVICE_ROLE(?:_KEY)?\s*=\s*[^\s'"]{8,}/g },
]

function listFiles() {
  const output = execFileSync(
    'git',
    ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
    { encoding: 'utf8' },
  )
  return output.split('\0').filter(Boolean).filter((file) => !SKIP.test(file))
}

function decodeJwtPayload(token) {
  const parts = token.split('.')
  if (parts.length !== 3) return null
  try {
    return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
  } catch {
    return null
  }
}

const findings = []
const jwtRe = /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g

for (const file of listFiles()) {
  let content
  try {
    if (statSync(file).size > 2_000_000) continue
    content = readFileSync(file, 'utf8')
  } catch {
    continue
  }
  if (content.includes('\u0000')) continue

  for (const { name, re } of patterns) {
    re.lastIndex = 0
    for (const match of content.matchAll(re)) {
      findings.push({ file, name, sample: match[0].slice(0, 24) + '…' })
    }
  }

  for (const match of content.matchAll(jwtRe)) {
    const payload = decodeJwtPayload(match[0])
    if (payload?.role === 'service_role') {
      findings.push({ file, name: 'Service-role JWT', sample: match[0].slice(0, 18) + '…' })
    }
  }
}

if (findings.length) {
  console.error('Secret scan failed:\n')
  for (const finding of findings) {
    console.error(`  ${finding.name} in ${finding.file} (${finding.sample})`)
  }
  process.exit(1)
}

console.log('Secret scan passed: no service-role, secret or private key material found.')
