import type { PlaybackProgress } from './streaming/types'
import type { TitleSummary } from '../types'
import { getSupabase, requireSupabase } from './supabase/client'

export type WatchlistKind = 'watchlist' | 'favorite'

export interface UserProfile {
  id: string
  displayName: string | null
  avatarUrl: string | null
  createdAt: string
  updatedAt: string
}

export interface StoredRating {
  titleId: string
  title: string
  score: number
  review?: string
  updatedAt: string
}

export class UserDataError extends Error {
  constructor(message: string, readonly cause?: unknown) {
    super(message)
    this.name = 'UserDataError'
  }
}

interface ProfileRow {
  id: string
  display_name: string | null
  avatar_url: string | null
  created_at: string
  updated_at: string
}

interface WatchlistRow {
  title_id: string
  item: TitleSummary
  created_at: string
}

interface RatingRow {
  title_id: string
  title: string
  score: number
  review: string | null
  updated_at: string
}

interface ProgressRow {
  title_id: string
  source_id: string
  title: string
  poster: string | null
  media_type: string
  episode_id: string | null
  episode_label: string | null
  position: number | string
  duration: number | string
  completed: boolean
  updated_at: string
}

interface PreferencesRow {
  preferred_language: string | null
  subtitle_language: string | null
  subtitle_enabled: boolean | null
  updated_at: string
}

export interface RemotePreferences {
  preferredLanguage: string | null
  subtitleLanguage: string | null
  subtitleEnabled: boolean | null
  updatedAt: string
}

