// Gera 3 ícones do app para um negócio a partir da logo (página /clientes → "Gerar ícone do app" e Prospecção → "Ver imagens").
// Só o administrador da plataforma usa. A chave da OpenAI fica no segredo OPENAI_API_KEY das Edge Functions.
// Corpo: { business_id, referencia?, iniciais?, instrucoes?, fundo? }.
// referencia = PNG em base64 desenhado pela página (/clientes, que também cobre negócio sem logo enviada); sem ela,
// a função desenha a logo em uso (ou a 1ª opção) sobre a cor de fundo do site. instrucoes = pedido de mudança
// digitado no modal "Ver imagens" da Prospecção (vale só para esta geração).
// fundo = true (demos da Prospecção): responde na hora (202) e termina sozinha no servidor, mesmo se a aba fechar;
// o andamento fica no cartão (prospects.imagens_estado → nulo no fim, 'erro' com imagens_erro "icone:..." na falha);
// no fim, chama a fila de demos (fila-demos) para começar a próxima.
// Grava as imagens em logos/<business_id>/icone-<data>-<n>.png e chama admin_salvar_icones, que guarda as
// opções e escolhe a que combina com o tema do site (escuro → fundo escuro; claro → fundo na cor do negócio).
import { createClient } from 'npm:@supabase/supabase-js@2'
import { Image } from 'https://deno.land/x/imagescript@1.3.0/mod.ts'

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void }

const URL_SUPABASE = Deno.env.get('SUPABASE_URL')!
const MODELO = 'gpt-image-2'
// As demos mais antigas guardam a logo como caminho do próprio site (/logos/<slug>-1.png)
const SITE = 'https://www.meunegocio.vip'
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

/** Fim de uma geração: a fila de demos do Gerar demo começa a próxima (se houver). */
const seguirFila = () => fetch(`${URL_SUPABASE}/functions/v1/fila-demos`, { method: 'POST' }).catch(() => {})

