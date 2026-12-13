/**
 * Aceita apenas caminhos internos ("/algo"). Bloqueia URLs absolutas,
 * "//host", "\\host" e "@host", que permitiriam redirecionar para outro domínio.
 */
export function safeNextPath(next: string | null | undefined, fallback = '/agendar'): string {
  if (!next) return fallback
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback
  if (/[\r\n\t]/.test(next)) return fallback
  return next
}
