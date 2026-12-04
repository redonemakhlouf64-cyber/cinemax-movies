export interface PlaybackFailure {
  code: string
  title: string
  message: string
  retryable: boolean
}

const MESSAGES: Record<number, { code: string; title: string; message: string; retryable: boolean }> = {
  1: { code: 'ABORTED', title: 'Playback stopped', message: 'The playback request was aborted. You can retry.', retryable: true },
  2: { code: 'NETWORK', title: 'Network problem', message: 'The media provider could not be reached. Check your connection and retry.', retryable: true },
  3: { code: 'DECODE', title: 'This file cannot be decoded', message: 'The browser cannot decode this media stream. Try another verified source if available.', retryable: false },
  4: { code: 'UNSUPPORTED', title: 'Format not supported', message: 'This media format is not supported by the current browser.', retryable: false },
}

export function handlePlaybackError(error: MediaError | null | undefined): PlaybackFailure {
  if (error && MESSAGES[error.code]) return MESSAGES[error.code]
  return {
    code: 'UNKNOWN',
    title: 'Playback failed',
    message: 'The internal player could not start the verified source. You can retry or choose another source.',
    retryable: true,
  }
}
