/**
 * Small, dependency-free result and diagnostic primitives shared by every
 * CINEMAX integration adapter.
 *
 * Adapters never throw for expected failures. They return an AdapterResult so
 * the UI, a worker and a test can all reason about the same outcome. Unexpected
 * programmer errors may still throw and are caught by the caller boundary.
 */

export type DiagnosticSeverity = 'info' | 'warning' | 'error'

export interface Diagnostic {
  code: string
  message: string
  severity: DiagnosticSeverity
  context?: Record<string, unknown>
}

export interface AdapterFailure {
  code: string
  message: string
}

export interface AdapterResult<T> {
  ok: boolean
  value: T | null
  diagnostics: Diagnostic[]
  failure: AdapterFailure | null
}

export function diagnostic(
  code: string,
  message: string,
  severity: DiagnosticSeverity = 'info',
  context?: Record<string, unknown>,
): Diagnostic {
  return context ? { code, message, severity, context } : { code, message, severity }
}

export function ok<T>(value: T, diagnostics: Diagnostic[] = []): AdapterResult<T> {
  return { ok: true, value, diagnostics, failure: null }
}

export function fail<T>(code: string, message: string, diagnostics: Diagnostic[] = []): AdapterResult<T> {
  return {
    ok: false,
    value: null,
    diagnostics: [...diagnostics, diagnostic(code, message, 'error')],
    failure: { code, message },
  }
}

export function hasErrors(diagnostics: Diagnostic[]): boolean {
  return diagnostics.some((entry) => entry.severity === 'error')
}

export function summarize(result: AdapterResult<unknown>): string {
  if (result.ok) return `ok (${result.diagnostics.length} diagnostic(s))`
  return `failed: ${result.failure?.code ?? 'UNKNOWN'} — ${result.failure?.message ?? 'no detail'}`
}
