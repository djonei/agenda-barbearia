/** Consulta de disponibilidade de domínios .com.br (página Como funciona). */

export type Situacao = 'livre' | 'ocupado' | 'indisponivel' | 'erro'

export interface Consulta {
  dominio: string
  situacao: Situacao
}

/**
 * Transforma o que a pessoa digitou no nome do domínio, sem o ".com.br".
 * "Júlia Brandão Nails" → "juliabrandaonails"; "www.ana.com.br" → "ana".
 */
export function normalizarNome(texto: string) {
  return texto
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\.(com\.br|net\.br|br|com)\/?.*$/, '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, 'e')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Regras do Registro.br: de 2 a 26 caracteres, letras, números e hífen, não só números. */
export function motivoInvalido(nome: string): string | null {
  if (nome.length < 2) return 'Digite um nome com pelo menos 2 letras.'
  if (nome.length > 26) return 'Nome muito longo: o máximo são 26 caracteres, sem contar o .com.br.'
  if (/^\d+$/.test(nome)) return 'O nome não pode ter só números.'
  return null
}

/** Variações para quando o nome escolhido já tem dono. */
export function variacoes(nome: string, ramo?: string) {
  const prefixo = ramo === 'barbearia' ? 'barbearia' : 'studio'
  return [`${nome}brusque`, `${prefixo}${nome}`, `${nome}oficial`]
    .filter((v) => v.length <= 26 && !v.startsWith(`${prefixo}${prefixo}`))
    .slice(0, 3)
}

/** Situação no Registro.br. Status 0 = disponível, 2 = registrado; os demais (reservado, em liberação etc.) = indisponível. */
export async function consultarRegistroBr(dominio: string): Promise<Situacao> {
  try {
    const res = await fetch(`https://registro.br/v2/ajax/avail/raw/${encodeURIComponent(dominio)}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
      headers: { Accept: 'application/json' },
    })
    if (res.ok) {
      const { status } = (await res.json()) as { status?: number }
      if (status === 0) return 'livre'
      if (status === 2) return 'ocupado'
      if (typeof status === 'number') return 'indisponivel'
    }
  } catch {
    // tenta a consulta oficial abaixo
  }
  // Reserva: RDAP oficial. Só diz se está registrado (404 = sem registro).
  try {
    const res = await fetch(`https://rdap.registro.br/domain/${encodeURIComponent(dominio)}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
    })
    if (res.status === 200) return 'ocupado'
    if (res.status === 404) return 'livre'
  } catch {
    // sem resposta
  }
  return 'erro'
}
