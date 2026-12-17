import type { createClient } from '@/lib/supabase/client'
import { candidatosDeDominio, type Consulta } from '@/lib/dominio'

/**
 * Demonstração criada pela Prospecção (só o administrador da plataforma).
 * As imagens são geradas e gravadas inteiras no servidor (gerar-logo → gerar-icone); a página só acompanha o
 * andamento no cartão (esperarImagens). Se a aba fechar no meio, o servidor termina sozinho.
 * Gerar demo: admin_criar_demo cria o negócio a partir da ficha (prospects.demo_ficha) → gerarLogos → ícone.
 * Refazer logo (modal Ver imagens): nomes de site (se faltarem) → gerarLogos → ícones a partir da logo nova.
 * Refazer ícones (modal Ver imagens): só os ícones, a partir da logo em uso.
 * Os dois aceitam um pedido de mudança (instrucoes), que vai junto ao pedido para a IA e vale só para aquela vez.
 */

type Supa = ReturnType<typeof createClient>

async function erroDaFuncao(error: unknown): Promise<Error> {
  const corpo = await (error as { context?: Response }).context?.json?.().catch(() => null)
  return new Error(corpo?.erro === 'sem_chave' ? 'sem_chave' : corpo?.detalhe || corpo?.erro || (error as Error).message)
}

/** Etapa parada há mais que isso = interrompida (a função do servidor caiu no meio). */
export const IMAGENS_LIMITE_MS = 6 * 60_000

/**
 * Acompanha a geração das imagens, que roda inteira no servidor (gerar-logo → gerar-icone), pelo andamento gravado
 * no cartão (prospects.imagens_estado). Volta quando termina; lança o erro gravado ("icone:..." se só os ícones
 * falharam) ou "interrompida". Se a aba for para o segundo plano, espera ela voltar; o servidor segue sozinho.
 */
export async function esperarImagens(supabase: Supa, businessId: string, esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))) {
  const { data: b } = await supabase.from('businesses').select('slug').eq('id', businessId).single()
  if (!b) throw new Error('demo_sem_negocio')
  const inicio = Date.now()
  for (;;) {
    await esperar(4000)
    const { data: p, error } = await supabase
      .from('prospects')
      .select('imagens_estado, imagens_erro, imagens_desde')
      .eq('demo_slug', b.slug)
      .maybeSingle()
    if (error) {
      if (!falhaDeRede(error.message)) throw new Error(error.message)
      await quandoVisivel()
      continue
    }
    if (!p || !p.imagens_estado) return
    if (p.imagens_estado === 'erro') throw new Error(p.imagens_erro || 'erro')
    const desde = p.imagens_desde ? new Date(p.imagens_desde).getTime() : inicio
    if (Date.now() - desde > IMAGENS_LIMITE_MS || Date.now() - inicio > 2 * IMAGENS_LIMITE_MS) throw new Error('interrompida')
  }
}

/** Pede ao servidor 2 logos e, em seguida, os ícones (Edge Function gerar-logo); tudo é gravado lá. */
export async function gerarLogos(supabase: Supa, businessId: string, instrucoes?: string) {
  const { error } = await supabase.functions.invoke('gerar-logo', {
    body: { business_id: businessId, instrucoes: instrucoes?.trim() || undefined },
  })
  if (error) throw await erroDaFuncao(error)
}

/**
 * Nomes de site da página Como funciona (domain_suggestions): consulta no Registro.br, pela mesma rota do campo
 * "Quer outro nome?", e grava os 3 primeiros livres. Só se a demo ainda não tiver. Falha não impede a demo.
 */
export async function completarDominios(supabase: Supa, businessId: string) {
  const { data: b } = await supabase
    .from('businesses')
    .select('name, brand_core, brand_descriptor, category, domain_suggestions')
    .eq('id', businessId)
    .single()
  if (!b || b.domain_suggestions?.length) return
  const livres: string[] = []
  for (const nome of candidatosDeDominio(b.brand_core || b.name, b.brand_descriptor, b.category)) {
    if (livres.length === 3) break
    const res = await fetch(`/api/dominio?nome=${encodeURIComponent(nome)}`)
    if (res.status === 429) break
    if (!res.ok) continue
    const { principal } = (await res.json()) as { principal: Consulta }
    if (principal.situacao === 'livre') livres.push(principal.dominio)
  }
  if (livres.length) await supabase.rpc('admin_salvar_dominios', { p_business: businessId, p_dominios: livres })
}

/** Falha de rede no navegador (aba em segundo plano no celular, sinal caiu): o pedido nem chegou ao servidor. */
export const falhaDeRede = (m: string) => /failed to fetch|networkerror|load failed|network request failed/i.test(m)

