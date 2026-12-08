#!/usr/bin/env node
/**
 * Build a canonical registry audit from the existing streaming catalogue.
 *
 * This is a read-only integration. It never edits public/data and never
 * promotes a source: it only records what the catalogue proves and what it does
 * not prove. Pass a playback evidence JSON to mark sources with real decoded
 * frame evidence as WORKING.
 *
 *   node --experimental-strip-types scripts/integrations/export-source-registry.ts \
 *     [--evidence reports/repository-integration/playback-verification.json]
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  createRegistryRecord,
  summarizeRegistry,
  validateRegistryRecord,
  type RegistryAuthorization,
  type RegistryHealth,
  type SourceRegistryRecord,
} from '../../src/integrations/providers/source-registry.ts'

interface CatalogueSource {
  id: string
  providerId: string
  type: string
  url: string
  embedding: 'native' | 'iframe'
  authorization: string
  status: string
  quality?: string
  license?: string
  licenseUrl?: string
  rightsHolder?: string
  subtitles?: Array<{ language: string; verified?: boolean }>
  evidence?: { checkedAt?: string; httpStatus?: number }
}

interface CatalogueTitle {
  titleId: string
  status: string
  verifiedAt?: string
  sources: CatalogueSource[]
}

interface Catalogue {
  titles: Record<string, CatalogueTitle>
}

interface PlaybackEvidence {
  sourceId?: string
  titleId?: string
  verifiedAt?: string
  checkedAt?: string
  decodedFrames?: boolean
  clockAdvanced?: boolean
  audioVerified?: boolean
}

function authorization(value: string): RegistryAuthorization {
  if (value === 'INTERNAL_PLAYBACK_ALLOWED') return 'INTERNAL_PLAYBACK_ALLOWED'
  if (value === 'EXTERNAL_ONLY') return 'EXTERNAL_ONLY'
  if (value === 'NOT_AUTHORIZED') return 'NOT_AUTHORIZED'
  return 'PERMISSION_UNKNOWN'
}

function healthFor(source: CatalogueSource, evidence: PlaybackEvidence | undefined): RegistryHealth {
  if (evidence?.decodedFrames && evidence.clockAdvanced) return 'WORKING'
  if (source.status === 'BROKEN') return 'BROKEN'
  if (source.embedding === 'iframe') return 'UNVERIFIED'
  return 'UNVERIFIED'
}

function evidenceFor(source: CatalogueSource, evidence: PlaybackEvidence[]): PlaybackEvidence | undefined {
  return evidence.find((entry) => entry.sourceId === source.id)
}

export async function buildRegistryAudit(evidence: PlaybackEvidence[] = []): Promise<{
  records: SourceRegistryRecord[]
  validation: Array<{ sourceId: string; publishable: boolean; issues: string[] }>
  summary: ReturnType<typeof summarizeRegistry>
}> {
  const catalogue = JSON.parse(await readFile('public/data/streaming/catalog.json', 'utf8')) as Catalogue
  const records: SourceRegistryRecord[] = []
  const validation: Array<{ sourceId: string; publishable: boolean; issues: string[] }> = []

  for (const [titleId, title] of Object.entries(catalogue.titles)) {
    for (const source of title.sources) {
      const playback = evidenceFor(source, evidence)
      const health = healthFor(source, playback)
      const record = createRegistryRecord(
        {
          stableMediaId: titleId,
          providerId: source.providerId,
          sourceType: source.type === 'native-video' ? 'native-video' : source.embedding === 'iframe' ? 'official-embed' : 'external-link',
          canonicalSourceUrl: source.url,
          officialEmbedUrl: source.embedding === 'iframe' ? source.url : null,
          contentIdentity: { title: titleId, year: null, type: 'movie' },
          mediaIdentity: {},
          language: null,
          subtitleCapabilities: (source.subtitles ?? []).filter((track) => track.verified).map((track) => track.language),
          declaredQuality: source.quality ?? null,
          measuredQuality: null,
          authorization: authorization(source.authorization),
          lastVerifiedAt: source.evidence?.checkedAt ?? title.verifiedAt ?? null,
          lastSuccessfulPlaybackAt: playback?.decodedFrames && playback.clockAdvanced ? playback.verifiedAt ?? playback.checkedAt ?? null : null,
          health,
          failureReason:
            health === 'WORKING'
              ? null
              : 'HTTP/ranged-response evidence exists but no decoded-frame, clock-advance and audio evidence is recorded for this source',
          evidenceRef: playback ? 'reports/repository-integration/playback-verification.json' : source.evidence?.checkedAt ? `catalogue checkedAt ${source.evidence.checkedAt}` : null,
          adapterVersion: 'cinemax-registry/1',
        },
        new Date().toISOString(),
      )
      const check = validateRegistryRecord(record)
      records.push(record)
      validation.push({ sourceId: source.id, publishable: check.publishable, issues: check.issues })
    }
  }

  return { records, validation, summary: summarizeRegistry(records) }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const evidenceIndex = args.indexOf('--evidence')
  const evidencePath = evidenceIndex >= 0 ? args[evidenceIndex + 1] : null
  const evidence = evidencePath ? (JSON.parse(await readFile(evidencePath, 'utf8')) as PlaybackEvidence[]) : []
  const audit = await buildRegistryAudit(Array.isArray(evidence) ? evidence : [])
  const outputPath = 'reports/repository-integration/source-registry-audit.json'
  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, `${JSON.stringify({ generatedAt: new Date().toISOString(), summary: audit.summary, validation: audit.validation, records: audit.records }, null, 2)}\n`)
  console.log(JSON.stringify({ output: outputPath, summary: audit.summary, publishable: audit.validation.filter((entry) => entry.publishable).length }, null, 2))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  })
}
