// Gera 3 ícones do app para um negócio a partir da logo (página /clientes → "Gerar ícone do app" e Prospecção → "Ver imagens").
// Só o administrador da plataforma usa. A chave da OpenAI fica no segredo OPENAI_API_KEY das Edge Functions.
// Corpo: { business_id, referencia (PNG em base64, desenhado pela página), iniciais, instrucoes? }.
// instrucoes = pedido de mudança digitado no modal "Ver imagens" da Prospecção (vale só para esta geração).
// Grava as imagens em logos/<business_id>/icone-<data>-<n>.png e chama admin_salvar_icones, que guarda as
// opções e escolhe a que combina com o tema do site (escuro → fundo escuro; claro → fundo na cor do negócio).
import { createClient } from 'npm:@supabase/supabase-js@2'

const URL_SUPABASE = Deno.env.get('SUPABASE_URL')!
const MODELO = 'gpt-image-2'
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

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

async function gerar(chave: string, referencia: Uint8Array, prompt: string, n: number): Promise<Uint8Array[]> {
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
  if (!res.ok) throw new Error(`openai: ${dados?.error?.message ?? res.status}`)
  return (dados.data as { b64_json: string }[]).map((d) => Uint8Array.from(atob(d.b64_json), (c) => c.charCodeAt(0)))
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

  const { business_id, referencia, iniciais, instrucoes } = await req.json().catch(() => ({}))
  if (!business_id || !referencia) return resposta({ erro: 'dados' }, 400)

  const servico = createClient(URL_SUPABASE, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data: b } = await servico.from('businesses').select('id, name, theme, primary_color').eq('id', business_id).maybeSingle()
  if (!b) return resposta({ erro: 'negocio_inexistente' }, 404)

  const cor = b.primary_color || '#b8862f'
  const ref = Uint8Array.from(atob(String(referencia).replace(/^data:image\/\w+;base64,/, '')), (c) => c.charCodeAt(0))
  const nome = b.name as string
  const ini = String(iniciais || nome.slice(0, 1)).slice(0, 3)
  const mudar = (typeof instrucoes === 'string' ? instrucoes.trim().slice(0, 600) : '') || null

  let imagens: Uint8Array[]
  try {
    const [escuras, colorida] = await Promise.all([
      gerar(chave, ref, pedido(nome, ini, 'near-black (#0a0a0a)', `the brand color ${cor}, with off-white details`, mudar), 2),
      gerar(chave, ref, pedido(nome, ini, `the brand color ${cor}`, claro(cor) ? 'near-black (#0a0a0a)' : 'white (#ffffff)', mudar), 1),
    ])
    imagens = [...escuras, ...colorida]
  } catch (e) {
    return resposta({ erro: 'geracao', detalhe: String((e as Error).message ?? e) }, 502)
  }

  const carimbo = Date.now()
  const opcoes: string[] = []
  for (const [i, png] of imagens.entries()) {
    const caminho = `${b.id}/icone-${carimbo}-${i + 1}.png`
    const { error } = await servico.storage.from('logos').upload(caminho, png, { contentType: 'image/png' })
    if (error) return resposta({ erro: 'gravacao', detalhe: error.message }, 500)
    opcoes.push(servico.storage.from('logos').getPublicUrl(caminho).data.publicUrl)
  }

  const escolhido = b.theme === 'light' ? opcoes[opcoes.length - 1] : opcoes[0]
  const { error } = await usuario.rpc('admin_salvar_icones', { p_business: b.id, p_opcoes: opcoes, p_escolhido: escolhido })
  if (error) return resposta({ erro: 'salvar', detalhe: error.message }, 500)

  return resposta({ opcoes, escolhido })
})
