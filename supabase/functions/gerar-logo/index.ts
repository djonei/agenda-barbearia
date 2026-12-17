// Gera 2 opções de logo para a demonstração de um prospect (Prospecção → "Gerar demo" e modal "Ver imagens" → "Refazer logo").
// Só o administrador da plataforma usa. A chave da OpenAI fica no segredo OPENAI_API_KEY das Edge Functions.
// Corpo: { business_id, instrucoes? }. instrucoes = pedido de mudança digitado no modal "Ver imagens" (vale só para
// esta geração). Lê o negócio e a ficha do prospect (prospects.demo_ficha → logo.referencia e logo.simbolo,
// descrição da logo real vista no Instagram).
// Responde na hora (202) e termina sozinha no servidor, mesmo se a aba do navegador fechar: gera as 2 logos, corta
// as sobras, reduz para caber em 1000×500, grava em logos/<business_id>/, chama admin_salvar_logos (usa a 1ª) e
// pede os ícones à gerar-icone (fundo = true). O andamento fica no cartão (prospects.imagens_estado/_erro/_desde).
// Também é chamada pela fila de demos (fila-demos, com a service role); se falhar aqui, chama a próxima da fila.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { Image } from 'https://deno.land/x/imagescript@1.3.0/mod.ts'

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void }

const URL_SUPABASE = Deno.env.get('SUPABASE_URL')!
// O gpt-image-2 não faz fundo transparente; este faz, e é rápido (~10 s por imagem).
const MODELO = 'gpt-image-2.6-flare'
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const RAMO: Record<string, string> = {
  barbearia: 'barbershop',
  salao: 'hair and beauty salon',
  manicure: 'nail studio (manicure and pedicure)',
  sobrancelha: 'eyebrow and lash studio',
  estetica: 'aesthetics and skin care clinic',
}

const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

/** Fim de uma geração: a fila de demos do Gerar demo começa a próxima (se houver). */
const seguirFila = () => fetch(`${URL_SUPABASE}/functions/v1/fila-demos`, { method: 'POST' }).catch(() => {})

interface Negocio {
  name: string
  category: string
  theme: string
  primary_color: string | null
  accent_color: string | null
  brand_core: string | null
  brand_descriptor: string | null
  city: string | null
}

/** Pedido de mudança digitado pelo administrador, com limite de tamanho. */
function textoDoPedido(instrucoes: unknown): string | null {
  const t = typeof instrucoes === 'string' ? instrucoes.trim().slice(0, 600) : ''
  return t || null
}

