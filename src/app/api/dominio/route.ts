import { NextResponse } from 'next/server'
import { consultarRegistroBr, motivoInvalido, normalizarNome, variacoes, type Consulta, type Situacao } from '@/lib/dominio'

// Consulta de domínio .com.br para a página Como funciona: GET /api/dominio?nome=...&ramo=...

const LIMITE_POR_MINUTO = 8
const acessos = new Map<string, number[]>()
const cache = new Map<string, { situacao: Situacao; ate: number }>()
const CACHE_MS = 10 * 60_000

function excedeuLimite(ip: string) {
  const agora = Date.now()
  const recentes = (acessos.get(ip) ?? []).filter((t) => agora - t < 60_000)
  recentes.push(agora)
  acessos.set(ip, recentes)
  if (acessos.size > 5000) acessos.clear()
  return recentes.length > LIMITE_POR_MINUTO
}

async function situacao(dominio: string): Promise<Situacao> {
  const c = cache.get(dominio)
  if (c && c.ate > Date.now()) return c.situacao
  const s = await consultarRegistroBr(dominio)
  if (s !== 'erro') {
    if (cache.size > 5000) cache.clear()
    cache.set(dominio, { situacao: s, ate: Date.now() + CACHE_MS })
  }
  return s
}

export async function GET(request: Request) {
  const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'anon'
  if (excedeuLimite(ip)) {
    return NextResponse.json({ erro: 'Muitas consultas seguidas. Aguarde um minuto e tente de novo.' }, { status: 429 })
  }

  const params = new URL(request.url).searchParams
  const nome = normalizarNome(params.get('nome') ?? '')
  const invalido = motivoInvalido(nome)
  if (invalido) return NextResponse.json({ erro: invalido, nome }, { status: 400 })

  const principal: Consulta = { dominio: `${nome}.com.br`, situacao: await situacao(`${nome}.com.br`) }
  let alternativas: Consulta[] = []
  if (principal.situacao === 'ocupado' || principal.situacao === 'indisponivel') {
    const doms = variacoes(nome, params.get('ramo') ?? undefined).map((v) => `${v}.com.br`)
    const res = await Promise.all(doms.map(async (d) => ({ dominio: d, situacao: await situacao(d) })))
    alternativas = res.filter((r) => r.situacao === 'livre')
  }

  return NextResponse.json({ principal, alternativas }, { headers: { 'Cache-Control': 'no-store' } })
}
