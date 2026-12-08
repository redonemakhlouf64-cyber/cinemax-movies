/**
 * Canonical source-registry record.
 *
 * Every source that CINEMAX displays must be representable here. The record
 * keeps declared and measured quality separate, records authorization and
 * evidence, and refuses to publish a source that has not passed the required
 * checks. Historical health can be merged without deleting the last known good
 * playback evidence.
 */

export type RegistryHealth = 'WORKING' | 'BROKEN' | 'EXPIRED' | 'WRONG_CONTENT' | 'EMBED_ONLY' | 'UNVERIFIED' | 'NO_SOURCE'

export type RegistryAuthorization =
  | 'INTERNAL_PLAYBACK_ALLOWED'
  | 'EXTERNAL_ONLY'
  | 'PERMISSION_UNKNOWN'
  | 'NOT_AUTHORIZED'

export interface SourceRegistryInput {
  stableMediaId: string
  providerId: string
  sourceType: 'native-video' | 'official-embed' | 'external-link'
  canonicalSourceUrl: string
  officialEmbedUrl?: string | null
  contentIdentity: { title: string; year?: number | null; type: 'movie' | 'series' | 'episode' }
  mediaIdentity: { season?: number | null; episode?: number | null }
  language?: string | null
  subtitleCapabilities: string[]
  declaredQuality?: string | null
  measuredQuality?: string | null
  authorization: RegistryAuthorization
  lastVerifiedAt?: string | null
  lastSuccessfulPlaybackAt?: string | null
  health?: RegistryHealth | null
  failureReason?: string | null
  evidenceRef?: string | null
  adapterVersion: string
}

export interface SourceRegistryRecord extends SourceRegistryInput {
  health: RegistryHealth
  updatedAt: string
}

export interface RegistryValidation {
  publishable: boolean
  issues: string[]
}

export function validateRegistryRecord(record: SourceRegistryRecord): RegistryValidation {
  const issues: string[] = []
  if (!record.stableMediaId.trim()) issues.push('stableMediaId is required')
  if (!record.providerId.trim()) issues.push('providerId is required')
  if (!/^https:\/\//i.test(record.canonicalSourceUrl)) issues.push('canonicalSourceUrl must be HTTPS')
  if (record.sourceType === 'official-embed' && !record.officialEmbedUrl) issues.push('officialEmbedUrl is required for an official embed')
  if (record.sourceType === 'external-link' && record.authorization !== 'EXTERNAL_ONLY') issues.push('external links must be EXTERNAL_ONLY')
  if (record.sourceType === 'native-video' && record.authorization !== 'INTERNAL_PLAYBACK_ALLOWED') {
    issues.push('native video must be INTERNAL_PLAYBACK_ALLOWED')
  }
  if (record.health === 'WORKING' && !record.lastSuccessfulPlaybackAt) issues.push('WORKING sources require playback evidence')
  if (record.health === 'WRONG_CONTENT' && !record.failureReason) issues.push('WRONG_CONTENT requires a failure reason')
  if (record.authorization === 'PERMISSION_UNKNOWN' && record.health !== 'UNVERIFIED') {
    issues.push('unknown permission must remain UNVERIFIED')
  }
  if (!record.adapterVersion.trim()) issues.push('adapterVersion is required')
  return {
    publishable:
      issues.length === 0 &&
      record.health === 'WORKING' &&
      record.authorization === 'INTERNAL_PLAYBACK_ALLOWED' &&
      record.sourceType === 'native-video' &&
      Boolean(record.lastSuccessfulPlaybackAt),
    issues,
  }
}

export function createRegistryRecord(input: SourceRegistryInput, updatedAt = new Date().toISOString()): SourceRegistryRecord {
  const health = input.health ?? 'UNVERIFIED'
  return { ...input, health, updatedAt }
}

export function mergeHealth(
  record: SourceRegistryRecord,
  health: RegistryHealth,
  details: { failureReason?: string | null; lastVerifiedAt?: string | null; lastSuccessfulPlaybackAt?: string | null; evidenceRef?: string | null } = {},
): SourceRegistryRecord {
  return {
    ...record,
    health,
    failureReason: details.failureReason ?? (health === 'WORKING' ? null : record.failureReason),
    lastVerifiedAt: details.lastVerifiedAt ?? record.lastVerifiedAt,
    lastSuccessfulPlaybackAt:
      health === 'WORKING'
        ? details.lastSuccessfulPlaybackAt ?? record.lastSuccessfulPlaybackAt ?? new Date().toISOString()
        : record.lastSuccessfulPlaybackAt,
    evidenceRef: details.evidenceRef ?? record.evidenceRef,
    updatedAt: new Date().toISOString(),
  }
}

export function summarizeRegistry(records: SourceRegistryRecord[]): Record<RegistryHealth, number> {
  const summary: Record<RegistryHealth, number> = {
    WORKING: 0,
    BROKEN: 0,
    EXPIRED: 0,
    WRONG_CONTENT: 0,
    EMBED_ONLY: 0,
    UNVERIFIED: 0,
    NO_SOURCE: 0,
  }
  for (const record of records) summary[record.health] += 1
  return summary
}