function pedidos(b: Negocio, referencia: string | null, simbolo: string | null, instrucoes: string | null): [string, string] {
  const principal = b.brand_core || b.name
  const menor = b.brand_descriptor
  const texto = menor
    ? `Text, spelled exactly as written, keeping every accent: "${principal}" (main name, prominent) and "${menor}" (smaller). Capital or lowercase letters may change.`
    : `Text, spelled exactly as written, keeping every accent: "${principal}". Capital or lowercase letters may change.`
  const escuro = b.theme !== 'light'
  const cores =
    `Brand colors: ${b.primary_color ?? '#b8862f'} and ${b.accent_color ?? '#f5f1ea'}` +
    (escuro ? ', plus off-white. The logo will sit on a near-black background.' : ', plus dark graphite. The logo will sit on an off-white background.')
  const base =
    `Logo for a small ${RAMO[b.category] ?? 'beauty business'} in ${b.city || 'Brusque'}, Brazil. ${texto} ${cores} `
  // Toda letra e traço precisa aparecer no fundo do site: a logo real pode ter sido feita para o fundo oposto
  // (ex.: nome em branco no Instagram e site claro), e aí o nome some.
  const contraste = escuro
    ? ' Every letter and thin line that sits directly on the background must contrast strongly with near-black: none of them black or very dark.'
    : ' Every letter and thin line that sits directly on the background must contrast strongly with off-white: none of them white or very light.'
  const regras =
    contraste +
    ' Flat vector style, crisp edges, no shadow, no glow, no 3D, no mockup, no paper texture. At most 3 colors. ' +
    'No other words (no slogan, phone or year). Legible when small on a phone. ' +
    'Horizontal composition centered on the canvas with a small margin. Transparent background: nothing behind the logo.'
  // A descrição da logo real pode citar outras palavras: só o texto acima entra na logo.
  const um = referencia
    ? `Follow the business's current logo closely, keeping its symbol, shapes, colors and layout, redrawn clean. ` +
      `If letters or lines of it that sit directly on the background would disappear there (white or light ones on the ` +
      `off-white background, black or dark ones on the near-black one), keep their shape and change only their color to one of the brand colors or ` +
      `${escuro ? 'off-white' : 'dark graphite'}. ` +
      `Current logo (described in Portuguese; use only the text given above, ignore any other words it mentions): ${referencia}`
    : `A classic emblem with ${simbolo || 'a simple symbol of the trade'} and the name.`
  const dois =
    `An open typographic logo, not a badge or circle: the name in refined lettering with a small ${simbolo || 'symbol of the trade'} ` +
    'and a thin decorative line, on nothing.'
  // O pedido de mudança vem por último e vale mais que as escolhas de estilo acima; o fundo transparente continua.
  const mudar = instrucoes
    ? ` Requested changes (written in Portuguese), which take priority over the style choices above: ${instrucoes}. ` +
      'Keep the transparent background.'
    : ''
  return [base + um + regras + mudar, base + dois + regras + mudar]
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Uma logo. No limite de imagens por minuto da OpenAI, espera o tempo que ela indica e tenta de novo (até 3 vezes). */
async function gerar(chave: string, prompt: string): Promise<Uint8Array> {
  for (let tentativa = 1; ; tentativa++) {
    const res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODELO,
        prompt,
        n: 1,
        size: '1536x1024',
        quality: 'medium',
        background: 'transparent',
        output_format: 'png',
      }),
    })
    const dados = await res.json().catch(() => ({}))
    if (res.ok) {
      const b64 = (dados.data as { b64_json: string }[])[0].b64_json
      return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    }
    const msg = String(dados?.error?.message ?? res.status)
    if (tentativa > 3 || !(res.status === 429 || /rate limit/i.test(msg))) throw new Error(`openai: ${msg}`)
    const s = Number(msg.match(/try again in ([\d.]+)\s*s/i)?.[1])
    await esperar(Number.isFinite(s) ? Math.ceil(s * 1000) + 2000 : 20000)
  }
}

