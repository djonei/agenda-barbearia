import type { createClient } from '@/lib/supabase/client'
import { gerarIconeDoNegocio } from '@/lib/icone-app'
import { candidatosDeDominio, type Consulta } from '@/lib/dominio'

/**
 * Demonstração criada pela Prospecção (só o administrador da plataforma; roda no navegador).
 * Gerar demo: admin_criar_demo cria o negócio a partir da ficha (prospects.demo_ficha) → gerarLogos → ícone.
 * Refazer logo (modal Ver imagens): nomes de site (se faltarem) → gerarLogos → ícones a partir da logo nova.
 * Refazer ícones (modal Ver imagens): só os ícones, a partir da logo em uso.
 * Os dois aceitam um pedido de mudança (instrucoes), que vai junto ao pedido para a IA e vale só para aquela vez.
 */

type Supa = ReturnType<typeof createClient>

function carregar(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('imagem'))
    img.src = src
  })
}

/** Corta a sobra transparente em volta da logo gerada e reduz para caber em 1000×500, em PNG. */
async function aparar(b64: string, maxL = 1000, maxA = 500): Promise<Blob> {
  const img = await carregar(`data:image/png;base64,${b64}`)
  const tela = document.createElement('canvas')
  tela.width = img.width
  tela.height = img.height
  const ctx = tela.getContext('2d')!
  ctx.drawImage(img, 0, 0)
  const { data } = ctx.getImageData(0, 0, img.width, img.height)
  let x0 = img.width, y0 = img.height, x1 = -1, y1 = -1
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if (data[(y * img.width + x) * 4 + 3] > 12) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  if (x1 < 0) throw new Error('logo_vazia')
  const margem = Math.round(Math.max(x1 - x0, y1 - y0) * 0.03)
  x0 = Math.max(0, x0 - margem)
  y0 = Math.max(0, y0 - margem)
  x1 = Math.min(img.width - 1, x1 + margem)
  y1 = Math.min(img.height - 1, y1 + margem)
  const l = x1 - x0 + 1
  const a = y1 - y0 + 1
  const escala = Math.min(1, maxL / l, maxA / a)
  const saida = document.createElement('canvas')
  saida.width = Math.round(l * escala)
  saida.height = Math.round(a * escala)
  saida.getContext('2d')!.drawImage(tela, x0, y0, l, a, 0, 0, saida.width, saida.height)
  return new Promise<Blob>((resolve, reject) =>
    saida.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('conversao'))), 'image/png')
  )
}

async function erroDaFuncao(error: unknown): Promise<Error> {
  const corpo = await (error as { context?: Response }).context?.json?.().catch(() => null)
  return new Error(corpo?.erro === 'sem_chave' ? 'sem_chave' : corpo?.detalhe || corpo?.erro || (error as Error).message)
}

/** Gera 2 logos (Edge Function gerar-logo), grava em logos/<negócio>/ e já usa a primeira. */
export async function gerarLogos(supabase: Supa, businessId: string, instrucoes?: string) {
  const { data, error } = await supabase.functions.invoke('gerar-logo', {
    body: { business_id: businessId, instrucoes: instrucoes?.trim() || undefined },
  })
  if (error) throw await erroDaFuncao(error)
  const imagens = (data as { imagens: string[] }).imagens
  const carimbo = Date.now()
  const opcoes: string[] = []
  for (const [i, b64] of imagens.entries()) {
    const png = await aparar(b64)
    const caminho = `${businessId}/logo-${carimbo}-${i + 1}.png`
    const { error: erroEnvio } = await supabase.storage.from('logos').upload(caminho, png, { contentType: 'image/png' })
    if (erroEnvio) throw new Error(erroEnvio.message)
    opcoes.push(supabase.storage.from('logos').getPublicUrl(caminho).data.publicUrl)
  }
  const { error: erroSalvar } = await supabase.rpc('admin_salvar_logos', { p_business: businessId, p_opcoes: opcoes })
  if (erroSalvar) throw new Error(erroSalvar.message)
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
  try {
    await comNovaTentativa(() => gerarIconeDoNegocio(supabase, businessId))
  } catch (e) {
    throw new Error(`icone:${(e as Error).message}`)
  }
}

/** Só os ícones (Refazer ícones), a partir da logo em uso, com o pedido de mudança. */
export async function refazerIcones(supabase: Supa, businessId: string, instrucoes?: string) {
  await comNovaTentativa(() => gerarIconeDoNegocio(supabase, businessId, instrucoes))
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
