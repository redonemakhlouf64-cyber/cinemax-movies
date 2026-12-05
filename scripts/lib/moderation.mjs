#!/usr/bin/env node
// CINEMAX global content policy — single source of truth.
//
// Every import pipeline, validator and test MUST classify through this module
// so that one rule set governs the whole repository. Nothing here may be
// bypassed to grow the catalogue: suitability outranks quantity.
//
// ════════════════════════════════════════════════════════════════════════
// THREE-LEVEL MODEL
//   SAFE     Meets every requirement. May appear publicly.
//   REVIEW   Unknown, ambiguous or insufficient evidence. NEVER public.
//   REJECTED Violates policy. Excluded from catalogue, search,
//            recommendations and playback.
//
// DEFAULT RULE: UNKNOWN = REVIEW, never SAFE. Silence is not permission.
// ════════════════════════════════════════════════════════════════════════

export const CONTENT_POLICY_VERSION = '2.1'

/** Statuses that may ever be published. */
export const PUBLISHED_STATUSES = new Set(['SAFE'])

/** Statuses that must never be returned by any public surface. */
export const HIDDEN_STATUSES = new Set(['REVIEW', 'REJECTED'])

// ── Signal tables ─────────────────────────────────────────────────────────
// Hard signals force REJECTED. They name explicit or erotic material.
export const HARD_TAGS = new Set([
  'Hentai', 'Ecchi', 'Lolicon', 'Shotacon', 'Sexual Abuse', 'Explicit Sex',
  'BDSM', 'Incest', 'Prostitution', 'Fetish', 'Erotica', 'Rape',
  'Hentai Manga', 'Erotic Manga', 'Ero', 'Adult', 'Pornographic',
])

// Soft signals force REVIEW: suggestive, but not conclusive on their own.
export const SOFT_TAGS = new Set([
  'Nudity', 'Sexual Content', 'Large Breasts', 'Sadomasochism', 'Voyeur',
  'Promiscuity', 'Sexual Humor', 'Female Pervert', 'Male Pervert', 'Gore',
  'Fan Service', 'Fanservice', 'Ecchi Themes', 'Revealing Clothing',
])

/** Genres that always indicate prohibited content, whatever else is claimed. */
export const HARD_GENRE_PATTERN = /hentai|ecchi|erotic|pornograph|sexploitation|loli|shota/i

/** Genres that force review because they are suggestive but ambiguous. */
export const SOFT_GENRE_PATTERN = /adult|erotic-adjacent/i

/**
 * Explicit wording in a title or synopsis. Matched against BOTH fields.
 * Deliberately narrow: it must catch real violations without flagging ordinary
 * films that merely discuss adult themes.
 */
export const EXPLICIT_TEXT =
  /\b(hentai|pornograph|pornographic|explicit sex|sexual intercourse|genitals|incest|orgasm|masturbat|prostitut|lolicon|shotacon|rape|sex tape|erotic film|erotic manga)\b/i

/** Words that indicate sexualised artwork or presentation. */
export const SEXUALISED_ARTWORK_PATTERN =
  /\b(nude|naked|topless|nsfw|erotic|sexual|suggestive|revealing|bikini|lingerie|pinup|playboy)\b/i

/**
 * Every published record must carry all six of these. The validator enforces
 * their presence, so a record cannot slip through unclassified.
 */
export const REQUIRED_MODERATION_FIELDS = [
  'moderationStatus',
  'moderationReason',
  'moderationSource',
  'moderationConfidence',
  'contentPolicyVersion',
  'lastModerationCheck',
]

const now = () => new Date().toISOString()

/**
 * Classifies a record against the global content policy.
 *
 * @param {object} input
 * @param {string} input.title
 * @param {string} [input.description]
 * @param {string[]} [input.genres]
 * @param {string[]} [input.tags]
 * @param {boolean} [input.isAdult]
 * @param {string} [input.poster]          artwork URL or filename
 * @param {string} [input.artworkStatus]   pre-screened artwork verdict
 * @param {string} [input.kind]            'film' | 'tv' | 'anime' | ...
 * @param {string} [input.source]          provenance label for the log
 * @returns {{moderationStatus:string, moderationReason:string,
 *            moderationSource:string, moderationConfidence:number,
 *            contentPolicyVersion:string, lastModerationCheck:string,
 *            reasons:string[]}}
 */
