/**
 * Unit tests for the security-sensitive auth helpers.
 *
 * Run with: npm run test:auth
 * Node's type stripping lets these import the real TypeScript modules, so the
 * tests exercise the same code that ships in the browser.
 */
import assert from 'node:assert/strict'
import {
  authConfigStatus,
  isValidPublicAnonKey,
  isValidSupabaseUrl,
  parseBooleanFlag,
} from '../src/services/auth/config.ts'
import {
  AUTH_CALLBACK_PATH,
  RETURN_TO_KEY,
  buildCallbackUrl,
  consumeReturnTo,
  friendlyAuthError,
  readAuthCallbackError,
  rememberReturnTo,
  sanitizeReturnTo,
} from '../src/services/auth/redirect.ts'

let passed = 0
function test(name, fn) {
  try {
    fn()
    passed += 1
    console.log(`  ok  ${name}`)
  } catch (error) {
    console.error(`  FAIL  ${name}`)
    throw error
  }
}

function b64url(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url')
}

function jwt(payload) {
  return `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url(payload)}.signature`
}

const anonKey = jwt({ role: 'anon' })
const serviceKey = jwt({ role: 'service_role' })

console.log('auth config')

test('accepts hosted https Supabase URLs', () => {
  assert.equal(isValidSupabaseUrl('https://abcdefghijklmno.supabase.co'), true)
})

test('accepts local development URLs only', () => {
  assert.equal(isValidSupabaseUrl('http://localhost:54321'), true)
  assert.equal(isValidSupabaseUrl('http://127.0.0.1:54321'), true)
  assert.equal(isValidSupabaseUrl('http://example.com'), false)
})

test('rejects malformed URLs', () => {
  assert.equal(isValidSupabaseUrl('not-a-url'), false)
  assert.equal(isValidSupabaseUrl(''), false)
  assert.equal(isValidSupabaseUrl(null), false)
})

test('accepts a publishable anon JWT', () => {
  assert.equal(isValidPublicAnonKey(anonKey), true)
})

test('rejects a service-role JWT', () => {
  assert.equal(isValidPublicAnonKey(serviceKey), false)
})

test('rejects secret keys even if they look publishable', () => {
  // Build the sample at runtime so the repository secret scan stays clean.
  const secretSample = ['sb', 'secret', 'abcdefghijklmnopqrstuvwxyz'].join('_')
  assert.equal(isValidPublicAnonKey(secretSample), false)
  assert.equal(isValidPublicAnonKey('sb_publishable_abcdefghijklmnopqrstuvwxyz'), true)
})

test('configuration requires both URL and key', () => {
  assert.equal(authConfigStatus({ url: 'https://x.supabase.co' }).configured, false)
  assert.equal(authConfigStatus({ anonKey }).configured, false)
  assert.equal(authConfigStatus({ url: 'https://x.supabase.co', anonKey }).configured, true)
})

test('invalid key marks the build unconfigured', () => {
  const status = authConfigStatus({ url: 'https://x.supabase.co', anonKey: serviceKey })
  assert.equal(status.configured, false)
  assert.deepEqual(status.invalid, ['VITE_SUPABASE_ANON_KEY'])
})

test('playback gating defaults to on only when configured', () => {
  assert.equal(authConfigStatus({ url: 'https://x.supabase.co', anonKey }).requireAuthForPlayback, true)
  assert.equal(authConfigStatus({}).requireAuthForPlayback, false)
})

test('explicit playback flag overrides the default', () => {
  assert.equal(
    authConfigStatus({ url: 'https://x.supabase.co', anonKey, requireAuthForPlayback: 'false' }).requireAuthForPlayback,
    false,
  )
  assert.equal(authConfigStatus({ requireAuthForPlayback: 'true' }).requireAuthForPlayback, true)
})

test('boolean parsing is tolerant but predictable', () => {
  assert.equal(parseBooleanFlag('yes', false), true)
  assert.equal(parseBooleanFlag('OFF', true), false)
  assert.equal(parseBooleanFlag(undefined, true), true)
  assert.equal(parseBooleanFlag('nonsense', true), true)
})

console.log('redirects')

test('keeps safe same-app destinations', () => {
  assert.equal(sanitizeReturnTo('/watch/abc'), '/watch/abc')
  assert.equal(sanitizeReturnTo('/title/1?x=2'), '/title/1?x=2')
  assert.equal(sanitizeReturnTo('/'), '/')
  assert.equal(sanitizeReturnTo(null), '/')
})

test('rejects open-redirect payloads', () => {
  assert.equal(sanitizeReturnTo('https://evil.example'), '/')
  assert.equal(sanitizeReturnTo('//evil.example'), '/')
  assert.equal(sanitizeReturnTo('/\\evil.example'), '/')
  assert.equal(sanitizeReturnTo('javascript:alert(1)'), '/')
})

test('never returns to the login or callback pages', () => {
  assert.equal(sanitizeReturnTo(AUTH_CALLBACK_PATH), '/')
  assert.equal(sanitizeReturnTo('/login?returnTo=/account'), '/')
  assert.equal(sanitizeReturnTo('/auth/callback#code=x'), '/')
})

test('strips a GitHub Pages base path', () => {
  assert.equal(sanitizeReturnTo('/cinemax-movies/watch/abc', 'cinemax-movies'), '/watch/abc')
  assert.equal(sanitizeReturnTo('/cinemax-movies/', 'cinemax-movies'), '/')
})

test('builds the exact callback URL for project Pages', () => {
  assert.equal(
    buildCallbackUrl('https://example.github.io', '/cinemax-movies/'),
    'https://example.github.io/cinemax-movies/auth/callback',
  )
  assert.equal(buildCallbackUrl('https://example.github.io', '/'), 'https://example.github.io/auth/callback')
})

test('reads OAuth errors from query and fragment', () => {
  assert.deepEqual(readAuthCallbackError('https://x/auth/callback?error=access_denied'), {
    code: 'access_denied',
    description: 'Authentication could not be completed.',
  })
  assert.equal(
    readAuthCallbackError('https://x/auth/callback#error=server_error&error_description=Bad+thing')?.description,
    'Bad thing',
  )
  assert.equal(readAuthCallbackError('https://x/auth/callback?code=abc'), null)
})

test('maps common OAuth failures to actionable messages', () => {
  assert.match(friendlyAuthError('redirect_uri_mismatch', ''), /redirect URI/i)
  assert.match(friendlyAuthError(null, 'Provider is not enabled'), /Google is not enabled/i)
  assert.match(friendlyAuthError('access_denied', ''), /cancelled|denied/i)
})

test('remembers and consumes the return destination once', () => {
  const store = new Map()
  const storage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  }
  rememberReturnTo('https://evil.example', storage)
  assert.equal(store.get(RETURN_TO_KEY), '/')
  rememberReturnTo('/account', storage)
  assert.equal(consumeReturnTo(storage), '/account')
  assert.equal(store.has(RETURN_TO_KEY), false)
  assert.equal(consumeReturnTo(storage), '/')
})

console.log(`\n${passed} auth tests passed`)
