/**
 * Source classification for the CINEMAX registry.
 *
 * This is the gate that prevents an embed shell, a 200 response or an
 * unverified candidate from being shown as playable. `iframe` sources are
 * never classified as native playback.
 */

export type SourceEmbedding = 'native' | 'iframe'
export type SourceAuthorization =
  | 'INTERNAL_PLAYBACK_ALLOWED'
  | 'EXTERNAL_ONLY'
  | 'PERMISSION_UNKNOWN'
  | 'NOT_AUTHORIZED'
  | 'BROKEN'
  | 'UNAVAILABLE'

export type SourceClass = 'NATIVE_PLAYBACK' | 'OFFICIAL_EMBED' | 'EXTERNAL_LINK' | 'UNVERIFIED' | 'UNAVAILABLE'

export interface SourceLike {
  providerId: string
  url: string
  embedding: SourceEmbedding
  authorization: SourceAuthorization
  license?: string | null
  licenseUrl?: string | null
  rightsHolder?: string | null
  lastSuccessfulPlaybackAt?: string | null
  health?: 'WORKING' | 'BROKEN' | 'EXPIRED' | 'WRONG_CONTENT' | 'EMBED_ONLY' | 'UNVERIFIED' | null
}

export interface SourceClassification {
  sourceClass: SourceClass
  playableInApp: boolean
  reasons: string[]
}

export function classifySource(source: SourceLike): SourceClassification {
  const reasons: string[] = []
  const url = source.url.trim()

  if (!/^https:\/\//i.test(url)) {
    reasons.push('source URL is not HTTPS')
    return { sourceClass: 'UNVERIFIED', playableInApp: false, reasons }
  }

  if (source.health === 'BROKEN' || source.health === 'EXPIRED' || source.authorization === 'BROKEN' || source.authorization === 'UNAVAILABLE') {
    reasons.push('source is marked broken or unavailable')
    return { sourceClass: 'UNAVAILABLE', playableInApp: false, reasons }
  }

  if (source.embedding === 'iframe') {
    if (source.authorization === 'EXTERNAL_ONLY') {
      reasons.push('provider permits external linking only')
      return { sourceClass: 'EXTERNAL_LINK', playableInApp: false, reasons }
    }
    if (source.authorization === 'INTERNAL_PLAYBACK_ALLOWED') {
      reasons.push('official embed allowed; not treated as native playback')
      return { sourceClass: 'OFFICIAL_EMBED', playableInApp: true, reasons }
    }
    reasons.push('iframe permission is not verified')
    return { sourceClass: 'UNVERIFIED', playableInApp: false, reasons }
  }

  if (source.authorization !== 'INTERNAL_PLAYBACK_ALLOWED') {
    reasons.push('native playback authorization is not INTERNAL_PLAYBACK_ALLOWED')
    return { sourceClass: 'UNVERIFIED', playableInApp: false, reasons }
  }

  if (!source.license || !source.licenseUrl || !source.rightsHolder) {
    reasons.push('license, license URL or rights holder is missing')
    return { sourceClass: 'UNVERIFIED', playableInApp: false, reasons }
  }

  if (source.health && source.health !== 'WORKING') {
    reasons.push(`health is ${source.health}`)
    return { sourceClass: 'UNVERIFIED', playableInApp: false, reasons }
  }

  if (!source.lastSuccessfulPlaybackAt) {
    reasons.push('no successful in-app playback evidence has been recorded')
    return { sourceClass: 'UNVERIFIED', playableInApp: false, reasons }
  }

  reasons.push('authorized native source with recorded playback evidence')
  return { sourceClass: 'NATIVE_PLAYBACK', playableInApp: true, reasons }
}