/**
 * Espera a página voltar a ficar visível e com internet. No celular, o Chrome corta a rede da aba quando se troca
 * de app ou a tela apaga; o pedido feito nesse intervalo falha com "Failed to fetch".
 */
export function quandoVisivel(): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve()
  const pronta = () => document.visibilityState === 'visible' && navigator.onLine !== false
  if (pronta()) return Promise.resolve()
  return new Promise((resolve) => {
    const ver = () => {
      if (!pronta()) return
      document.removeEventListener('visibilitychange', ver)
      window.removeEventListener('online', ver)
      resolve()
    }
    document.addEventListener('visibilitychange', ver)
    window.addEventListener('online', ver)
  })
}

/**
 * A OpenAI limita as imagens por minuto da conta (gpt-image: 20 imagens de referência/min). Ao bater no limite,
 * espera o tempo que ela indica ("try again in 3s"; sem indicação, 20 s) e tenta de novo, até 3 vezes.
 */
export async function comNovaTentativa<T>(tarefa: () => Promise<T>, esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))): Promise<T> {
  for (let tentativa = 1; ; tentativa++) {
    try {
      return await tarefa()
    } catch (e) {
      const m = (e as Error).message
      if (tentativa <= 3 && falhaDeRede(m)) {
        await quandoVisivel()
        await esperar(3000)
        continue
      }
      if (tentativa > 3 || !/rate limit/i.test(m)) throw e
      const s = Number(m.match(/try again in ([\d.]+)\s*s/i)?.[1])
      await esperar(Number.isFinite(s) ? Math.ceil(s * 1000) + 2000 : 20000)
    }
  }
}

let fila: Promise<unknown> = Promise.resolve()

/** Gerar demo, Refazer logo e Refazer ícones rodam uma de cada vez (clicar em vários cartões não estoura o limite da OpenAI). */
export function naFila<T>(tarefa: () => Promise<T>): Promise<T> {
  // Só começa com a página visível: um pedido feito com a aba em segundo plano no celular falha
  const comecar = () => quandoVisivel().then(tarefa)
  const vez = fila.then(comecar, comecar)
  fila = vez.catch(() => {})
  return vez
}

/**
 * Logos e ícones de uma demo já criada (Refazer logo); completa os nomes de site, se faltarem.
 * O pedido de mudança vale só para as logos: os ícones novos seguem a logo nova. Falha só no ícone volta com o prefixo "icone:".
 */
export async function refazerLogo(supabase: Supa, businessId: string, instrucoes?: string) {
  await completarDominios(supabase, businessId).catch(() => {})
  await comNovaTentativa(() => gerarLogos(supabase, businessId, instrucoes))
  await esperarImagens(supabase, businessId)
}

/** Só os ícones (Refazer ícones), a partir da logo em uso, com o pedido de mudança; gerados e gravados no servidor. */
export async function refazerIcones(supabase: Supa, businessId: string, instrucoes?: string) {
  await comNovaTentativa(async () => {
    const { error } = await supabase.functions.invoke('gerar-icone', {
      body: { business_id: businessId, fundo: true, instrucoes: instrucoes?.trim() || undefined },
    })
    if (error) throw await erroDaFuncao(error)
  })
  try {
    await esperarImagens(supabase, businessId)
  } catch (e) {
    throw new Error(`icone:${(e as Error).message.replace(/^icone:/, '')}`)
  }
}

/**
 * Cria a demo a partir da ficha e gera logos e ícone. Se as logos ou o ícone falharem, a demo fica criada
 * (com a logo feita pelo site) e o erro volta com o prefixo "logo:" (ou "icone:", se só o ícone falhou)
 * para refazer depois.
 */
export async function gerarDemo(supabase: Supa, prospectId: string) {
  const business_id = await comNovaTentativa(async () => {
    // Numa nova tentativa, a demo pode já ter sido criada (a resposta é que se perdeu): segue com ela
    const { data: pr } = await supabase.from('prospects').select('demo_slug').eq('id', prospectId).single()
    if (pr?.demo_slug) {
      const { data: b, error: erroB } = await supabase.from('businesses').select('id').eq('slug', pr.demo_slug).single()
      if (erroB || !b) throw new Error(erroB?.message ?? 'demo_sem_negocio')
      return b.id as string
    }
    const { data, error } = await supabase.rpc('admin_criar_demo', { p_prospect: prospectId })
    if (error) throw new Error(error.message)
    return (data as { business_id: string; slug: string }).business_id
  })
  try {
    await refazerLogo(supabase, business_id)
  } catch (e) {
    const m = (e as Error).message
    throw new Error(m.startsWith('icone:') ? m : `logo:${m}`)
  }
}
