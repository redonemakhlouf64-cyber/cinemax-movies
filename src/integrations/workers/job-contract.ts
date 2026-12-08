/**
 * Processing-worker contract.
 *
 * GitHub Pages cannot run FFmpeg, Anime4K, Python upscalers or persistent
 * background jobs. This contract is the only boundary the browser and a
 * separately operated worker share. It contains no credentials and no shell
 * command; the worker decides which installed tool to run.
 */

export type JobKind = 'probe' | 'transcode' | 'upscale' | 'subtitle-transcribe' | 'subtitle-convert' | 'source-health'
export type JobState = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled'

export interface ProcessingJobInput {
  mediaRef: string
  language?: string
  subtitleUrl?: string
}

export interface ProcessingJobOptions {
  format?: 'json' | 'webvtt' | 'mp4'
  maxWidth?: number
  maxHeight?: number
  crf?: number
  model?: string
  shader?: string
}

export interface ProcessingJob {
  id: string
  kind: JobKind
  state: JobState
  input: ProcessingJobInput
  options: ProcessingJobOptions
  progress: number
  createdAt: string
  updatedAt: string
  outputRef?: string | null
  diagnostics: string[]
}

export interface JobValidation {
  valid: boolean
  issues: string[]
}

export interface JobTransition {
  valid: boolean
  job: ProcessingJob | null
  issue: string | null
}

const ALLOWED_TRANSITIONS: Record<JobState, JobState[]> = {
  queued: ['running', 'cancelled'],
  running: ['succeeded', 'failed', 'cancelled'],
  succeeded: [],
  failed: [],
  cancelled: [],
}

const KINDS: JobKind[] = ['probe', 'transcode', 'upscale', 'subtitle-transcribe', 'subtitle-convert', 'source-health']

export function validateJob(job: ProcessingJob): JobValidation {
  const issues: string[] = []
  if (!job.id.trim()) issues.push('job id is required')
  if (!KINDS.includes(job.kind)) issues.push(`unsupported job kind: ${job.kind}`)
  if (!job.input.mediaRef.trim()) issues.push('input.mediaRef is required')
  if (job.kind === 'subtitle-transcribe' && !job.input.subtitleUrl && !job.input.mediaRef) {
    issues.push('subtitle-transcribe needs a media or subtitle reference')
  }
  if (job.progress < 0 || job.progress > 1) issues.push('progress must be between 0 and 1')
  if (Number.isNaN(Date.parse(job.createdAt))) issues.push('createdAt is not an ISO date')
  if (job.kind === 'upscale' && job.options.maxWidth !== undefined && (!Number.isInteger(job.options.maxWidth) || job.options.maxWidth <= 0)) {
    issues.push('upscale maxWidth must be a positive integer')
  }
  if (job.kind === 'upscale' && job.options.shader && !/^[A-Za-z0-9_.-]+$/.test(job.options.shader)) {
    issues.push('shader name contains unsafe characters')
  }
  return { valid: issues.length === 0, issues }
}

export function transitionJob(job: ProcessingJob, next: JobState, details: { progress?: number; outputRef?: string; diagnostic?: string } = {}): JobTransition {
  if (!ALLOWED_TRANSITIONS[job.state].includes(next)) {
    return { valid: false, job: null, issue: `invalid transition ${job.state} -> ${next}` }
  }
  const progress = details.progress ?? (next === 'succeeded' ? 1 : job.progress)
  if (progress < 0 || progress > 1) {
    return { valid: false, job: null, issue: 'progress must be between 0 and 1' }
  }
  return {
    valid: true,
    job: {
      ...job,
      state: next,
      progress,
      updatedAt: new Date().toISOString(),
      outputRef: details.outputRef ?? job.outputRef,
      diagnostics: details.diagnostic ? [...job.diagnostics, details.diagnostic] : job.diagnostics,
    },
    issue: null,
  }
}

export function publicJobView(job: ProcessingJob): Pick<ProcessingJob, 'id' | 'kind' | 'state' | 'progress' | 'updatedAt' | 'outputRef'> {
  return { id: job.id, kind: job.kind, state: job.state, progress: job.progress, updatedAt: job.updatedAt, outputRef: job.outputRef ?? null }
}