function mapProfile(row: ProfileRow): UserProfile {
  return {
    id: row.id,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function isTitleSummary(value: unknown): value is TitleSummary {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<TitleSummary>
  return typeof item.id === 'string' && typeof item.title === 'string' && (item.type === 'movie' || item.type === 'series' || item.type === 'anime')
}

let verifiedUser: { id: string; at: number } | null = null

/**
 * Confirms that the id supplied by the UI belongs to the current server-side
 * session. RLS remains the final authority on every table; this avoids trusting
 * a client-provided id for writes as well.
 */
async function assertUserId(expected: string): Promise<string> {
  const now = Date.now()
  if (verifiedUser && verifiedUser.id === expected && now - verifiedUser.at < 30_000) return expected
  const supabase = requireSupabase()
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) throw new UserDataError('Your session has expired. Please sign in again.', error)
  if (data.user.id !== expected) throw new UserDataError('The signed-in account changed. Reload the page and try again.')
  verifiedUser = { id: expected, at: now }
  return expected
}

function requireClient() {
  const supabase = getSupabase()
  if (!supabase) throw new UserDataError('Supabase is not configured for this build.')
  return supabase
}

export async function fetchProfile(userId: string): Promise<UserProfile> {
  await assertUserId(userId)
  const supabase = requireClient()
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle<ProfileRow>()
  if (error) throw new UserDataError('Your profile could not be loaded.', error)
  if (data) return mapProfile(data)

  const supabaseUser = (await supabase.auth.getUser()).data.user
  const metadata = supabaseUser?.user_metadata ?? {}
  const displayName =
    (typeof metadata.full_name === 'string' && metadata.full_name) ||
    (typeof metadata.name === 'string' && metadata.name) ||
    supabaseUser?.email?.split('@')[0] ||
    null
  const avatarUrl =
    (typeof metadata.avatar_url === 'string' && metadata.avatar_url) ||
    (typeof metadata.picture === 'string' && metadata.picture) ||
    null

  const { error: insertError } = await supabase.from('profiles').upsert(
    { id: userId, display_name: displayName, avatar_url: avatarUrl },
    { onConflict: 'id', ignoreDuplicates: true },
  )
  if (insertError) throw new UserDataError('Your profile could not be created.', insertError)
  const { data: created, error: selectError } = await supabase.from('profiles').select('*').eq('id', userId).single<ProfileRow>()
  if (selectError || !created) throw new UserDataError('Your profile could not be loaded.', selectError)
  return mapProfile(created)
}

export async function updateDisplayName(userId: string, displayName: string): Promise<UserProfile> {
  await assertUserId(userId)
  const clean = displayName.trim().slice(0, 80)
  if (!clean) throw new UserDataError('A display name cannot be empty.')
  const supabase = requireClient()
  const { data, error } = await supabase
    .from('profiles')
    .update({ display_name: clean, updated_at: new Date().toISOString() })
    .eq('id', userId)
    .select('*')
    .single<ProfileRow>()
  if (error || !data) throw new UserDataError('Your display name could not be saved.', error)
  return mapProfile(data)
}

export async function fetchWatchlist(userId: string, kind: WatchlistKind): Promise<TitleSummary[]> {
  await assertUserId(userId)
  const supabase = requireClient()
  const { data, error } = await supabase
    .from('watchlists')
    .select('title_id, item, created_at')
    .eq('user_id', userId)
    .eq('kind', kind)
    .order('created_at', { ascending: false })
  if (error) throw new UserDataError('Your saved titles could not be loaded.', error)
  return ((data ?? []) as WatchlistRow[]).map((row) => row.item).filter(isTitleSummary)
}

export async function addToWatchlist(userId: string, item: TitleSummary, kind: WatchlistKind): Promise<void> {
  await assertUserId(userId)
  const supabase = requireClient()
  const { error } = await supabase.from('watchlists').upsert(
    {
      user_id: userId,
      title_id: item.id,
      kind,
      item,
      created_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,title_id,kind' },
  )
  if (error) throw new UserDataError('This title could not be saved to your account.', error)
}

export async function removeFromWatchlist(userId: string, titleId: string, kind: WatchlistKind): Promise<void> {
  await assertUserId(userId)
  const supabase = requireClient()
  const { error } = await supabase
    .from('watchlists')
    .delete()
    .eq('user_id', userId)
    .eq('title_id', titleId)
    .eq('kind', kind)
  if (error) throw new UserDataError('This title could not be removed from your account.', error)
}

export async function clearWatchlist(userId: string, kind: WatchlistKind): Promise<void> {
  await assertUserId(userId)
  const supabase = requireClient()
  const { error } = await supabase.from('watchlists').delete().eq('user_id', userId).eq('kind', kind)
  if (error) throw new UserDataError('Your saved titles could not be cleared.', error)
}

export async function fetchRatings(userId: string): Promise<StoredRating[]> {
  await assertUserId(userId)
  const supabase = requireClient()
  const { data, error } = await supabase
    .from('user_ratings')
    .select('title_id, title, score, review, updated_at')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
  if (error) throw new UserDataError('Your ratings could not be loaded.', error)
  return ((data ?? []) as RatingRow[]).map((row) => ({
    titleId: row.title_id,
    title: row.title,
    score: row.score,
    review: row.review ?? undefined,
    updatedAt: row.updated_at,
  }))
}

export async function fetchRating(userId: string, titleId: string): Promise<StoredRating | null> {
  await assertUserId(userId)
  const supabase = requireClient()
  const { data, error } = await supabase
    .from('user_ratings')
    .select('title_id, title, score, review, updated_at')
    .eq('user_id', userId)
    .eq('title_id', titleId)
    .maybeSingle<RatingRow>()
  if (error) throw new UserDataError('Your rating could not be loaded.', error)
  if (!data) return null
  return {
    titleId: data.title_id,
    title: data.title,
    score: data.score,
    review: data.review ?? undefined,
    updatedAt: data.updated_at,
  }
}

export async function saveRemoteRating(
  userId: string,
  titleId: string,
  title: string,
  score: number,
  review?: string,
): Promise<StoredRating> {
  await assertUserId(userId)
  const cleanScore = Math.min(10, Math.max(1, Math.round(score)))
  const cleanReview = review?.trim() || null
  const supabase = requireClient()
  const { data, error } = await supabase
    .from('user_ratings')
    .upsert(
      {
        user_id: userId,
        title_id: titleId,
        title,
        score: cleanScore,
        review: cleanReview,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,title_id' },
    )
    .select('title_id, title, score, review, updated_at')
    .single<RatingRow>()
  if (error || !data) throw new UserDataError('Your rating could not be saved.', error)
  return {
    titleId: data.title_id,
    title: data.title,
    score: data.score,
    review: data.review ?? undefined,
    updatedAt: data.updated_at,
  }
}

export async function deleteRemoteRating(userId: string, titleId: string): Promise<void> {
  await assertUserId(userId)
  const supabase = requireClient()
  const { error } = await supabase.from('user_ratings').delete().eq('user_id', userId).eq('title_id', titleId)
  if (error) throw new UserDataError('Your rating could not be removed.', error)
}

export async function fetchProgress(userId: string): Promise<PlaybackProgress[]> {
  await assertUserId(userId)
  const supabase = requireClient()
  const { data, error } = await supabase
    .from('watch_progress')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
  if (error) throw new UserDataError('Your playback progress could not be loaded.', error)
  return ((data ?? []) as ProgressRow[]).map((row) => ({
    titleId: row.title_id,
    sourceId: row.source_id,
    title: row.title,
    poster: row.poster ?? undefined,
    type: row.media_type,
    episodeId: row.episode_id ?? undefined,
    episodeLabel: row.episode_label ?? undefined,
    position: Number(row.position) || 0,
    duration: Number(row.duration) || 0,
    updatedAt: row.updated_at,
    completed: Boolean(row.completed),
  }))
}

export async function saveRemoteProgress(userId: string, entry: PlaybackProgress): Promise<void> {
  await assertUserId(userId)
  const supabase = requireClient()
  const { error } = await supabase.from('watch_progress').upsert(
    {
      user_id: userId,
      title_id: entry.titleId,
      source_id: entry.sourceId,
      title: entry.title,
      poster: entry.poster ?? null,
      media_type: entry.type,
      episode_id: entry.episodeId ?? null,
      episode_label: entry.episodeLabel ?? null,
      position: Math.max(0, entry.position),
      duration: Math.max(0, entry.duration),
      completed: entry.completed,
      updated_at: entry.updatedAt,
    },
    { onConflict: 'user_id,title_id,source_id' },
  )
  if (error) throw new UserDataError('Playback progress could not be synced to your account.', error)
}

export async function deleteRemoteProgress(userId: string, titleId: string, sourceId: string): Promise<void> {
  await assertUserId(userId)
  const supabase = requireClient()
  const { error } = await supabase
    .from('watch_progress')
    .delete()
    .eq('user_id', userId)
    .eq('title_id', titleId)
    .eq('source_id', sourceId)
  if (error) throw new UserDataError('That progress entry could not be removed.', error)
}

export async function clearRemoteProgress(userId: string): Promise<void> {
  await assertUserId(userId)
  const supabase = requireClient()
  const { error } = await supabase.from('watch_progress').delete().eq('user_id', userId)
  if (error) throw new UserDataError('Playback progress could not be cleared.', error)
}

export async function fetchPreferences(userId: string): Promise<RemotePreferences | null> {
  await assertUserId(userId)
  const supabase = requireClient()
  const { data, error } = await supabase
    .from('user_preferences')
    .select('preferred_language, subtitle_language, subtitle_enabled, updated_at')
    .eq('user_id', userId)
    .maybeSingle<PreferencesRow>()
  if (error) throw new UserDataError('Your preferences could not be loaded.', error)
  if (!data) return null
  return {
    preferredLanguage: data.preferred_language,
    subtitleLanguage: data.subtitle_language,
    subtitleEnabled: data.subtitle_enabled,
    updatedAt: data.updated_at,
  }
}

export async function savePreferences(userId: string, preferences: Omit<RemotePreferences, 'updatedAt'>): Promise<void> {
  await assertUserId(userId)
  const supabase = requireClient()
  const { error } = await supabase.from('user_preferences').upsert(
    {
      user_id: userId,
      preferred_language: preferences.preferredLanguage,
      subtitle_language: preferences.subtitleLanguage,
      subtitle_enabled: preferences.subtitleEnabled,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  )
  if (error) throw new UserDataError('Your preferences could not be saved.', error)
}
