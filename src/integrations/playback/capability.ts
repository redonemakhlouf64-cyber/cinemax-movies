/**
 * Playback capability probing.
 *
 * Capability is injected rather than read from a global, so the same logic can
 * run in a browser, in a worker, or in a test.
 */

import type { CapabilityState, PlaybackCapabilityAdapter } from '../shared/types.ts'

export type CanPlayType = (mimeType: string) => string

/**
 * Browsers answer `''` (cannot), `'maybe'`, or `'probably'`.
 * `''` is only treated as unsupported when the MIME type itself is well formed;
 * a malformed or empty type is `unknown`, never a fake `unsupported`.
 */
export function capabilityFor(canPlayType: CanPlayType, mimeType: string, codecs?: string): CapabilityState {
  if (!/^[a-z]+\/[a-z0-9.+-]+$/i.test(mimeType.trim())) return 'unknown'
  const type = codecs ? `${mimeType}; codecs="${codecs}"` : mimeType
  let answer: string
  try {
    answer = canPlayType(type)
  } catch {
    return 'unknown'
  }
  if (answer === 'probably') return 'supported'
  if (answer === 'maybe') return 'supported'
  if (answer === '') return 'unsupported'
  return 'unknown'
}

/** The codec hints CINEMAX actually ships in sources.json today. */
export const KNOWN_PROFILES: Array<{ mimeType: string; codecs?: string; note: string }> = [
  { mimeType: 'video/mp4', codecs: 'avc1.42E01E, mp4a.40.2', note: 'H.264 baseline + AAC, the safe default' },
  { mimeType: 'video/mp4', codecs: 'avc1.4D401F, mp4a.40.2', note: 'H.264 main, common archive encode' },
  { mimeType: 'video/webm', codecs: 'vp9, opus', note: 'VP9/Opus' },
  { mimeType: 'video/webm', codecs: 'vp8, vorbis', note: 'legacy VP8' },
]

export function probeKnownProfiles(canPlayType: CanPlayType): Array<{ profile: string; mimeType: string; state: CapabilityState }> {
  return KNOWN_PROFILES.map((profile) => ({
    profile: profile.note,
    mimeType: profile.mimeType,
    state: capabilityFor(canPlayType, profile.mimeType, profile.codecs),
  }))
}

export const playbackCapabilityAdapter: PlaybackCapabilityAdapter = {
  id: 'playback.capability',
  version: '1.0.0',
  license: 'MIT',
  probe(mimeType, codecs) {
    if (typeof document === 'undefined') return 'unknown'
    const video = document.createElement('video')
    if (typeof video.canPlayType !== 'function') return 'unknown'
    return capabilityFor((type) => video.canPlayType(type), mimeType, codecs)
  },
}