/** Corta a sobra transparente em volta da logo (com 3% de margem) e reduz para caber em 1000×500, em PNG. */
async function aparar(png: Uint8Array, maxL = 1000, maxA = 500): Promise<Uint8Array> {
  const img = await Image.decode(png)
  const { width: w, height: h, bitmap } = img
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let y = 0; y < h; y++) {
    const linha = y * w * 4
    for (let x = 0; x < w; x++) {
      if (bitmap[linha + x * 4 + 3] > 12) {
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
  x1 = Math.min(w - 1, x1 + margem)
  y1 = Math.min(h - 1, y1 + margem)
  const l = x1 - x0 + 1
  const a = y1 - y0 + 1
  img.crop(x0, y0, l, a)
  const escala = Math.min(1, maxL / l, maxA / a)
  if (escala < 1) img.resize(Math.round(l * escala), Math.round(a * escala))
  return await img.encode()
}

/** Andamento das imagens no cartão da prospecção (a tela acompanha por ali). */
function marcar(servico: SupabaseClient, slug: string, campos: Record<string, unknown>) {
  return servico.from('prospects').update(campos).eq('demo_slug', slug)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return resposta({ erro: 'metodo' }, 405)

  // Quem chamou, com a sessão dele: só o administrador da plataforma passa (ou a fila de demos, com a service role)
  const usuario = createClient(URL_SUPABASE, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  })
  // A fila manda a chave de serviço (não é um JWT de usuário): grava com o cliente de serviço
  const peloServidor = req.headers.get('Authorization') === `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`
  if (!peloServidor) {
    const { data: admin } = await usuario.rpc('sou_admin_da_plataforma')
    if (admin !== true) return resposta({ erro: 'acesso_negado' }, 403)
  }

  const chave = Deno.env.get('OPENAI_API_KEY')
  if (!chave) return resposta({ erro: 'sem_chave' }, 500)

  const { business_id, instrucoes } = await req.json().catch(() => ({}))
  if (!business_id) return resposta({ erro: 'dados' }, 400)
  const auth = req.headers.get('Authorization') ?? ''

  const servico = createClient(URL_SUPABASE, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data: b } = await servico
    .from('businesses')
    .select('slug, name, category, theme, primary_color, accent_color, brand_core, brand_descriptor, city')
    .eq('id', business_id)
    .maybeSingle()
  if (!b) return resposta({ erro: 'negocio_inexistente' }, 404)

  const { data: p } = await servico.from('prospects').select('demo_ficha').eq('demo_slug', b.slug).maybeSingle()
  const logo = (p?.demo_ficha as { logo?: { referencia?: string; simbolo?: string } } | null)?.logo

  await marcar(servico, b.slug, { imagens_estado: 'logo', imagens_erro: null, imagens_desde: new Date().toISOString() })

  const trabalho = async () => {
    try {
      const imagens = await Promise.all(
        pedidos(b as Negocio, logo?.referencia ?? null, logo?.simbolo ?? null, textoDoPedido(instrucoes)).map((t) => gerar(chave, t))
      )
      const carimbo = Date.now()
      const opcoes: string[] = []
      for (const [i, bruta] of imagens.entries()) {
        const png = await aparar(bruta)
        const caminho = `${business_id}/logo-${carimbo}-${i + 1}.png`
        const { error } = await servico.storage.from('logos').upload(caminho, png, { contentType: 'image/png' })
        if (error) throw new Error(`gravacao: ${error.message}`)
        opcoes.push(servico.storage.from('logos').getPublicUrl(caminho).data.publicUrl)
      }
      const { error: erroSalvar } = await (peloServidor ? servico : usuario).rpc('admin_salvar_logos', { p_business: business_id, p_opcoes: opcoes })
      if (erroSalvar) throw new Error(`salvar: ${erroSalvar.message}`)

      // Ícones a partir da logo nova, também no servidor (a gerar-icone marca o andamento e o fim)
      await marcar(servico, b.slug, { imagens_estado: 'icones', imagens_desde: new Date().toISOString() })
      const res = await fetch(`${URL_SUPABASE}/functions/v1/gerar-icone`, {
        method: 'POST',
        // Da fila: a mesma chave de serviço, como a fila chamou esta função
        headers: peloServidor
          ? { Authorization: auth, 'Content-Type': 'application/json' }
          : { Authorization: auth, apikey: Deno.env.get('SUPABASE_ANON_KEY')!, 'Content-Type': 'application/json' },
        body: JSON.stringify({ business_id, fundo: true }),
      })
      if (!res.ok) {
        const corpo = await res.json().catch(() => ({}))
        await marcar(servico, b.slug, { imagens_estado: 'erro', imagens_erro: `icone:${corpo?.detalhe ?? corpo?.erro ?? res.status}` })
        await seguirFila()
      }
    } catch (e) {
      await marcar(servico, b.slug, { imagens_estado: 'erro', imagens_erro: String((e as Error).message ?? e).slice(0, 500) })
      await seguirFila()
    }
  }
  EdgeRuntime.waitUntil(trabalho())
  return resposta({ iniciado: true }, 202)
})
