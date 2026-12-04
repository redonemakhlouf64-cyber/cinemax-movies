import type { PlaybackSource } from './types'

export type SessionState = 'idle' | 'loading' | 'playing' | 'paused' | 'buffering' | 'ended' | 'error'

export interface PlaybackSession {
  id: string
  titleId: string
  source: PlaybackSource
  startedAt: string
  state: SessionState
  position: number
  duration: number
  error?: string
}

export function createPlaybackSession(titleId: string, source: PlaybackSource): PlaybackSession {
  return {
    id: `ps-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    titleId,
    source,
    startedAt: new Date().toISOString(),
    state: 'loading',
    position: 0,
    duration: source.durationSeconds ?? 0,
  }
}

export function transitionSession(session: PlaybackSession, state: SessionState, position = session.position, error?: string): PlaybackSession {
  return { ...session, state, position, error }
}
