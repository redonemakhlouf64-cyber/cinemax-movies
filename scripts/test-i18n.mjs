/**
 * Translation coverage check.
 *
 * Scans every `t('key')` call in src/ and confirms the key exists in both the
 * English and Arabic dictionaries. It also reports keys present in one language
 * but missing from the other, which is how untranslated account/auth strings
 * used to slip through.
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { dictionaries } from '../src/i18n.ts'

const root = path.resolve(import.meta.dirname, '..', 'src')
const files = []

function walk(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name)
    if (entry.isDirectory()) walk(full)
    else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full)
  }
}
walk(root)

const used = new Map()
const keyPattern = /\bt\(\s*['"]([^'"]+)['"]/g

for (const file of files) {
  if (file.endsWith('i18n.ts')) continue
  const source = readFileSync(file, 'utf8')
  for (const match of source.matchAll(keyPattern)) {
    if (!used.has(match[1])) used.set(match[1], new Set())
    used.get(match[1]).add(path.relative(root, file))
  }
}

const enKeys = new Set(Object.keys(dictionaries.en))
const arKeys = new Set(Object.keys(dictionaries.ar))
const missing = []

for (const [key, locations] of used) {
  if (!enKeys.has(key)) missing.push(`en missing "${key}" (${[...locations].join(', ')})`)
  if (!arKeys.has(key)) missing.push(`ar missing "${key}" (${[...locations].join(', ')})`)
}

const onlyEn = [...enKeys].filter((key) => !arKeys.has(key))
const onlyAr = [...arKeys].filter((key) => !enKeys.has(key))

if (missing.length) {
  console.error('Translation coverage failed:\n')
  for (const line of missing) console.error(`  ${line}`)
  process.exitCode = 1
}

if (onlyEn.length) {
  console.error(`\nKeys only in English (${onlyEn.length}): ${onlyEn.slice(0, 20).join(', ')}`)
  process.exitCode = 1
}

if (onlyAr.length) {
  console.error(`\nKeys only in Arabic (${onlyAr.length}): ${onlyAr.slice(0, 20).join(', ')}`)
  process.exitCode = 1
}

if (!process.exitCode) {
  console.log(`i18n OK: ${used.size} used keys exist in both languages (${enKeys.size} en / ${arKeys.size} ar keys).`)
}
