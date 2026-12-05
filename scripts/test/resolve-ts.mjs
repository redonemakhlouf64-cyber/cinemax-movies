/**
 * Resolve extensionless relative imports to .ts files.
 *
 * The app is bundled by Vite, which resolves `./playback-security` to
 * `./playback-security.ts`. Node's ESM resolver does not. This hook lets the
 * unit tests import the real TypeScript modules without changing app source or
 * adding a build step.
 */
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export async function resolve(specifier, context, next) {
  const isRelative = specifier.startsWith('./') || specifier.startsWith('../')
  if (isRelative && !path.extname(specifier) && context.parentURL) {
    const candidate = new URL(`${specifier}.ts`, context.parentURL)
    if (existsSync(fileURLToPath(candidate))) return next(`${specifier}.ts`, context)
  }
  return next(specifier, context)
}