function claro(hex: string) {
  const n = parseInt(hex.replace('#', ''), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6
}

function pedido(nome: string, iniciais: string, fundo: string, simbolo: string, instrucoes: string | null) {
  // O pedido de mudança vem por último e vale mais que as escolhas acima; o fundo continua o pedido (escuro ou na cor).
  const mudar = instrucoes
    ? ` Requested changes (written in Portuguese), which take priority over the choices above: ${instrucoes}. ` +
      `Keep the solid ${fundo} background.`
    : ''
  return (
    `Turn this logo into a square mobile app icon for the business "${nome}". ` +
    'If the logo has a symbol, emblem or monogram, use it and keep it faithful to the logo. ' +
    `If the logo is only text, create a simple monogram with the initials "${iniciais}" in the same typography. ` +
    `Centered, filling about 70% of the icon. Solid ${fundo} background covering the whole square. ` +
    `Draw the symbol in ${simbolo}. Flat vector style, crisp edges, no other words, no mockup, no shadow, ` +
    'no gradient, no rounded corners, no border around the square.' +
    mudar
  )
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** No limite de imagens por minuto da OpenAI, espera o tempo que ela indica e tenta de novo (até 3 vezes). */
async function gerar(chave: string, referencia: Uint8Array, prompt: string, n: number): Promise<Uint8Array[]> {
  for (let tentativa = 1; ; tentativa++) {
    const form = new FormData()
    form.append('model', MODELO)
    form.append('prompt', prompt)
    form.append('n', String(n))
    form.append('size', '1024x1024')
    form.append('quality', 'medium')
    form.append('image[]', new Blob([referencia], { type: 'image/png' }), 'logo.png')
    const res = await fetch('https://api.openai.com/v1/images/edits', {
      method: 'POST',
      headers: { Authorization: `Bearer ${chave}` },
      body: form,
    })
    const dados = await res.json().catch(() => ({}))
    if (res.ok) return (dados.data as { b64_json: string }[]).map((d) => Uint8Array.from(atob(d.b64_json), (c) => c.charCodeAt(0)))
    const msg = String(dados?.error?.message ?? res.status)
    if (tentativa > 3 || !(res.status === 429 || /rate limit/i.test(msg))) throw new Error(`openai: ${msg}`)
    const s = Number(msg.match(/try again in ([\d.]+)\s*s/i)?.[1])
    await esperar(Number.isFinite(s) ? Math.ceil(s * 1000) + 2000 : 20000)
  }
}

const FUNDO = { dark: [14, 14, 14], light: [250, 247, 243] } as const

/** A logo (PNG transparente) sobre a cor de fundo do site, 1024×512, como a página desenhava. */
async function referenciaDaLogo(url: string, tema: string): Promise<Uint8Array> {
  const res = await fetch(new URL(url, SITE))
  if (!res.ok) throw new Error(`logo: ${res.status}`)
  const logo = await Image.decode(new Uint8Array(await res.arrayBuffer()))
  const [r, g, b] = FUNDO[tema === 'light' ? 'light' : 'dark']
  const tela = new Image(1024, 512).fill(Image.rgbaToColor(r, g, b, 255))
  const escala = Math.min((1024 * 0.9) / logo.width, (512 * 0.9) / logo.height)
  logo.resize(Math.max(1, Math.round(logo.width * escala)), Math.max(1, Math.round(logo.height * escala)))
  tela.composite(logo, Math.round((1024 - logo.width) / 2), Math.round((512 - logo.height) / 2))
  return await tela.encode()
}

/** Iniciais do nome (até 2), para quando a logo é só texto. */
function iniciaisDe(nome: string) {
  const palavras = nome.split(/\s+/).filter((p) => p.length > 2 && /^\p{L}/u.test(p))
  return (palavras.length ? palavras : [nome]).slice(0, 2).map((p) => p[0].toUpperCase()).join('')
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

  const { business_id, referencia, iniciais, instrucoes, fundo } = await req.json().catch(() => ({}))
  if (!business_id) return resposta({ erro: 'dados' }, 400)

  const servico = createClient(URL_SUPABASE, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data: b } = await servico
    .from('businesses')
    .select('id, slug, name, brand_core, theme, primary_color, logo_url, logo_options')
    .eq('id', business_id)
    .maybeSingle()
  if (!b) return resposta({ erro: 'negocio_inexistente' }, 404)
  const logoUrl = (b.logo_url as string | null) ?? (b.logo_options as string[] | null)?.[0] ?? null
  if (!referencia && !logoUrl) return resposta({ erro: 'sem_logo', detalhe: 'sem_logo' }, 400)

  const cor = b.primary_color || '#b8862f'
  const nome = b.name as string
  const ini = String(iniciais || iniciaisDe((b.brand_core as string | null) || nome)).slice(0, 3)
  const mudar = (typeof instrucoes === 'string' ? instrucoes.trim().slice(0, 600) : '') || null
  const marcar = (campos: Record<string, unknown>) => servico.from('prospects').update(campos).eq('demo_slug', b.slug)

  // Gera, grava e salva; devolve as opções ou lança o erro (com o código para a resposta)
  const trabalho = async () => {
    const ref = referencia
      ? Uint8Array.from(atob(String(referencia).replace(/^data:image\/\w+;base64,/, '')), (c) => c.charCodeAt(0))
      : await referenciaDaLogo(logoUrl!, b.theme as string)
    const [escuras, colorida] = await Promise.all([
      gerar(chave, ref, pedido(nome, ini, 'near-black (#0a0a0a)', `the brand color ${cor}, with off-white details`, mudar), 2),
      gerar(chave, ref, pedido(nome, ini, `the brand color ${cor}`, claro(cor) ? 'near-black (#0a0a0a)' : 'white (#ffffff)', mudar), 1),
    ])
    const imagens = [...escuras, ...colorida]
    const carimbo = Date.now()
    const opcoes: string[] = []
    for (const [i, png] of imagens.entries()) {
      const caminho = `${b.id}/icone-${carimbo}-${i + 1}.png`
      const { error } = await servico.storage.from('logos').upload(caminho, png, { contentType: 'image/png' })
      if (error) throw new Error(`gravacao: ${error.message}`)
      opcoes.push(servico.storage.from('logos').getPublicUrl(caminho).data.publicUrl)
    }
    const escolhido = b.theme === 'light' ? opcoes[opcoes.length - 1] : opcoes[0]
    const { error } = await (peloServidor ? servico : usuario).rpc('admin_salvar_icones', { p_business: b.id, p_opcoes: opcoes, p_escolhido: escolhido })
    if (error) throw new Error(`salvar: ${error.message}`)
    return { opcoes, escolhido }
  }

  if (fundo) {
    await marcar({ imagens_estado: 'icones', imagens_erro: null, imagens_desde: new Date().toISOString() })
    EdgeRuntime.waitUntil(
      trabalho()
        .then(() => marcar({ imagens_estado: null, imagens_erro: null, imagens_desde: null }))
        .catch((e) => marcar({ imagens_estado: 'erro', imagens_erro: `icone:${String((e as Error).message ?? e).slice(0, 500)}` }))
        .then(seguirFila)
    )
    return resposta({ iniciado: true }, 202)
  }

  try {
    return resposta(await trabalho())
  } catch (e) {
    return resposta({ erro: 'geracao', detalhe: String((e as Error).message ?? e) }, 502)
  }
})
