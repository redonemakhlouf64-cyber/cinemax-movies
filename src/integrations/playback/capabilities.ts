/**
 * Honest playback capability detection.
 *
 * A browser saying "maybe" is not proof of playback. This adapter records what
 * the current engine can actually decode or expose. It never downloads a
 * library, never bypasses a provider restriction and never reports a codec as
 * supported just because an MSE API exists.
 */

export interface CapabilityProbe {
  canPlayType: (mimeType: string) => string
  mediaSource: boolean
  managedMediaSource: boolean
  sourceBufferMp4: boolean
  sourceBufferWebm: boolean
  encryptedMedia: boolean
  pictureInPicture: boolean
  fullscreen: boolean
  requestVideoFrameCallback: boolean
}

export interface PlaybackCapabilities {
  mp4: boolean
  webm: boolean
  hls: 'native' | 'requires-library' | 'unsupported'
  dash: 'native' | 'requires-library' | 'unsupported'
  encryptedMedia: boolean
  pictureInPicture: boolean
  fullscreen: boolean
  frameCallback: boolean
  notes: string[]
}

const MP4_MIME = 'video/mp4; codecs="avc1.42E01E, mp4a.40.2"'
const WEBM_MIME = 'video/webm; codecs="vp9, opus"'
const HLS_MIME = 'application/vnd.apple.mpegurl'
const DASH_MIME = 'application/dash+xml'

function supported(value: string): boolean {
  return value !== ''
}

export function evaluatePlaybackCapabilities(probe: CapabilityProbe): PlaybackCapabilities {
  const notes: string[] = []
  const mp4 = supported(probe.canPlayType(MP4_MIME))
  const webm = supported(probe.canPlayType(WEBM_MIME))
  const hlsNative = supported(probe.canPlayType(HLS_MIME))
  const dashNative = supported(probe.canPlayType(DASH_MIME))
  const mse = probe.mediaSource || probe.managedMediaSource

  if (!mp4) notes.push('MP4/H.264 is not exposed by this browser engine')
  if (!webm) notes.push('WebM/VP9 is not exposed by this browser engine')
  if (!mse) notes.push('Media Source Extensions are unavailable; adaptive streaming cannot be assembled in JavaScript')

  return {
    mp4,
    webm,
    hls: hlsNative ? 'native' : mse && probe.sourceBufferMp4 ? 'requires-library' : 'unsupported',
    dash: dashNative ? 'native' : mse && probe.sourceBufferMp4 ? 'requires-library' : 'unsupported',
    encryptedMedia: probe.encryptedMedia,
    pictureInPicture: probe.pictureInPicture,
    fullscreen: probe.fullscreen,
    frameCallback: probe.requestVideoFrameCallback,
    notes,
  }
}

export function detectPlaybackCapabilities(): PlaybackCapabilities {
  const empty: PlaybackCapabilities = {
    mp4: false,
    webm: false,
    hls: 'unsupported',
    dash: 'unsupported',
    encryptedMedia: false,
    pictureInPicture: false,
    fullscreen: false,
    frameCallback: false,
    notes: ['not running in a browser'],
  }
  if (typeof document === 'undefined') return empty

  const video = document.createElement('video')
  const mediaSource = typeof MediaSource !== 'undefined'
  const managedMediaSource =
    typeof (globalThis as { ManagedMediaSource?: unknown }).ManagedMediaSource !== 'undefined'
  let sourceBufferMp4 = false
  let sourceBufferWebm = false
  if (mediaSource || managedMediaSource) {
    try {
      sourceBufferMp4 = typeof MediaSource !== 'undefined' && MediaSource.isTypeSupported('video/mp4; codecs="avc1.42E01E"')
      sourceBufferWebm = typeof MediaSource !== 'undefined' && MediaSource.isTypeSupported('video/webm; codecs="vp9"')
    } catch {
      sourceBufferMp4 = false
      sourceBufferWebm = false
    }
  }

  return evaluatePlaybackCapabilities({
    canPlayType: (mimeType) => video.canPlayType(mimeType),
    mediaSource,
    managedMediaSource,
    sourceBufferMp4,
    sourceBufferWebm,
    encryptedMedia: typeof navigator !== 'undefined' && 'requestMediaKeySystemAccess' in navigator,
    pictureInPicture: 'requestPictureInPicture' in video,
    fullscreen: typeof document.fullscreenEnabled === 'boolean' && document.fullscreenEnabled,
    requestVideoFrameCallback: 'requestVideoFrameCallback' in video,
  })
}