export function classifyRecord(input) {
  const {
    title = '',
    description = '',
    genres = [],
    tags = [],
    isAdult = false,
    poster = '',
    artworkStatus = null,
    source = 'metadata',
  } = input

  const reasons = []
  const haystackTitle = String(title)
  const haystackBody = String(description)

  // ── REJECTED signals ────────────────────────────────────────────────
  if (isAdult) reasons.push('Marked adult by source')
  for (const genre of genres) {
    if (HARD_GENRE_PATTERN.test(String(genre))) {
      reasons.push(`Prohibited genre: ${genre}`)
    }
  }
  for (const tag of tags) {
    if (HARD_TAGS.has(String(tag))) reasons.push(`Prohibited tag: ${tag}`)
  }
  if (EXPLICIT_TEXT.test(haystackTitle)) {
    reasons.push('Explicit wording in title')
  }
  if (artworkStatus === 'REJECTED') {
    reasons.push('Artwork violates the visual content policy')
  }

  if (reasons.length) {
    return buildResult('REJECTED', [...new Set(reasons)], source, 0.98)
  }

  // ── REVIEW signals ──────────────────────────────────────────────────
  const review = []
  for (const tag of tags) {
    if (SOFT_TAGS.has(String(tag))) review.push(`Sensitive tag: ${tag}`)
  }
  for (const genre of genres) {
    if (SOFT_GENRE_PATTERN.test(String(genre))) review.push(`Sensitive genre: ${genre}`)
  }
  if (SEXUALISED_ARTWORK_PATTERN.test(haystackTitle)) {
    review.push('Sexualised wording in title')
  }
  // A prohibited term in the SYNOPSIS is a mention, not proof the work itself
  // is prohibited (e.g. a wholesome comedy whose plot involves an erotic-manga
  // artist). A mention is ambiguous, so it is HELD for review — never assumed
  // SAFE, and never treated as a violation without a title/genre/tag signal.
  if (EXPLICIT_TEXT.test(haystackBody)) {
    review.push('Sensitive wording in description — requires human review')
  }
  if (artworkStatus === 'REVIEW') {
    review.push('Artwork could not be verified against the visual policy')
  }
  if (!poster) review.push('Missing artwork — cannot screen visuals')
  if (!haystackBody || haystackBody.trim().length < 40) {
    review.push('Insufficient description for classification')
  }
  if (!genres.length) review.push('Missing genre metadata')

  if (review.length) {
    return buildResult('REVIEW', [...new Set(review)], source, 0.4)
  }

  // ── SAFE ────────────────────────────────────────────────────────────
  return buildResult(
    'SAFE',
    ['Passed conservative multi-signal classification'],
    source,
    0.9,
  )
}

function buildResult(status, reasons, source, confidence) {
  return {
    moderationStatus: status,
    moderationReason: reasons.join('; '),
    moderationSource: source,
    moderationConfidence: confidence,
    contentPolicyVersion: CONTENT_POLICY_VERSION,
    lastModerationCheck: now(),
    reasons,
  }
}

/**
 * Screens artwork (poster / cover / thumbnail) against the visual policy.
 *
 * Three outcomes, driven by evidence rather than assumption:
 *   REJECTED — the artwork's own metadata signals sexualised content.
 *   REVIEW   — there is no artwork to inspect, or the source explicitly
 *              flags it for review. Cannot be published.
 *   SAFE     — artwork is present and nothing in its metadata trips the
 *              sexualised-artwork pattern.
 *
 * This is an automated METADATA screen, not a visual inspection of pixels:
 * a URL alone cannot prove modesty. It therefore only ever rejects on
 * affirmative signal and holds on absence — it never invents a clean bill
 * of health for artwork that is not there.
 *
 * @param {{url?:string, description?:string, flagged?:boolean}} artwork
 * @returns {'SAFE'|'REVIEW'|'REJECTED'}
 */
export function screenArtwork(artwork) {
  const { url = '', description = '', flagged = false } = artwork ?? {}
  if (!url) return 'REVIEW' // no artwork to inspect — held, never published
  const text = `${url} ${description ?? ''}`
  if (SEXUALISED_ARTWORK_PATTERN.test(text)) return 'REJECTED'
  if (flagged) return 'REVIEW' // source asked for human review
  return 'SAFE'
}

/**
 * Whether a record may be returned by any public surface.
 * REVIEW and REJECTED are both hidden — including via direct URL.
 */
export function isPublishable(record) {
  const status = record?.moderationStatus ?? record?.safety
  if (!status) return false // unclassified === hidden
  return PUBLISHED_STATUSES.has(status)
}

/** Human-readable policy text, mirrored into the moderation summary. */
export const POLICY_TEXT = {
  safe: 'Published. No adult flag, prohibited genre or tag, explicit wording, or unverified artwork.',
  review: 'Held. Unknown, ambiguous, sensitive or insufficient evidence. Never returned publicly.',
  rejected: 'Excluded. Adult flag, hentai/ecchi/erotic genre, prohibited tag, explicit wording, or policy-violating artwork.',
}
