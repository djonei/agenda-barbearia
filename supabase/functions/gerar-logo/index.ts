// Gera 2 opções de logo para a demonstração de um prospect (Prospecção → "Gerar demo" e modal "Ver imagens" → "Refazer logo").
// Só o administrador da plataforma usa. A chave da OpenAI fica no segredo OPENAI_API_KEY das Edge Functions.
// Corpo: { business_id, instrucoes? }. instrucoes = pedido de mudança digitado no modal "Ver imagens" (vale só para
// esta geração). Lê o negócio e a ficha do prospect (prospects.demo_ficha → logo.referencia e logo.simbolo,
// descrição da logo real vista no Instagram) e devolve as 2 imagens em PNG com fundo transparente (base64).
// A página corta as sobras, grava em logos/<business_id>/ e chama admin_salvar_logos.
import { createClient } from 'npm:@supabase/supabase-js@2'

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

async function gerar(chave: string, prompt: string): Promise<string> {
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
  if (!res.ok) throw new Error(`openai: ${dados?.error?.message ?? res.status}`)
  return (dados.data as { b64_json: string }[])[0].b64_json
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return resposta({ erro: 'metodo' }, 405)

  // Quem chamou, com a sessão dele: só o administrador da plataforma passa
  const usuario = createClient(URL_SUPABASE, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  })
  const { data: admin } = await usuario.rpc('sou_admin_da_plataforma')
  if (admin !== true) return resposta({ erro: 'acesso_negado' }, 403)

  const chave = Deno.env.get('OPENAI_API_KEY')
  if (!chave) return resposta({ erro: 'sem_chave' }, 500)

  const { business_id, instrucoes } = await req.json().catch(() => ({}))
  if (!business_id) return resposta({ erro: 'dados' }, 400)

  const servico = createClient(URL_SUPABASE, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data: b } = await servico
    .from('businesses')
    .select('slug, name, category, theme, primary_color, accent_color, brand_core, brand_descriptor, city')
    .eq('id', business_id)
    .maybeSingle()
  if (!b) return resposta({ erro: 'negocio_inexistente' }, 404)

  const { data: p } = await servico.from('prospects').select('demo_ficha').eq('demo_slug', b.slug).maybeSingle()
  const logo = (p?.demo_ficha as { logo?: { referencia?: string; simbolo?: string } } | null)?.logo

  try {
    const imagens = await Promise.all(pedidos(b as Negocio, logo?.referencia ?? null, logo?.simbolo ?? null, textoDoPedido(instrucoes)).map((t) => gerar(chave, t)))
    return resposta({ imagens })
  } catch (e) {
    return resposta({ erro: 'geracao', detalhe: String((e as Error).message ?? e) }, 502)
  }
})
